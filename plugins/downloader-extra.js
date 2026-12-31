const { Module } = require('../lib');
const axios = require('axios');
const yts = require('yt-search');
const config = require('../config');
const TikTok = require('../src/tiktok');
const Mediafire = require('../lib/mediafire');
const { gis } = require('./util/core');
const addMeta = require('../lib/Class/metadata');
const { ytDownload } = require('../lib/youtube');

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
    ? `_The file is bigger than ${Math.round(config.maxFileSize / 1024 / 1024)} MB_`
    : null;

Module({
    command: 'tiktok',
    aliases: ['tt', 'tiktokdl'],
    package: 'downloader',
    description: 'Download TikTok videos (no watermark), HD or audio',
    usage: '[hd|audio] <link>'
})(async (message, match) => {
    const mode = /^(hd|audio|mp3)\b/i.exec(match || '')?.[1]?.toLowerCase() || 'video';
    const link = linkFrom(message, match);
    if (!link || !/tiktok\.com/i.test(link)) return message.send(`_Usage: ${p}tiktok [hd|audio] <tiktok link>_`);

    await message.react('⏳').catch(() => {});
    const res = await new TikTok().download(link);
    if (res.status !== 200) return message.send('_Could not fetch that TikTok_');
    const v = res.data;

    try {
        if (mode === 'audio' || mode === 'mp3') {
            const { buffer } = await fetchBuffer(v.musicUrl);
            await message.send({ audio: buffer, mimetype: 'audio/mpeg', fileName: `${v.musicTitle || 'tiktok'}.mp3` });
        } else {
            const { buffer } = await fetchBuffer(mode === 'hd' ? v.hdPlayUrl || v.playUrl : v.playUrl);
            await message.send({
                video: buffer,
                caption: `*${v.nickname}*\n${(v.title || '').slice(0, 900)}\n\nViews: ${v.playCount} | Likes: ${v.diggCount}`
            });
        }
    } catch (error) {
        return message.send(tooBig(error) || '_Download failed_');
    }

    await message.react('').catch(() => {});
    if (mode === 'video') {
        await message.sendButtons({
            text: 'Want something else from this TikTok?',
            buttons: [
                { text: 'HD video', id: `${p}tiktok hd ${link}` },
                { text: 'Audio only', id: `${p}tiktok audio ${link}` }
            ]
        });
    }
});

Module({
    command: 'mediafire',
    aliases: ['mf'],
    package: 'downloader',
    description: 'Download files from MediaFire',
    usage: '<link>'
})(async (message, match) => {
    const link = linkFrom(message, match);
    if (!link || !/mediafire\.com/i.test(link)) return message.send(`_Usage: ${p}mediafire <mediafire link>_`);
    await message.send('_Fetching file..._');
    const info = await new Mediafire().get(link);
    if (!info?.link) return message.send(`_Could not read that link${info?.message ? `: ${info.message}` : ''}_`);
    try {
        const { buffer, headers } = await fetchBuffer(info.link);
        await message.send({
            document: buffer,
            fileName: info.name || 'mediafire-file',
            mimetype: headers['content-type'] || 'application/octet-stream',
            caption: `*${info.name}*\nSize: ${info.size || 'unknown'}`
        });
    } catch (error) {
        return message.send(tooBig(error) || '_Download failed_');
    }
});

Module({
    command: 'gdrive',
    aliases: ['drive'],
    package: 'downloader',
    description: 'Download public Google Drive files',
    usage: '<link>'
})(async (message, match) => {
    const link = linkFrom(message, match);
    const id = link && (/\/d\/([\w-]{10,})/.exec(link)?.[1] || /[?&]id=([\w-]{10,})/.exec(link)?.[1]);
    if (!id) return message.send(`_Usage: ${p}gdrive <google drive file link>_`);
    await message.send('_Downloading..._');
    try {
        const { buffer, headers } = await fetchBuffer(
            `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`
        );
        if (/text\/html/.test(headers['content-type'] || '')) {
            return message.send('_That file is private or not shared publicly_');
        }
        const disposition = headers['content-disposition'] || '';
        const fileName = decodeURIComponent(
            /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1] || /filename="?([^";]+)"?/i.exec(disposition)?.[1] || `${id}`
        );
        await message.send({
            document: buffer,
            fileName,
            mimetype: headers['content-type'] || 'application/octet-stream',
            caption: `*${fileName}*\nSize: ${(buffer.length / 1024 / 1024).toFixed(2)} MB`
        });
    } catch (error) {
        return message.send(tooBig(error) || '_Download failed_');
    }
});

Module({
    command: 'img',
    aliases: ['image', 'gimage'],
    package: 'downloader',
    description: 'Search and download images from Google',
    usage: '<query> [| count]'
})(async (message, match) => {
    const [query, countText] = String(match || '').split('|').map(s => s.trim());
    if (!query) return message.send(`_Usage: ${p}img cats | 3_`);
    const count = Math.min(Math.max(parseInt(countText) || 3, 1), 5);
    const results = await gis(query).catch(() => []);
    if (!results?.length) return message.send('_No images found_');
    let sent = 0;
    for (const item of results) {
        if (sent >= count) break;
        try {
            const { buffer } = await fetchBuffer(item.url || item);
            await message.send({ image: buffer, caption: sent === 0 ? `*${query}*` : '' });
            sent++;
        } catch {}
    }
    if (!sent) return message.send('_Could not download any image_');
});

Module({
    command: 'yts',
    aliases: ['ytsearch'],
    package: 'downloader',
    description: 'Search YouTube and pick a song to download',
    usage: '<query>'
})(async (message, match) => {
    if (!match) return message.send(`_Usage: ${p}yts <song name>_`);
    const { videos } = await yts(match);
    if (!videos?.length) return message.send('_No results_');
    const top = videos.slice(0, 10);
    await message.sendSelect({
        header: 'YouTube search',
        text: `Results for *${match}*`,
        footer: 'Pick one to download',
        button: 'Results',
        image: top[0].thumbnail,
        sections: [
            {
                title: 'Audio',
                rows: top.map(v => ({
                    title: v.title,
                    description: `${v.timestamp} | ${v.author?.name || ''}`,
                    id: `${p}ytmget audio ${v.url}`
                }))
            },
            {
                title: 'MP3 document',
                rows: top.slice(0, 5).map(v => ({
                    title: v.title,
                    description: `${v.timestamp} | document`,
                    id: `${p}ytmget doc ${v.url}`
                }))
            }
        ]
    });
});

Module({
    command: 'ytmget',
    package: 'downloader',
    description: 'Download a YouTube song by link (used by buttons)',
    usage: '<audio|doc> <link>'
})(async (message, match) => {
    const [mode = 'audio', ...rest] = String(match || '').trim().split(/\s+/);
    const url = firstUrl(rest.join(' ')) || firstUrl(mode);
    if (!url) return message.send(`_Usage: ${p}ytmget <audio|doc> <youtube link>_`);
    await message.react('⏳').catch(() => {});
    const data = await ytDownload(url).catch(() => null);
    if (!data?.url) return message.send('_Download failed_');
    const [file, cover] = await Promise.all([
        fetchBuffer(data.url),
        data.thumbnail ? fetchBuffer(data.thumbnail).catch(() => null) : null
    ]).catch(() => []);
    if (!file) return message.send('_Download failed_');
    const title = data.title || 'audio';
    const audio = cover
        ? await addMeta(file.buffer, cover.buffer, { title, artist: 'echo', album: 'afrosam_' }).catch(() => file.buffer)
        : file.buffer;
    await message.react('').catch(() => {});
    if (mode === 'doc') {
        return message.send({ document: audio, mimetype: 'audio/mpeg', fileName: `${title}.mp3` });
    }
    return message.send({ audio, mimetype: 'audio/mpeg', ptt: false });
});
