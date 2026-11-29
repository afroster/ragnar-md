const {
    default: makeWASocket,
    Browsers,
    useMultiFileAuthState,
    makeCacheableSignalKeyStore
} = require('baileys');

const pino = require('pino');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const serialize = require('./serialize');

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
const variables = require('../plugins/core/variables');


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
    }

    async connect() {
        if (this.conn) return this.conn;
        await this.database.init();
        await variables.init(this.database);
        fs.mkdirSync(this.sessionPath, {
            recursive: true
        });

        const logger = pino({
            level: 'silent'
        });

        const { state, saveCreds } =
            await useMultiFileAuthState(this.sessionPath);

        const conn = makeWASocket({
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
            getMessage: false,
            emitOwnEvents: false,
            generateHighQualityLinkPreview: true
        });

        this.conn = conn;
        this.events.conn = conn;

        conn.ev.on('creds.update', saveCreds);

        conn.ev.on('connection.update', update => {
            this.connectionUpdate(update);
        });

        conn.ev.on('messages.upsert', update => {
            this.messagesUpsert(update);
        });

        conn.ev.on('group-participants.update', update => {
            this.groupParticipants(update);
        });

        conn.ev.on('call', calls => {
            this.handleCalls(calls);
        });

        this.events.emitEvent('connecting', conn);

        return conn;
    }

    async connectionUpdate(update) {
        const { connection, lastDisconnect } = update;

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

            await this.conn.sendMessage(this.conn.user.id, {
                image: {
                    url: 'https://files.catbox.moe/lq7nwm.jpg'
                },
                caption: `
*Ragnar CONNECTED*

*PREFIX:* ${config.prefix || process.env.PREFIX || '.'}
*MODE:* ${config.WORK_TYPE || process.env.WORK_TYPE || 'public'}
*SUDO:* ${config.sudo || 'Not set'}

*Made with ❤️*
`
            });
        }

        if (connection === 'close') {
            this.logger.warn('WhatsApp connection closed');

            this.logger.error(
                lastDisconnect?.error?.message || 'unknown connection error'
            );

            this.events.emitEvent('close', lastDisconnect);

            this.conn = null;
            this.events.conn = null;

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

    async messagesUpsert({ messages, type }) {
        if (type !== 'notify' || !messages?.length) return;
        if (!this.pluginsLoaded || !this.conn) return;

        for (const raw of messages) {
            if (!raw.message) continue;

            const message = await serialize(raw, this.conn);

            if (!message || !message.body) continue;

            this.logger.command(
                `${message.sender}: ${message.body}`
            );

            const mode = config.WORK_TYPE || process.env.WORK_TYPE || 'public';
            const isPublic = mode === 'public';
            const isPrivate = mode === 'private';

            if (!isPublic && !(isPrivate && plugins.isOwner(message))) {
                continue;
            }

            const prefix = config.prefix || process.env.PREFIX;

            await handleMessage(message, prefix);
            await dispatchEvents(message, 'text');

            this.events.emitEvent('message', message);
        }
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
            if (!call.isOffer) continue;

            const callerJid = call.from;

            await this.conn.rejectCall(
                call.callId,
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
