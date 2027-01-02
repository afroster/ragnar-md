const { Module, lang } = require('../lib');
const config = require('../config');
const text = lang.plugins.group;
//const Warn = require('../lib/database/warn');

Module({
    command: 'add',
    package: 'group',
    description: text.add_desc
})(async (message) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isAdmin || !message.isBotAdmin) return;
    const number = message.body.replace(/[^0-9]/g, '');
    if (!number) return message.send(text.number_required);
    const jid = number + '@s.whatsapp.net';
    const res = await message.addParticipant(jid);
    const status = res?.[jid]?.status;
    if (status === 200) {
        await message.send(text.added(number), {
            mentions: [jid]
        });
    } else if (status === 403) {
        await message.send(text.invite_allowed(number), {
            mentions: [jid]
        });
    } else {
        await message.send(text.forbidden(number), {
            mentions: [jid]
        });
    }
});

Module({
    command: 'kick',
    package: 'group',
    description: text.kick_desc
})(async (message) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isAdmin || !message.isBotAdmin) return;
    const jid = message.quoted?.participant || message.body.replace(/[^0-9]/g, '') + '@s.whatsapp.net';
    await message.removeParticipant(jid);
    await message.send(text.removed(jid));
});

Module({
    command: 'promote',
    package: 'group',
    description: text.promote_desc
})(async (message) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isAdmin || !message.isBotAdmin) return;
    const jid = message.quoted?.participant || message.body.replace(/[^0-9]/g, '') + '@s.whatsapp.net';
    await message.promoteParticipant(jid);
    await message.send(text.promoted(jid));
});

Module({
    command: 'demote',
    package: 'group',
    description: text.demote_desc
})(async (message) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isAdmin || !message.isBotAdmin) return;
    const jid = message.quoted?.participant || message.body.replace(/[^0-9]/g, '') + '@s.whatsapp.net';
    await message.demoteParticipant(jid);
    await message.send(text.demoted(jid));
});

Module({
    command: 'close',
    package: 'group',
    description: text.mute_desc
})(async (message) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isAdmin || !message.isBotAdmin) return;
    await message.muteGroup(message.from);
    await message.send(text.muted);
});

Module({
    command: 'unmute',
    package: 'group',
    description: text.unmute_desc
})(async (message) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isAdmin || !message.isBotAdmin) return;
    await message.unmuteGroup(message.from);
    await message.send(text.unmuted);
});

Module({
    command: 'subject',
    package: 'group',
    description: text.subject_desc
})(async (message,match) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isAdmin || !message.isBotAdmin) return;
    if (!match) return;
    await message.setSubject(match);
    await message.send(text.subject_updated);
});

Module({
    command: 'desc',
    package: 'group',
    description: text.group_desc
})(async (message,match) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isAdmin || !message.isBotAdmin) return;
    if (!match) return;
    await message.setDescription(match);
    await message.send(text.description_updated);
});

Module({
    command: 'leave',
    package: 'group',
    description: text.leave_desc
})(async (message) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isfromMe) return;
    await message.send(text.leaving);
    await message.leaveGroup(message.from);
});

Module({
    command: 'approve',
    package: 'group',
    description: text.approve_desc
})(async (message) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isAdmin || !message.isBotAdmin || !message.joinApprovalMode) return;
    const requests = await message.getJoinRequests(message.from);
    if (!requests.length) return message.send(text.no_requests);
    await message.updateJoinRequests(requests, 'approve');
    await message.send(text.approved(requests.length));
});

Module({
    command: 'reject',
    package: 'group',
    description: text.reject_desc
})(async (message) => {
    await message.loadGroupInfo(message.from);
    if (!message.isGroup || !message.isAdmin || !message.isBotAdmin || !message.joinApprovalMode) return;
    const requests = await message.getJoinRequests(message.from);
    if (!requests.length) return message.send(text.no_requests);
    await message.updateJoinRequests(requests, 'reject');
    await message.send(text.rejected(requests.length));
});

/*Module({
    command: 'warn',
    package: 'group',
    description: 'Warn a user in the group'
})(async (message, match) => {
    await message.loadGroupInfo();
    if (!message.isGroup) return;
    if (!message.isAdmin && !message.fromMe) return;
    if (!message.isBotAdmin) return;    
    const x = message.quoted?.sender || message.mentions?.[0];
    if (!x) return message.send('_Tag or reply to a user_');   
    const reason = match || '_no reason_';
    const ctx = await Warn.find({ id: message.from, userid: x }); 
    if (ctx.length >= 3) {
    await message.removeParticipant(x);
    await Warn.deleteMany({ id: message.from, userid: x });
    return message.send(`@${x.split('@')[0]} has been removed`, { mentions: [x] });}   
    await new Warn({id: message.from,userid: x,
        reason: reason,
        warnedBy: message.sender
    }).save();
    
    return message.send(`「 *warning* 」\n\n@${x.split('@')[0]}: ${ctx.length + 1}/3\n\n*Reason*: ${reason}`, { mentions: [x] });
});
*/

Module({
    command: 'resetwarns',
    package: 'group',
    description: text.reset_warns_desc
})(async (message) => {
    await message.loadGroupInfo();
    if (!message.isGroup) return;
    if (!message.isAdmin) return;
    if (!message.isBotAdmin) return;  
    const x = message.quoted?.sender || message.mentions?.[0];
    if (!x) return message.send(text.mention_user);
    await Warn.deleteMany({ id: message.from, userid: x });
    return message.send(text.warning_reset(x.split('@')[0]), { mentions: [x] });
});
        
