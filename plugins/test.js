var {Module} = require('../lib');
const config = require('../config');

const p = config.prefix || '.';
const notice = () => config.BUTTONS ? '' : '\n\n_Buttons are off (BUTTONS=false), showing text fallback_';

Module({
    on: "text"
}) (async (message) => {
        if (message.body.toLowerCase() === "hey") {
            await message.send("_Hey there_");
        }
        if (message.body.startsWith('btntest_')) {
            await message.send(`_You tapped:_ *${message.body}*\n_type:_ ${message.type}`);
        }
    });

Module({
    command: 'buttons',
    aliases: ['btntest'],
    package: 'test',
    description: 'Send every kind of interactive button to test them'
})(async (message) => {
    await message.sendButtons({
        header: 'Button test',
        text: 'Tap a button below. Quick replies come back to the bot as a normal message.' + notice(),
        footer: 'ragnar-md',
        buttons: [
            { text: 'Ping', id: `${p}ping` },
            { text: 'Raw id reply', id: 'btntest_hello' },
            { text: 'Open repo', url: 'https://github.com/afroster/ragnar-md' },
            { text: 'Copy prefix', copy: p },
            { text: 'Call owner', call: `+${(config.owner || '27000000000').replace(/\D/g, '')}` }
        ]
    });
});

Module({
    command: 'btnimg',
    package: 'test',
    description: 'Buttons with an image header'
})(async (message) => {
    await message.sendButtons({
        image: 'https://files.catbox.moe/lq7nwm.jpg',
        text: 'Interactive message with a media header.' + notice(),
        footer: 'ragnar-md',
        buttons: [
            { text: 'Menu', id: `${p}menu` },
            { text: 'Uptime', id: `${p}uptime` }
        ]
    });
});

Module({
    command: 'select',
    aliases: ['selecttest'],
    package: 'test',
    description: 'Single select (native flow list) test'
})(async (message) => {
    await message.sendSelect({
        header: 'Select test',
        text: 'Open the list and pick a row.' + notice(),
        footer: 'ragnar-md',
        button: 'Open list',
        sections: [
            {
                title: 'Bot',
                highlight: 'Popular',
                rows: [
                    { title: 'Ping', description: 'Check response time', id: `${p}ping` },
                    { title: 'Uptime', description: 'How long the bot has run', id: `${p}uptime` }
                ]
            },
            {
                title: 'Raw ids',
                rows: [
                    { title: 'Row one', description: 'Comes back as btntest_row1', id: 'btntest_row1' },
                    { title: 'Row two', description: 'Comes back as btntest_row2', id: 'btntest_row2' }
                ]
            }
        ],
        buttons: [{ text: 'Back to buttons', id: `${p}buttons` }]
    });
});

Module({
    command: 'listtest',
    package: 'test',
    description: 'Legacy listMessage test (older WhatsApp builds)'
})(async (message) => {
    await message.sendList({
        header: 'Legacy list',
        text: 'Old-style list message.' + notice(),
        footer: 'ragnar-md',
        button: 'Open',
        sections: [{
            title: 'Commands',
            rows: [
                { title: 'Ping', id: `${p}ping` },
                { title: 'Menu', id: `${p}menu` }
            ]
        }]
    });
});
