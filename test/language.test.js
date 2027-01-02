const assert = require('node:assert/strict');
const test = require('node:test');
const { LanguageManager, LANGUAGES } = require('../lib/language');
const { plugins } = require('../lib/lang');

const translator = {
    async translate(text, language) {
        return {
            status: 200,
            data: { translatedText: `[${language}] ${text}` }
        };
    }
};

test('language selection supports the configured locales and persists globally', async () => {
    const saved = new Map();
    const preference = {
        async sync() {},
        async findByPk(key) {
            return saved.has(key) ? { language: saved.get(key) } : null;
        },
        async upsert(row) {
            saved.set(row.key, row.language);
        }
    };
    const sequelize = {
        models: {},
        define(name) {
            this.models[name] = preference;
            return preference;
        }
    };
    const manager = new LanguageManager(translator);
    await manager.init({ sequelize });
    assert.deepEqual(Object.keys(LANGUAGES), ['en', 'es', 'sn', 'zu', 'af', 'ml']);
    assert.equal(await manager.set('ml'), 'ml');

    const reloaded = new LanguageManager(translator);
    await reloaded.init({ sequelize });
    assert.equal(reloaded.language, 'ml');
});

test('message send translates text while preserving URLs and code', async () => {
    const manager = new LanguageManager(translator);
    manager.language = 'es';
    let sent;
    let buttons;
    const message = {
        send: async (payload, options) => {
            sent = { payload, options };
            return 'sent';
        },
        sendReply: async text => text,
        sendList: async options => options,
        sendButtons: async options => {
            buttons = options;
            return options;
        },
        sendSelect: async options => options
    };
    manager.attach(message);

    const result = await message.send('Visit https://example.com and run `npm test`', { edit: 'id' });
    assert.equal(result, 'sent');
    assert.deepEqual(sent, {
        payload: '[es] Visit https://example.com and run `npm test`',
        options: { edit: 'id' }
    });

    const image = Buffer.from('image');
    await message.sendButtons({
        text: 'Choose an option',
        image,
        buttons: [{ text: 'Continue', id: 'continue' }]
    });
    assert.equal(buttons.text, '[es] Choose an option');
    assert.equal(buttons.buttons[0].text, '[es] Continue');
    assert.equal(buttons.buttons[0].id, 'continue');
    assert.equal(buttons.image, image);

    await message.send(image, { caption: 'APK details', fileName: 'app.apk' });
    assert.equal(sent.payload, image);
    assert.equal(sent.options.caption, '[es] APK details');
    assert.equal(sent.options.fileName, 'app.apk');
});

test('plugin text catalog exposes immutable namespaces and dynamic formatters', () => {
    assert.ok(Object.isFrozen(plugins));
    assert.ok(Object.isFrozen(plugins.games));
    assert.equal(plugins.apk.apps_list.format(3), '*APT STORE* (3 apps)');
    assert.equal(plugins.group.approved(2), 'Approved: 2 users');
    assert.equal(
        plugins.games.surrender_player('alice', 'bob', 'ttt-1'),
        '🏳️ alice surrendered bob wins\n▢ Room ID: ttt-1'
    );
});
