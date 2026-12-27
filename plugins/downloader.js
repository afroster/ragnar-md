const { Module } = require('../lib');
const axios = require('axios');

const SongFinder = require('../lib/Class/class');
const fs = require('node:fs/promises');
const aptoide = require('../src/Aptoide');
const Facebook = require('../lib/Class/facebook');
const UrlUtil = require('../lib/UrlUtil');
const instaSave = require('../lib/Class/instagram');
const { TikTokDL } = require('yt-streamer');
const addMeta = require('../lib/Class/metadata');
const youtube = require("../lib/youtube");

// ===== album.js =====
Module({
  command: 'album',
  package: 'downloader',
  description: 'Download a song pack',
})(async (message, match) => {
  if (!match) return await message.send('_Provide album name_');
  const finder = new SongFinder();
  const result = await finder.main(match);
  if (!result?.zip) return await message.send('not found');
  const caption = `*Downloading: ${result.title} album*`;
  await message.send(caption );
  await message.send({ document: { url: result.zip },mimetype: 'application/zip', fileName: `${result.title}.zip` });
});

// ===== downloaders.js =====
const getBuffer = async url => {
    if (!url) return null;
    try {
        const { data } = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: 20000,
            headers: {
                'User-Agent': 'Mozilla/5.0'
            }
        });

        return Buffer.from(data);
    } catch {
        return null;
    }
};

const getQuotedText = message => {
    const quoted = message.quoted;
    return quoted ? quoted.text || quoted.caption || '' : '';
};

const getPackage = caption => {
    const match = caption.match(/Package:\s*([a-zA-Z0-9._]+)/i);
    return match ? match[1] : null;
};

const getSelectedApp = (caption, choice) => {
    const escaped = choice.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(
        `(?:^|\\n)\\s*${escaped}[.)]\\s*([^\\n]+)\\nPackage:\\s*([a-zA-Z0-9._]+)`,
        'i'
    );

    const match = caption.match(regex);
    return match ? match[2] : null;
};

Module({
    command: 'apk',
    aliases: ['app'],
    package: 'downloader',
    description: 'Search and download apps',
    usage: '<app name>'
})(async (message, match) => {
    if (!match) return message.send('_Give me an application name_');
     const res = await aptoide.search(match, { limit: 17 });
        const results = Array.isArray(res)
            ? res
            : res?.apps || [];

        if (!results.length) {
            return message.send('_Not found_');
        }

        const apps = results.map((app, index) =>
            `${index + 1}. ${app.name}\nPackage: ${app.package}`
        ).join('\n\n');

        const caption = [
            '*APT STORE*',
            '',
            apps,
            '',
            '_Reply with a number to view details_'
        ].join('\n');

        const thumbnail = await getBuffer(
            results[0].icon || results[0].thumbnail
        );

        if (thumbnail) {
            return message.send(thumbnail, {
                caption,
                quoted: message
            });
        }

        return message.send(caption, { quoted: message });
    });

Module({ on: 'text' })(async message => {
    if (!message.quoted || !message.body) return;
    const caption = getQuotedText(message);
    const choice = message.body.trim();
    if (caption.includes('*APT STORE*')) {
        if (!/^\d+$/.test(choice)) return;

        const pkgN = getSelectedApp(caption, choice);
        if (!pkgN) {
            return message.send('_Invalid_');
        }try {
            const app = await aptoide.getApp(packageName);
            if (!app) return;
            const details = [
                `Name: ${app.name}`,
                `Package: ${app.package || pkgN}`,
                `Developer: ${app.developer}`,
                `Size: ${app.formattedSize}`,
                '',
                '_Reply with 1 to download_'
            ].join('\n');

            const thumbnail = await getBuffer(
                app.icon || app.thumbnail
            );

            if (thumbnail) {
                return message.send(thumbnail, {
                    caption: details,
                    quoted: message
                });
            }
            return message.send(details, { quoted: message });
        } catch {
            return;
        }
    }
if (
        caption.includes('Developer:') &&
        caption.includes('Package:') &&
        caption.includes('Size:')
    ) {
        if (choice !== '1') return;
        const pkgN = getPackage(caption);
        if (!pkhN) {
            return message.send('_missin info_');
        }try {
            await message.send('_Downloading..._');
            const result = await aptoide.download(pkgM);
            if (!result?.path) return;
            const apk = await fs.readFile(result.path);
            return message.send(apk, {
                mimetype: 'application/vnd.android.package-archive',
                document: true,
                fileName: `${result.name || pkgN}.apk`,
                caption: ['',
                    `Name: ${result.name}`,
                    `Package: ${result.package}`,
                    `Size: ${result.formattedSize}`
                ].join('\n'),
                quoted: message
            });
        } catch {
            return message.send('_err_');
        }
    }
});

// ===== facebook.js =====
Module({
  command: 'fb',
  package: 'downloader',
  description: 'Download Facebook videos'
})(async (message, match) => {
  if (!match) return await message.send('_Please provide a fb url_');
  if (!match.includes('facebook.com') && !match.includes('fb.watch')) {
  return await message.send('_Please provide a valid fb url_'); }
  const fb = new Facebook();
  const result = await fb.download(match);
  if (result.status !== 200) return await message.send(`_${result.message || result.error}_`);
  const dls = result.data;
  const qualities = Object.keys(dls);
  if (qualities.length === 0) return await message.send('_🐱_');
  const qp = qualities.find(q => q.includes('HD')) || qualities[0];
  const downloadUrl = dls[qp];
  await message.send({ video: { url: downloadUrl }, caption: `*Quality:* ${qp}` });
});

Module({
  on: 'text'
})(async (message) => {
  const urls = UrlUtil.extract(message.body);
  const fbUrl = urls.find(url => url.includes('facebook.com') || url.includes('fb.watch'));
  if (!fbUrl) return;
  const fb = new Facebook();
  const result = await fb.download(fbUrl);
  if (result.status !== 200) return await message.send(`_${result.message || result.error}_`);
  const dls = result.data;
  const qualities = Object.keys(dls);
  if (!qualities.length) return;
  const quality = qualities.find(q => q.includes('HD')) || qualities[0];
  await message.send({
    video: { url: dls[quality] },
    caption: `*Quality:* ${quality}`
  });
});

// ===== github.js =====
Module({
  command: 'git',
  package: 'downloader',
  description: 'Download GitHub repo zip',
})(async (message, match) => {
    const ctx = /(?:https?:\/\/|git@)github\.com[\/:]([^\/\s]+)\/([^\/\s]+)(?:\.git)?/;
    const eg = ctx.exec(match);
    if (!eg) return message.send('_Provide git repo_');
    const [_, username, repo] = eg;
    const zip_url = `https://api.github.com/repos/${username}/${repo.replace(/\.git$/, "")}`;
    const res = await axios.get(zip_url).catch(() => null);
    if (!res || res.status !== 200) return;
    const { name, stargazers_count, forks_count } = res.data;
    await message.send({document: { url: `${zip_url}/zipball` }, fileName: `${repo}.zip`, mimetype: "application/zip"});
}); 

Module({
  command: 'github',
  package: 'stalk',
  description: 'GitHub profile info'
})(async (message, match) => {
  const username = match?.trim();
  if (!username) return await message.send('_github <username>_');
  const res = await axios.get(`https://toxicdevilapi.vercel.app/stalk/github_user?username=${username}`);
  const data = res.data?.result;
  if (!data) return await message.send('_not found_');
  const avatar = (await axios.get(data.pp, { responseType: 'arraybuffer' })).data;
  const text =`Name: ${data.name}\n` +
    `User: ${data.username.github}\n` +
    `Bio: ${data.bio || '-'}\n` +
    `Location: ${data.location || '-'}\n` +
    `Repos: ${data.ropos_count} | Gists: ${data.gists_count}\n` +
    `Followers: ${data.followers_count} | Following: ${data.following_count}\n` +
    `Hireable: ${data.hireable ? 'Yes' : 'No'}\n` +
    `Created: ${data.created}\n` +
    `Updated: ${data.last_profile_updated}\n` +
    `Link: ${data.profileUrl}`;
  await message.send({ image: avatar, caption: text });
});

// ===== instagram.js =====
Module({
  command:'insta',
  package:'downloader',
  description:'Download Instagram photo/video',
})(async(message,match)=>{
  if(!match) return await message.send('ig url required')
  const d=await instaSave(match)
  const c=(d.description?`📝 ${d.description}\n`:``)+(d.profileName?`👤 ${d.profileName}\n`:``)+(d.likes?`❤️ ${d.likes}\n`:``)+(d.comments?`💬 ${d.comments}\n`:``)+(d.timeAgo?`⏰ ${d.timeAgo}`:``)
  if(d.MP4) await message.send({video:{url:d.MP4},caption:c})
  else if(d.JPEG) await message.send({image:{url:d.JPEG},caption:c})
  else await message.send('err')
})

Module({on:'text'})(async(message)=>{
  const b=message.body||''
  if(!b.includes('instagram.com')) return
  const d=await instaSave(b)
  const c=(d.description?`📝 ${d.description}\n`:``)+(d.profileName?`👤 ${d.profileName}\n`:``)+(d.likes?`❤️ ${d.likes}\n`:``)+(d.comments?`💬 ${d.comments}\n`:``)+(d.timeAgo?`⏰ ${d.timeAgo}`:``)
  if(d.MP4) await message.send({video:{url:d.MP4},caption:c})
  else if(d.JPEG) await message.send({image:{url:d.JPEG},caption:c})
  else await message.send('err')
})

// ===== tiktok.js =====
Module({command:'tiktok',package:'downloader',description:'Download TikTok videos'})(async(message,match)=>{
    const url=match&&match[1]?match[1].trim():null;
    if(!url||!/https?:\/\/(?:www\.|vt\.)?tiktok\.com\/[^\s]+/i.test(url))return message.send('Please provide a valid tk url');
    const res=await TikTokDL(url);
    if(!res||!res.url)return message.send('err');
    await message.send({video:{url:res.url},caption:`${res.title}\nAuthor: ${res.author}`});
});

Module({on:'text'})(async(message)=>{
    if(!message.body)return;
    const m=message.body.match(/https?:\/\/(?:www\.|vt\.)?tiktok\.com\/[^\s]+/i);
    if(!m)return;
    const res=await TikTokDL(m[0]);
    if(!res||!res.url)return;
    await message.send({video:{url:res.url},caption:`${res.title}\nAuthor: ${res.author}`});
});

// ===== youtube.js =====
const { ytSearch, 
       ytDownload }
       = require('../lib/youtube');

Module({
    command: "song",
    package: "downloader",
    description: "Search YouTube songs"
})(async (message, match) => {
    const query = match?.trim();
    if (!query) {
    return message.send(".song <song name>");}
    const buttons = message.ui.enabled();
    try {  const status = buttons
            ? null
            : await message.send("Searching Yt...");

        const results = await youtube.search(query, {
            limit: 10
        });

        if (!results?.length) return message.send("No found");
        const songs = results.map(video => ({
            title: video.title,
            url: video.url || `https://www.youtube.com/watch?v=${video.id}`,
            duration: video.duration,
            channel: video.author || video.channel?.name || "afrosame_0x"
        }));

        const text = [
            "*RESULTS*",
            `Query: ${query}`,
            "",
            ...songs.map((song, index) =>
                `*${index + 1}. ${song.title}*\n${song.channel} · ${song.duration}\n${message.ui.cmd("play", song.url)}`
            )
        ].join("\n\n");

        if (!buttons) {
            if (status?.key) {
                return message.conn.sendMessage(message.from, {
                    text,
                    edit: status.key
                });
            }

            return message.send(text);
        }

        return message.sendList({
            text,
            header: "ragnar-md",
            body: `Results for: ${query}`,
            footer: "YouTube Music",
            button: "Show Songs",
            sections: [{
                title: "Search Results",
                rows: songs.map(song => ({
                    title: song.title,
                    description: `${song.duration} · ${song.channel}`,
                    id: message.ui.cmd("play", song.url)
                }))
            }]
        });
    } catch (error) {
        console.error(error);
        return message.send("err");
    }
});
                
Module({
    command: "play",
    package: "downloader",
    description: "Download YouTube songs as MP3"
})(async (message, match) => {
    const query = match?.trim();
    if (!query) return message.send("Usage: .play <YouTube URL or song name>");
    try { await message.send("Downloading audio...");
        const results = /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(query)
            ? [{ url: query, title: "YouTube Audio" }]
           : await youtube.search(query, { limit: 1 });
        if (!results?.length) {
            return message.send("No");
        }
        const song = results[0];
        const url = song.url || `https://www.youtube.com/watch?v=${song.id}`;
        const audio = await youtube.downloadAudio(url, {
            bitrate: 128
        });

        if (!audio) return;
        return message.send({
            audio: audio.buffer || audio,
            mimetype: "audio/mpeg",
            fileName: `${song.title || "ragnar"}.mp3`,
            ptt: false
        });
    } catch (error) {
        console.error(error);
        return;    }
});

Module({
    command: 'ytm',
    package: 'downloader',
    description: 'Download YouTube music'
})(async (message, match) => {
    if (!match) return message.send('_Give me a song name_');
    const url = await ytSearch(match);
    if (!url) return message.send('enot found');
    const data = await ytDownload(url);
    if (!data || !data.url) {}
    const caption = `*${match}*

*SONG MENU*

1. Audio

2. MP3 Document

_Reply with 1 or 2_`;

    const thumb = await axios.get(data.thumbnail, {
        responseType: 'arraybuffer'
    });

    await message.send(Buffer.from(thumb.data), {
        caption,
        quoted: message
    });
});

Module({ on: 'text' })(async (message) => {
    if (!message.quoted || !message.body) return;
    const quoted = message.quoted;
    const caption = quoted.text || quoted.caption || '';
    if (!caption.includes('*SONG MENU*')) return;
    const choice = message.body.trim();
    if (!['1', '2'].includes(choice)) return;
    const title = caption.split('\n')[0].replace(/\*/g, '');
    const url = await ytSearch(title);
    if (!url) return message.send('_not found_');
    const data = await ytDownload(url);
    if (!data || !data.url)  return message.send('err');
    const [file, cover] = await Promise.all([
        axios.get(data.url, { responseType: 'arraybuffer' }),
        axios.get(data.thumbnail, { responseType: 'arraybuffer' })
    ]);

    const audio = await addMeta(
        Buffer.from(file.data),
        Buffer.from(cover.data),
        {
            title: data.title || title,
            artist: 'echo',
            album: 'afrosam_'
        }
    );

    if (choice === '1') {
        return message.send(audio, {
            mimetype: 'audio/mpeg',
            ptt: false
        });
    }

    return message.send(audio, {
        mimetype: 'audio/mpeg',
        document: true,
        fileName: `${title}.mp3`
    });
});
