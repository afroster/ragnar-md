const axios = require('axios');
const fs = require('node:fs/promises');
const { Module } = require('../lib/plugins');
const aptoide = require('../src/Aptoide');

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
