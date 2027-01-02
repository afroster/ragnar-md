var {Module, lang} = require('../lib');
const config = require('../config');

const p = config.prefix || '.';
const text = lang.plugins.buttons;
const notice = () => config.BUTTONS ? '' : text.fallback;


Module({
    command: 'buttons',
    aliases: ['btntest'],
    package: 'test',
    description: text.desc
})(async (message) => {
    await message.sendButtons({
        header: text.button_header,
        text: text.button_text + notice(),
        footer: text.footer,
        buttons: [{ text: text.ping, id: `${p}ping` },
            { text: text.raw_reply, id: 'btntest_hello' },
            { text: text.open_repo, url: 'https://github.com/afroster/ragnar-md' },
            { text: text.copy_prefix, copy: p },
            { text: text.call_owner, call: `+${(config.owner || '27000000000').replace(/\D/g, '')}` }
        ]
    });
});

Module({
    command: 'btnimg',
    package: 'test',
    description: text.image_desc
})(async (message) => {
    await message.sendButtons({
        image: 'https://files.catbox.moe/lq7nwm.jpg',
        text: text.image_text + notice(),
        footer: text.footer,
        buttons: [{ text: text.menu, id: `${p}menu` },
            { text: text.uptime, id: `${p}uptime` }
        ]
    });
});

Module({
    command: 'select',
    aliases: ['selecttest'],
    package: 'test',
    description: text.select_desc
})(async (message) => {
    await message.sendSelect({
        header: text.select_header,
        text: text.select_text + notice(),
        footer: text.footer,
        button: text.open_list,
        sections: [
            {
                title: text.bot,
                highlight: 'Popular',
                rows: [
                    { title: text.ping, description: text.check_response, id: `${p}ping` },
                    { title: text.uptime, description: text.how_long, id: `${p}uptime` }
                ]
            },
            {
                title: text.raw_ids,
                rows: [
                    { title: text.row_one, description: text.row_one_desc, id: 'btntest_row1' },
                    { title: text.row_two, description: text.row_two_desc, id: 'btntest_row2' }
                ]
            }
        ],
        buttons: [{ text: text.back_buttons, id: `${p}buttons` }]
    });
});

Module({
    command: 'listtest',
    package: 'test',
    description: text.list_desc
})(async (message) => {
    await message.sendList({
        header: text.legacy_header,
        text: text.legacy_text + notice(),
        footer: text.footer,
        button: text.open_list,
        sections: [{
            title: text.commands,
            rows: [
                { title: text.ping, id: `${p}ping` },
                { title: text.menu, id: `${p}menu` }
            ]
        }]
    });
});
