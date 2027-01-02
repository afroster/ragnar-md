const { Module, lang } = require('../lib');
const { findLyrics } = require('../src/genius_lyrics');
const text = lang.plugins.genius;

Module({
    command: 'genius',
    aliases: ['geniuslyrics'],
    package: 'search',
    description: text.desc,
    usage: text.usage
})(async (message, match) => {
    const query = match?.trim() || message.quoted?.text?.trim();
    if (!query) return message.send(text.query);
    const song = await findLyrics(query);
    if (!song) return message.send(text.not_found);
    const details = [
        `🎵*${song.title}*`,
        text.artist(song.artist),
        song.album && text.album(song.album),
        song.views && text.views(song.views),
        song.url
    ].filter(Boolean).join('\n');
    const text = `${details}\n\n${song.lyrics}`;
    if (song.cover) {
        try {
            return await message.send({ image: { url: song.cover }, caption: text });
        } catch (error) {
            console.error(error.message);
        } }

    return message.send(text);
});
