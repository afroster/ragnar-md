const {
    default: makeWASocket,
    Browsers,
    useMultiFileAuthState,
    jidNormalizedUser,
    DisconnectReason,
    fetchLatestWaWebVersion,
    makeCacheableSignalKeyStore
} = require('baileys');

const pino = require('pino');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const serialize = require('./serialize');
const language = require('./language');

const Logger = require('./Features/logging');
const BotEvents = require('./Features/events');
const Scheduler = require('./Features/scheduler');
const Database = require('./db');

const {
    load_plugins,
    handleMessage,
    dispatchEvents,
    plugins
} = require('./plugins');
const variables = require('../plugins/core');
const autodl = require('./autodl');
const warns = require('./database/warn');
const { SessionCode } = require('./session');


const CODE_LETTERS = '123456789ABCDEFGHJKLMNPQRSTVWXYZ';
const max_pair_r = 6;

const newPairingCode = () => Array.from(
    { length: 8 },
    () => CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)]
).join('');

class Main {
    constructor(options = {}) {
        this.id = crypto.randomUUID();

        this.logger = new Logger('Ragnar');
        this.events = new BotEvents();
        this.scheduler = new Scheduler();
        this.database = new Database(options.database || {});

        this.events.database = this.database;
        this.events.logger = this.logger;
        this.events.scheduler = this.scheduler;
        this.events.main = this;

        this.sessionPath = path.resolve(
            __dirname,
            'Session'
        );

        this.reconnectDelay = options.reconnectDelay || 3000;

        this.conn = null;
        this.pluginsLoaded = false;
        this.reconnecting = false;
        this.groupCache = new Map();
        this.reconnectTimer = null;
        this.sentMessages = new Map();
        this.pairingRequested = false;
        this.pairingRounds = 0;
        this.pairingCode = newPairingCode();
    }

    remember(sent) {
        if (!sent?.key?.id || !sent.message) return;

        this.sentMessages.set(sent.key.id, sent.message);

        if (this.sentMessages.size > 500) {
            this.sentMessages.delete(this.sentMessages.keys().next().value);
        }
    }

    async restoreSession() {
        const file = path.join(this.sessionPath, 'creds.json');
        if (fs.existsSync(file)) {
            let creds = {};
            try { creds = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}

            if (!creds.registered && !creds.account) {
                fs.rmSync(this.sessionPath, { recursive: true, force: true });
                fs.mkdirSync(this.sessionPath, { recursive: true });
            }
        }

        if (fs.existsSync(file) || !config.SESSION_ID) return;

        try {
            await SessionCode(config.SESSION_ID, this.sessionPath);
            this.logger.success('Session restored from SESSION_ID');
        } catch (error) {
            this.logger.error(`${error.message}`);
        }
    }

    async requestPairing() {
        if (this.pairingRequested) return;
        if (!config.PAIR_NUMBER) {
            this.logger.warn('Not linked yet. Set PAIR_NUMBER to your number and restart to get a pairing code');
            return;
        }

        if (this.pairingRounds >= max_pair_r) {
            this.logger.error('Nobody entered the pairing code. Restart the bot to try again');
            return this.disconnect();
        }

        this.pairingRequested = true;
        this.pairingRounds++;

        try {
            const code = await this.conn.requestPairingCode(config.PAIR_NUMBER, this.pairingCode);
            this.logger.success(`Pairing code: ${code.slice(0, 4)}-${code.slice(4)}`);
            this.events.emitEvent('pairing-code', code);
        } catch (error) {
            this.pairingRequested = false;
            this.logger.error(`Could not get a pairing code: ${error.message}`);
        }
    }

    async connect() {
        if (this.conn) return this.conn;
        await this.database.init();
        await language.init(this.database);
        await variables.init(this.database);
        await autodl.init(this.database);
        warns.init(this.database);
        await this.restoreSession();
        fs.mkdirSync(this.sessionPath, {
            recursive: true
        });

        const logger = pino({
            level: 'silent'
        });

        const { state, saveCreds } =
            await useMultiFileAuthState(this.sessionPath);
        const { version } = await fetchLatestWaWebVersion();
        const conn = makeWASocket({
            version,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(
                    state.keys,
                    logger
                )
            },
            browser: Browsers.macOS('Chrome'),
            logger,
            downloadHistory: false,
            syncFullHistory: false,
            markOnlineOnConnect: false,
            getMessage: async key => this.sentMessages.get(key.id),
            emitOwnEvents: false,
            generateHighQualityLinkPreview: true
        });

        const sendMessage = conn.sendMessage.bind(conn);
        conn.sendMessage = async (...args) => {
            const sent = await sendMessage(...args);
            this.remember(sent);
            return sent;
        };

        this.conn = conn;
        this.events.conn = conn;

        conn.ev.on('creds.update', saveCreds);

        conn.ws.on('CB:notification,type:link_code_companion_reg', () => {
            this.logger.info('The phone answered with the pairing code, linking...');
        });

        conn.ev.on('connection.update', update => {
            this.connectionUpdate(update).catch(error => this.logger.error(error.message));
        });

        conn.ev.on('messages.upsert', update => {
            this.messagesUpsert(update).catch(error => this.logger.error(error.message));
        });

        conn.ev.on('group-participants.update', update => {
            this.groupParticipants(update);
        });

        conn.ev.on('call', calls => {
            this.handleCalls(calls).catch(error => this.logger.error(error.message));
        });

        this.events.emitEvent('connecting', conn);

        return conn;
    }

    async connectionUpdate(update) {
        const { connection, lastDisconnect, qr } = update;
        if (qr) await this.requestPairing();
        if (connection === 'connecting') {
            this.logger.info('Connecting to WhatsApp...');
        }

        if (connection === 'open') {
            this.reconnecting = false;
            this.logger.success('WhatsApp connected');
            if (!this.pluginsLoaded) {
                await load_plugins();
                this.pluginsLoaded = true;
                this.logger.success('Plugins loaded');
            }

            this.events.emitEvent('ready', this.conn);
            if (!this.announced) {
                this.announced = true;
                await this.announce();
            }
        }

        if (connection === 'close') {
            this.logger.warn('WhatsApp connection closed');
            this.logger.error(
                lastDisconnect?.error?.message || 'unknown connection error'
            );

            this.events.emitEvent('close', lastDisconnect);
            this.conn = null;
            this.events.conn = null;
            this.pairingRequested = false;
            const status = lastDisconnect?.error?.output?.statusCode;
            if (status === DisconnectReason.loggedOut) {
                this.logger.error('WhatsApp logged this device out. Delete lib/Session and pair again');
                return;
            }

            if (status === DisconnectReason.connectionReplaced) {
                this.logger.error('This session was opened somewhere else, so this copy stopped');
                return;
            }

            if (!this.reconnecting) {
                this.reconnecting = true;
                this.logger.info(
                    `Reconnecting in ${this.reconnectDelay / 1000} seconds...`
                );

                this.reconnectTimer = setTimeout(() => {
                    this.reconnecting = false;
                    this.connect().catch(error => {
                        this.logger.error(error.message);
                    });
                }, this.reconnectDelay);
            }
        }
    }

    async announce() {
        const caption = [
            '*Ragnar CONNECTED*',
            '',
            `*PREFIX:* ${config.prefix}`,
            `*MODE:* ${config.WORK_TYPE}`,
            `*SUDO:* ${config.sudo || 'Not set'}`,
            '',
            '*Made with ❤️*'
        ].join('\n');
        const chat = jidNormalizedUser(this.conn.user.id);
        try {
            await this.conn.sendMessage(chat, {
                image: { url: 'https://files.catbox.moe/lq7nwm.jpg' },
                caption
            });
        } catch {
            await this.conn.sendMessage(chat, { text: caption });
        }
    }

    async messagesUpsert({ messages, type }) {
        if (type !== 'notify' || !messages?.length) return;
        if (!this.pluginsLoaded || !this.conn) return;

        for (const raw of messages) {
            if (!raw.message || raw.key.remoteJid === 'status@broadcast') continue;

            try {
                await this.handleOne(raw);
            } catch (error) {
                this.logger.error(error.stack || error.message);
            }
        }
    }

    async handleOne(raw) {
        const message = await serialize(raw, this.conn);
        language.attach(message);

        if (!message.body) return;

        this.logger.command(`${message.sender}: ${message.body}`);

        const prefix = config.prefix;

        autodl.handle(message, prefix)?.catch(error => this.logger.error(error.message));

        if (config.WORK_TYPE !== 'public' && !plugins.isOwner(message)) return;

        try {
            await handleMessage(message, prefix);
        } catch (error) {
            this.logger.error(error.stack || error.message);
            await message.send(`_Something went wrong: ${error.message}_`);
        }

        await dispatchEvents(message, 'text');

        this.events.emitEvent('message', message);
    }

    async groupParticipants(update) {
        const { id, participants, action } = update;

        const key = `${id}:${action}`;

        if (this.groupCache.has(key)) return;

        this.groupCache.set(key, Date.now());

        setTimeout(() => {
            this.groupCache.delete(key);
        }, 5000);

        this.events.emitEvent(
            'group-participants.update',
            update
        );

        this.logger.info(
            `Group event: ${action} | ${participants.length} participant(s)`
        );
    }

    async handleCalls(calls) {
        for (const call of calls) {
            if (call.status !== 'offer' || call.isGroup) continue;

            const callerJid = call.from;

            await this.conn.rejectCall(
                call.id,
                callerJid
            );

            await this.conn.sendMessage(callerJid, {
                text: 'Sorry, I do not accept calls'
            });

            this.logger.warn(`Rejected call from ${callerJid}`);
        }
    }

    async disconnect() {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }

        this.scheduler.stopAll();

        if (this.conn) {
            this.conn.end(undefined);
            this.conn = null;
            this.events.conn = null;
        }

        this.reconnecting = false;

        await this.database.close();

        this.logger.warn('Bot disconnected');

        this.events.emitEvent('disconnect');
    }
}

module.exports = { Main };    
