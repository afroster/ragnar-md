const { Module, plugins } = require('../lib');
const autodl = require('../lib/autodl');
const { sites, siteFor } = require('../lib/Class/sites');
const { sendMenu, menuText } = require('../lib/menus');

const TITLE = '*AUTO DOWNLOAD*';
const names = Object.keys(sites);
const mark = on => on ? '✅' : '❌';

const panel = row => [
    TITLE,
    '',
    `This chat: *${row.enabled ? 'ON' : 'OFF'}*`,
    `Downloaded here: ${row.downloads}`,
    '',
    ...names.map((site, index) => `${index + 1}. ${sites[site].name} ${mark(row[site])}`),
    `${names.length + 1}. Turn auto download ${row.enabled ? 'off' : 'on'}`,
    '',
    '_Send a number to change it_'
].join('\n');

async function mayManage(message) {
    if (message.isGroup) await message.loadGroupInfo();
    return plugins.isOwner(message) || message.isAdmin === true;
}

async function save(message, values) {
    return sendMenu(message, panel(await autodl.change(message, values)));
}

Module({
    command: 'autodl',
    aliases: ['autodownload'],
    package: 'downloader',
    description: 'Manage automatic downloads: on, off, <site> on/off, list, stop',
    usage: '<on/off>'
})(async (message, match) => {
    if (!await mayManage(message)) return message.send('_Only the owner or a group admin can change this_');

    const [first, second] = (match || '').toLowerCase().split(/\s+/);
    const site = siteFor(first);

    if (!first) return sendMenu(message, panel(autodl.get(message)));
    if (first === 'on' || first === 'off') return save(message, { enabled: first === 'on' });
    if (site && (second === 'on' || second === 'off')) return save(message, { [site]: second === 'on' });

    if (first === 'list' || first === 'stop') {
        if (!plugins.isOwner(message)) return message.send('_Only the owner can use this_');
        if (first === 'stop') return message.send(`_Auto download is now off in every chat (it was on in ${await autodl.stopAll()})_`);

        const chats = autodl.active();
        if (!chats.length) return message.send('_Auto download is off in every chat_');
        return message.send(`*AUTO DOWNLOAD IS ON IN*\n\n${chats.map((row, index) =>
            `${index + 1}. ${row.name || row.jid} (${row.downloads} downloaded)`).join('\n')}`);
    }

    return message.send([
        '*.autodl* - see and change the settings',
        '*.autodl on* / *off* - this chat',
        '*.autodl fb on* / *off* - one site (fb, ig, pin, x)',
        '*.autodl list* - chats where it is on',
        '*.autodl stop* - turn it off everywhere'
    ].join('\n'));
});

Module({ on: 'text' })(async message => {
    if (!menuText(message).startsWith(TITLE)) return;

    const choice = Number(message.body.trim());
    if (!Number.isInteger(choice) || choice < 1 || choice > names.length + 1) return;
    if (!await mayManage(message)) return;

    const row = autodl.get(message);
    const key = names[choice - 1] || 'enabled';
    await save(message, { [key]: !row[key] });
});
