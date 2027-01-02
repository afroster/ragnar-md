const { Module, lang } = require('../lib');
const { recognize } = require('../src/recognize');
const text = lang.plugins.recognize;

const hasSound = media => ['audioMessage', 'videoMessage'].includes(media?.type) ||
    /^(audio|video)\//.test(media?.mimetype || media?.content?.mimetype || '');

Module({
    command: 'find',
    aliases: ['shazam', 'whatsong', 'acr'],
    package: 'search',
    description: text.desc,
    usage: text.usage,
    cooldown: 5
})(async (message) => {
    const media = [message.quoted, message].find(hasSound);
    if (!media) return message.send(text.reply_prompt);
    await message.react('🎧');
    let song;
    try {
        const buffer = await media.download();
        song = await recognize(buffer, media.mimetype || media.content?.mimetype);
    } catch (error) {
      return message.send(text.could_not_check);
    }

    if (!song) return message.send(text.no_song);
    const text = [
        `🎧 *${song.title}*\n`,
        text.artist(song.artist),
        song.album && `*Album:* ${song.album}\n`,
        song.released && text.released(song.released),
        song.genre && text.genre(song.genre),
        song.url
    ].filter(Boolean).join('\n');

    if (song.cover) {
        try {
            return await message.send({ image: { url: song.cover }, caption: text });
        } catch (error) {}}
    return message.send(text);
});
