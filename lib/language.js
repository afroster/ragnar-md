const Translator = require('./Class/translate');
const { DataTypes } = require('sequelize');

const LANGUAGES = Object.freeze({
    en: 'English',
    es: 'Spanish',
    sn: 'Shona',
    zu: 'Zulu',
    af: 'Afrikaans',
    ml: 'Malayalam'
});

const PROTECTED_TEXT = /https?:\/\/\S+|`[^`]*`/g;

class LanguageManager {
    constructor(translator = new Translator()) {
        this.translator = translator;
        this.language = 'en';
        this.Preference = null;
        this.translations = new Map();
    }

    resolve(input) {
        const code = String(input || '').trim().toLowerCase();
        return Object.hasOwn(LANGUAGES, code) ? code : null;
    }

    async init(database) {
        const sequelize = database?.sequelize;
        if (!sequelize) throw new Error('A valid database instance is required');

        this.Preference = sequelize.models.BotLanguage || sequelize.define(
            'BotLanguage',
            {
                key: {
                    type: DataTypes.STRING,
                    primaryKey: true
                },
                language: {
                    type: DataTypes.STRING,
                    allowNull: false,
                    defaultValue: 'en'
                }
            },
            { tableName: 'bot_language', timestamps: false }
        );

        await this.Preference.sync();
        const saved = await this.Preference.findByPk('global');
        this.language = this.resolve(saved?.language) || 'en';
        return this;
    }

    async set(input) {
        const language = this.resolve(input);
        if (!language) throw new RangeError(`Unsupported language: ${input}`);
        if (!this.Preference) throw new Error('Language manager has not been initialized');

        await this.Preference.upsert({ key: 'global', language });
        this.language = language;
        return language;
    }

    async translateText(text) {
        const target = this.language;
        if (target === 'en' || !text.trim()) return text;

        const cacheKey = `${target}\0${text}`;
        if (this.translations.has(cacheKey)) return this.translations.get(cacheKey);

        const protectedParts = [];
        const query = text.replace(PROTECTED_TEXT, part => {
            const token = `ZXQRAGNAR${protectedParts.length}XZQ`;
            protectedParts.push(part);
            return token;
        });

        try {
            const result = await this.translator.translate(query, target);
            if (result?.status !== 200 || typeof result.data?.translatedText !== 'string') {
                throw new Error(result?.error || 'Translation returned an invalid response');
            }

            const translated = result.data.translatedText.replace(
                /ZXQRAGNAR(\d+)XZQ/g,
                (token, index) => protectedParts[Number(index)] ?? token
            );
            this.translations.set(cacheKey, translated);
            if (this.translations.size > 500) {
                this.translations.delete(this.translations.keys().next().value);
            }
            return translated;
        } catch (error) {
            console.error(`[LANG] Could not translate bot reply: ${error.message}`);
            return text;
        }
    }

    async translatePayload(payload) {
        if (typeof payload === 'string') return this.translateText(payload);
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
        const prototype = Object.getPrototypeOf(payload);
        if (prototype !== Object.prototype && prototype !== null) return payload;

        const localized = { ...payload };
        for (const key of ['text', 'caption']) {
            if (typeof localized[key] === 'string') {
                localized[key] = await this.translateText(localized[key]);
            }
        }
        return localized;
    }

    async translateUi(value) {
        if (Array.isArray(value)) {
            return Promise.all(value.map(item => this.translateUi(item)));
        }
        if (!value || typeof value !== 'object') return value;
        const prototype = Object.getPrototypeOf(value);
        if (prototype !== Object.prototype && prototype !== null) return value;

        const localized = { ...value };
        for (const [key, item] of Object.entries(localized)) {
            if (typeof item === 'string' && [
                'header', 'text', 'body', 'footer', 'title', 'description',
                'button'
            ].includes(key)) {
                localized[key] = await this.translateText(item);
            } else if (item && typeof item === 'object') {
                localized[key] = await this.translateUi(item);
            }
        }
        return localized;
    }

    attach(message) {
        const send = message.send.bind(message);
        message.send = async (payload, options) =>
            send(
                await this.translatePayload(payload),
                options ? await this.translatePayload(options) : options
            );

        message.sendReply = async text => message.send(text);
        for (const method of ['sendList', 'sendButtons', 'sendSelect']) {
            const original = message[method].bind(message);
            message[method] = async options =>
                original(await this.translateUi(options));
        }
        message.setLanguage = language => {
            this.language = language;
        };
        return message;
    }
}

module.exports = new LanguageManager();
module.exports.LanguageManager = LanguageManager;
module.exports.LANGUAGES = LANGUAGES;
