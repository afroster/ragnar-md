const { Module } = require('../lib');
const { recognize } = require('../src/recognize');

const hasSound = media => ['audioMessage', 'videoMessage'].includes(media?.type) ||
    /^(audio|video)\//.test(media?.mimetype || media?.content?.mimetype || '');

Module({
    command: 'find',
    aliases: ['shazam', 'whatsong', 'acr'],
    package: 'search',
    description: 'Find the name of a song from a voice note, audio or video',
    usage: '<buffer>',
    cooldown: 5
})(async (message) => {
    const media = [message.quoted, message].find(hasSound);
    if (!media) return message.send('_Reply to a voice note, song or video with_');
    await message.react('🎧');
    let song;
    try {
        const buffer = await media.download();
        song = await recognize(buffer, media.mimetype || media.content?.mimetype);
    } catch (error) {
      return message.send('_Could not check_');
    }

    if (!song) return message.send('_No song found_');
    const text = [
        `🎧 *${song.title}*\n`,
        `*Artist:* ${song.artist}\n`,
        song.album && `*Album:* ${song.album}\n`,
        song.released && `*Released:* ${song.released}\n`,
        song.genre && `*Genre:* ${song.genre}\n`,
        song.url
    ].filter(Boolean).join('\n');

    if (song.cover) {
        try {
            return await message.send({ image: { url: song.cover }, caption: text });
        } catch (error) {}}
    return message.send(text);
});
