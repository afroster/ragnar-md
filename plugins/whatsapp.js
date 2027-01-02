const { Module, lang } = require('../lib');
const text = lang.plugins.whatsapp;

Module({
  command: 'wame',
  package: 'whatsapp',
  description: text.wame_desc
})(async (message, match) => {
 let num
 if (message.mention && message.mention[0]) {
 num = message.mention[0]
 } else if (message.quoted) {
 num = message.quoted.participant || message.quoted.sender
 } else if (match) {
 num = match
 } else { num = message.sender }
 num = num.replace(/[^0-9]/g, '')
await message.send(`https://wa.me/${num}`)
})

Module({
  command: 'status',
  package: 'whatsapp',
  description: text.status_desc
})(async (message, match) => {
  let user = message.sender;
  if(message.quoted) user = message.quoted.sender;
  const [statusObj, pfpUrl] = await Promise.all([
  message.fetchStatus(user),message.profilePictureUrl(user).catch(() => null)]);
  if(!statusObj || !statusObj.status) return await message.send(text.no_status);
  const time = new Date(statusObj.setAt).toLocaleString('en-ZA', {timeZone:'Africa/Johannesburg'});
  const caption = `${text.whois(user.split('@')[0])}${statusObj.status}\n\n${text.set_at(time)}`;
  if(pfpUrl) await message.send({image:{url:pfpUrl}, caption}, {mentions:[user]});
  else await message.send(caption, {mentions:[user]});
});

Module({
  command: 'block',
  package: 'whatsapp',
  description: text.block_desc
})(async (message, match) => {
  if (!message.fromMe) return;
  if (!message.quoted) return await message.send(text.reply_user);
  const user = message.quoted.sender;
  await message.blockUser(user);
  await message.send(text.blocked(user.split('@')[0]), { mentions: [user] });
});

Module({
  command: 'unblock',
  package: 'whatsapp',
  description: text.unblock_desc
})(async (message, match) => {
  if (!message.fromMe) return;
  if (!message.quoted) return await message.send(text.reply_user);
  const user = message.quoted.sender;
  await message.unblockUser(user);
  await message.send(text.unblocked(user.split('@')[0]), { mentions: [user] });
});
