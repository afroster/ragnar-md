const { Module } = require('../lib');
const axios = require('axios');
const sticker = require('../lib/sticker');
const soundSticker = require('../lib/was-sound-sticker');
const config = require('../config');


Module({
  command: 'emojimix',
  package: 'tools',
  description: 'Combine 2 emojis'
})(async (message, match) => {
  const [emoji1, emoji2] = match?.split(' ') || [];
  if (!emoji1 || !emoji2) return await message.send('_eg: emojimix 🙂 🙃_');
  const url = `https://emojik.vercel.app/s/${encodeURIComponent(emoji1)}_${encodeURIComponent(emoji2)}?size=512`;
  const res = await axios.get(url, { responseType: 'arraybuffer' }).catch(() => null);
  if (!res || !/^image/.test(res.headers['content-type'])) return await message.send('_Those two emojis cannot be mixed_');
  const image = Buffer.from(res.data);
  const buffer = await sticker.toSticker('image', image, {
    packname: config.packname,
    author: config.author
  });
  await message.send({ sticker: buffer });
});


Module({
  command: 'take',
  package: 'tools',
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
  package: 'toola',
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

Module({
  command: 'ssticker',
  aliases: ['soundsticker'],
  package: 'tools',
  description: 'Make a sticker with sound',
  usage: '<buffer>'
})(async (message) => {
  const halves = new Map();
  const h_ex = 10 * 60 * 1000;
  const media = message.quoted || message;
  const isAudio = media.type === 'audioMessage';
  if (!isAudio && !/^(image|video|sticker)Message$/.test(media.type)) {
    return await message.send('_Reply to a video, or to a picture or sticker and then to an audio_');
  }
  const names = { packname: config.packname, author: config.author };
  const buffer = await media.download();
  if (media.type === 'videoMessage') {
    return await message.send(await soundSticker.build({ type: media.type, picture: buffer, ...names }));
  }

  const key = `${message.from}|${message.sender}`;
  const saved = halves.get(key);
  const half = saved && saved.expires > Date.now() ? saved : {};
  if (isAudio) half.audio = buffer;
  else Object.assign(half, { picture: buffer, type: media.type });
  if (!half.audio || !half.picture) {
    halves.set(key, { ...half, expires: Date.now() + h_ex });
    return await message.send(isAudio
      ? '_Sound saved. Now reply .ssticker to a picture or sticker_'
      : '_Picture saved. Now reply .ssticker to an audio or voice note_');
  }

  halves.delete(key);
  await message.send(await soundSticker.build({ ...half, ...names }));
});
