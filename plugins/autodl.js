const { Module, plugins, lang } = require('../lib');
const autodl = require('../lib/autodl');
const { sites, siteFor } = require('../src/sites');

const text = lang.plugins.autodl;
const names = Object.keys(sites);
const mark = on => on ? '✅' : '❌';
const panel = row => [
    text.title,
    '',
    text.chat(text.state(row.enabled)),
    text.downloaded(row.downloads),
    '',
    ...names.map((site, index) => text.site(index + 1, sites[site].name, mark(row[site]))),
    text.toggle(names.length + 1, row.enabled ? 'off' : 'on'),
    '',
    text.panel_help
].join('\n');
async function mayManage(message) {
if (message.isGroup) await message.loadGroupInfo();
return plugins.isOwner(message) || message.isAdmin === true;}
async function save(message, values) {
return message.send(panel(await autodl.change(message, values)));
}

Module({
    command: 'autodl',
    aliases: ['autodownload'],
    package: 'downloader',
    description: text.desc,
    usage: text.usage
})(async (message, match) => {
    if (!await mayManage(message)) return;
    const [first, second] = (match || '').toLowerCase().split(/\s+/);
    const site = siteFor(first);
    if (!first) return message.send(panel(autodl.get(message)));
    if (first === 'on' || first === 'off') return save(message, { enabled: first === 'on' });
    if (site && (second === 'on' || second === 'off')) return save(message, { [site]: second === 'on' });
    if (first === 'list' || first === 'stop') {
        if (!plugins.isOwner(message)) return;
        if (first === 'stop') return message.send(text.stopped(await autodl.stopAll()));
        const chats = autodl.active();
        if (!chats.length) return message.send(text.all_off);
        return message.send(`${text.active_title}\n\n${chats.map((row, index) =>
            text.active_row(index + 1, row.name || row.jid, row.downloads)).join('\n')}`);
    }

    return message.send(text.usage_help.join('\n'));
});
