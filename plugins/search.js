const { Module } = require('../lib');
const { findLyrics } = require('../src/lyrics');

Module({
    command: 'geniuslyrics',
    aliases: ['genius'],
    package: 'search',
    description: 'Get the full lyrics of a song',
    usage: '<song and artist>'
})(async (message, match) => {
    const query = match?.trim() || message.quoted?.text?.trim();
    if (!query) return message.send('_Give me a song name_\n\nExample: .geniuslyrics blinding lights weeknd');

    const song = await findLyrics(query);
    if (!song) return message.send(`_No lyrics found for "${query}"_\n\nTry the song name together with the artist`);

    const details = [
        `🎵 *${song.title}*`,
        `*Artist:* ${song.artist}`,
        song.album && `*Album:* ${song.album}`,
        song.views && `*Genius views:* ${song.views.toLocaleString('en-US')}`,
        song.url
    ].filter(Boolean).join('\n');

    const text = `${details}\n\n${song.lyrics}`;
    if (song.cover) {
        try {
            return await message.send({ image: { url: song.cover }, caption: text });
        } catch (error) {
            console.error(error.message);
        }
    }

    return message.send(text);
});
