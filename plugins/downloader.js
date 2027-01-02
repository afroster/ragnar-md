const { Module, lang } = require('../lib');
const apkText = lang.plugins.apk;
const text = lang.plugins.downloader;
const axios = require('axios');

const SongFinder = require('../lib/Class/class');
const fs = require('node:fs/promises');
const aptoide = require('../src/Aptoide');
const UrlUtil = require('../lib/UrlUtil');
const addMeta = require('../lib/Class/metadata');
const youtube = require("../lib/youtube");


Module({
  command: 'album',
  package: 'downloader',
  description: text.album_desc,
})(async (message, match) => {
  if (!match) return await message.send(text.album_required);
  const finder = new SongFinder();
  const result = await finder.main(match);
  if (!result?.zip) return await message.send(text.not_found);
  const caption = text.album_caption(result.title);
  await message.send(caption );
  await message.send({ document: { url: result.zip },mimetype: 'application/zip', fileName: `${result.title}.zip` });
});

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
    description: apkText.desc,
    usage: apkText.usage
})(async (message, match) => {
    if (!match) return message.send(apkText.example);
     const res = await aptoide.search(match, { limit: 17 });
        const results = Array.isArray(res)
            ? res
            : res?.apps || [];
        if (!results.length) {
            return message.send(apkText.no_result);
        }

        const apps = results.map((app, index) =>
            `${index + 1}. ${app.name}\n${apkText.package_label} ${app.package}`
        ).join('\n\n');
        const caption = [
            apkText.apps_list.format(results.length),
            '',
            apps,
            '',
            apkText.apps_list.reply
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
    if (caption.includes(apkText.apps_list.title)) {
        if (!/^\d+$/.test(choice)) return;
        const pkgN = getSelectedApp(caption, choice);
        if (!pkgN) {
            return message.send(apkText.invalid);
        }try {
            const app = await aptoide.getApp(pkgN);
            if (!app) return;
            const details = [
                apkText.details.name(app.name),
                apkText.details.package(app.package || pkgN),
                apkText.details.developer(app.developer),
                apkText.details.size(app.formattedSize),
                '',
                apkText.details.prompt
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
        caption.includes(apkText.details.developer_label) &&
        caption.includes('Package:') &&
        caption.includes('Size:')
    ) {
        if (choice !== '1') return;
        const pkgN = getPackage(caption);
        if (!pkgN) {
            return message.send(apkText.missing_info);
        }try {
            await message.send(apkText.downloading);
            const result = await aptoide.download(pkgN);
            if (!result?.path) return;
            const apk = await fs.readFile(result.path);
            return message.send(apk, {
                mimetype: 'application/vnd.android.package-archive',
                document: true,
                fileName: `${result.name || pkgN}.apk`,
                caption: apkText.downloaded(result),
                quoted: message
            });
        } catch {
            return message.send(apkText.error);
        }
    }
});


Module({
  command: 'git',
  aliases: ['gitzip'],
  package: 'downloader',
  description: text.git_desc,
})(async (message, match) => {
    const ctx = /(?:https?:\/\/|git@)github\.com[\/:]([^\/\s]+)\/([^\/\s]+)(?:\.git)?/;
    const eg = ctx.exec(match);
    if (!eg) return message.send(text.git_required);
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
  description: text.github_desc
})(async (message, match) => {
  const username = match?.trim();
  if (!username) return await message.send(text.github_usage);
  const res = await axios.get(`https://toxicdevilapi.vercel.app/stalk/github_user?username=${username}`);
  const data = res.data?.result;
  if (!data) return await message.send(text.github_not_found);
  const avatar = (await axios.get(data.pp, { responseType: 'arraybuffer' })).data;
  const caption = text.github_info(data);
  await message.send({ image: avatar, caption });
});

const { ytSearch, 
       ytDownload }
       = require('../lib/youtube');


Module({
    command: "play",
    package: "downloader",
    description: text.play_desc
})(async (message, match) => {
    const query = match?.trim();
    if (!query) return message.send(text.play_usage);
    try { await message.send(text.downloading_audio);
        const isUrl = /^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(query);
        const result = isUrl ? null : await ytSearch(query);
        if (!isUrl && !result) return message.send(text.no_match);
        const url = isUrl
            ? query
            : typeof result === 'string'
                ? result
                : result.url || `https://www.youtube.com/watch?v=${result.id}`;
        const audio = await ytDownload(url);

        if (!audio) return;
        const title = isUrl ? text.youtube_audio : (result.title || text.fallback_title);
        return message.send({
            audio: audio.buffer || (audio.url ? { url: audio.url } : audio),
            mimetype: "audio/mpeg",
            fileName: `${title}.mp3`,
            ptt: false
        });
    } catch (error) {
        console.error(error);
        return;    }
});

Module({
    command: 'ytm',
    package: 'downloader',
    description: text.ytm_desc
})(async (message, match) => {
    if (!match) return message.send(text.song_required);
    const url = await ytSearch(match);
    if (!url) return message.send(text.error_not_found);
    const data = await ytDownload(url);
    if (!data || !data.url) return message.send(text.download_failed);
    const caption = text.song_menu(match);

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
    if (!url) return message.send(text.not_found_lower);
    const data = await ytDownload(url);
    if (!data || !data.url)  return message.send(text.error_lower);
    const [file, cover] = await Promise.all([
        axios.get(data.url, { responseType: 'arraybuffer' }),
        axios.get(data.thumbnail, { responseType: 'arraybuffer' })
    ]);

    const audio = await addMeta(
        Buffer.from(file.data),
        Buffer.from(cover.data),
        {
            title: data.title || title,
            artist: text.artist_name,
            album: text.album_name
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
