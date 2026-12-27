const { Module } = require('../lib');
const axios = require('axios');

const sticker = require('../lib/sticker');
const config = require('../config');

// ===== emojimix.js =====
Module({
  command: 'emojimix',
  package: 'media',
  description: 'Combine 2 emojis'
})(async (message, match) => {
  const [emoji1, emoji2] = match?.split(' ') || [];
  if (!emoji1 || !emoji2) return await message.send('_eg: emojimix 🙂 🙃_');
  const url = `https://toxicdevilapi.vercel.app/other/emoji-mix?emoji1=${emoji1}&emoji2=${emoji2}`;
  const res = await axios.get(url);
  const result = res.data?.result?.[0];
  if (!result) return await message.send('_err_');
  const image = (await axios.get(result, { responseType: 'arraybuffer' })).data;
  const buffer = await sticker.toSticker('image', image, {
    packname: config.packname,
    author: config.author
  });
  await message.send({ sticker: buffer });
});

// ===== sticker.js =====
Module({
  command: 'take',
  package: 'media',
  description: 'Change sticker packname and author'
})(async (message, match) => {
  let mediaa = message.quoted || message;
  if (mediaa.type !== 'stickerMessage') return await message.send('_Reply to a sticker_');
  const [packname, author] = match?.split('|').map(s => s.trim()) || [];
  if (!packname || !author) return await message.send('_use: take new pack | new author_');
  const media = await mediaa.download();
  const buffer = await sticker.addExif(media, {
    packname,
    author
  });

  await message.send({ sticker: buffer });
});

Module({
  command: 'sticker',
  package: 'media',
  description: 'Convert stk'
})(async (message) => {
  let mediaa = message.quoted || message;
  if (!/image|video|gif/.test(mediaa.type)) {
  return await message.send('_Reply to an image or video_'); }
  const media = await mediaa.download();
  const buffer = await sticker.toSticker(mediaa.type, media, {
  packname: config.packname,
  author: config.author
  });
  await message.send({ sticker: buffer });
});
