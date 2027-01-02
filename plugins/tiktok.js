const { Module, lang } = require('../lib');
const config = require('../config');
const TikTok = require('../src/tiktok');
const text = lang.plugins.tiktok;
const p = config.prefix || '.';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';
const firstUrl = text => String(text || '').match(/https?:\/\/\S+/i)?.[0] || null;
const linkFrom = (message, match) => firstUrl(match) || firstUrl(message.quoted?.body);
const fetchBuffer = async url => {
    const { data, headers } = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 120000,
        maxContentLength: config.maxFileSize,
        headers: { 'User-Agent': UA }
    });
    return { buffer: Buffer.from(data), headers };
};

const tooBig = error => /maxContentLength/.test(error?.message || '')
    ? text.too_big(Math.round(config.maxFileSize / 1024 / 1024))
    : null;

Module({
    command: 'tiktok',
    aliases: ['tt', 'tiktokdl'],
    package: 'downloader',
    description: text.desc,
    usage: text.usage
})(async (message, match) => {
    const input = (match || '').trim();
    const args = input.match(/^(hd|audio|mp3)\s+(.+)$/i);
    const mode = args?.[1]?.toLowerCase() || 'video';
    const link = args?.[2]?.trim() || linkFrom(message, input);
    if (!link || !/tiktok\.com/i.test(link)) {
    return message.send(text.help(p));}
    try { const result = await new TikTok().download(link);
        if (result.status !== 200) {
            return message.send(text.error);
        }

        const data = result.data;
        const options = [{text: text.hd,
                id: message.ui.cmd('tiktok', 'hd', link)},
            {text: text.audio,
              id: message.ui.cmd('tiktok', 'audio', link)}
              ];
        if (mode === 'audio' || mode === 'mp3') {
            const { buffer } = await fetchBuffer(data.musicUrl);
            return await message.send({
                audio: buffer,
                mimetype: 'audio/mpeg',
                fileName: `${data.musicTitle || 'tiktok'}.mp3`
            });
        }

        const videoUrl = mode === 'hd'
        ? data.hdPlayUrl || data.playUrl
        : data.playUrl;
        const { buffer } = await fetchBuffer(videoUrl);
        await message.send({
            video: buffer,
            caption: text.caption(data.nickname, (data.title || '').slice(0, 900), data.playCount, data.diggCount)
        });
        if (mode === 'video' && message.ui.enabled()) {
            await message.sendButtons({
                text: text.choose_format,
                buttons: options
            });
        }
    } catch (error) {
        return message.send(tooBig(error));
    } finally {
        await message.react('').catch(() => {});
    }
});
