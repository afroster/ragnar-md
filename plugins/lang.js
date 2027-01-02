const { Module, lang } = require('../lib');
const language = require('../lib/language');
const { LANGUAGES } = language;
const text = lang.plugins.language;

Module({
    command: 'lang',
    aliases: ['language'],
    package: 'core',
    description: text.desc,
    usage: text.usage,
    owner: true
})(async (message, match) => {
    const input = (match || '').trim();
    if (!input) {
        return message.send(
            `${text.current(LANGUAGES[language.language], language.language)}\n` +
            `${text.available(Object.entries(LANGUAGES).map(([code, name]) =>
                `${code} (${name})`).join(', '))}\n` +
            text.usage_line
        );
    }

    const code = language.resolve(input);
    if (!code) {
        return message.send(text.unsupported(Object.keys(LANGUAGES).join(', ')));
    }

    await language.set(code);
    message.setLanguage(code);
    return message.send(text.changed(LANGUAGES[code]));
});
