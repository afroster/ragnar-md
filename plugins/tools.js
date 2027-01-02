const { Module, lang } = require('../lib');
const axios = require('axios');
const fs = require('fs');
const converter = require('../lib/converter')
const text = lang.plugins.tools;


Module({
  command: 'get',
  package: 'tools',
  description: text.get_desc,
})(async (message, match) => {
  const input = match || message.quoted?.text || '';
  if (!input) return await message.send(text.url_required);
  const url = (input.match(/https?:\/\/[^\s]+/) || [])[0];
  if (!url) return await message.send(text.invalid_url);
  const config = {
    method: 'get',
    url,
    responseType: 'arraybuffer',
    maxRedirects: 10,
    validateStatus: s => s >= 200 && s < 400,
    headers: { 'User-Agent': 'Mozilla/5.0', Accept: '*/*' }
  };

  const res = await axios(config);
  const data = Buffer.from(res.data);
  let type = res.headers['content-type'] || '';
  const size = parseInt(res.headers['content-length'] || data.length);
  if (size > 100 * 1024 * 1024) return await message.send(text.too_large);
  const extMap = {
    'image/jpeg': '.jpg','image/png': '.png','image/gif': '.gif','image/webp': '.webp',
    'audio/mpeg': '.mp3','audio/mp4': '.m4a','audio/ogg': '.ogg',
    'video/mp4': '.mp4','video/quicktime': '.mov',
    'application/pdf': '.pdf',
    'text/plain': '.txt','application/json': '.json','text/html': '.html',
    'application/zip': '.zip','application/x-rar-compressed': '.rar'
  };

  const extFromType = extMap[type] || '';
  const urlPath = new URL(url).pathname;
  const urlName = urlPath.split('/').pop();
  const hasExt = urlName && urlName.includes('.') ? urlName : 'file' + extFromType;
  const cd = res.headers['content-disposition'];
  const fileName = cd ? (cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1] || hasExt) : hasExt;
  if (type.startsWith('image/')) {
    return await message.send({ image: data, mimetype: type, fileName }, { quoted: message });
  } else if (type.startsWith('video/')) {
    return await message.send({ video: data, mimetype: type, fileName }, { quoted: message });
  } else if (type.startsWith('audio/') || urlName.endsWith('.mp3') || urlName.endsWith('.m4a') || urlName.endsWith('.ogg')) {
    return await message.send({ audio: data, mimetype: type || 'audio/mpeg', fileName }, { quoted: message });
  } else if (type.startsWith('text/') || type.includes('json')) {
    const text = data.toString('utf-8');
    return await message.send(text.length > 4000 ? text.slice(0, 3900) + '...' : text);
  } else {
    return await message.send({ document: data, mimetype: type || 'application/octet-stream', fileName }, { quoted: message });
  }
});


Module({
  command: "getcmd",
  package: "tools",
  description: text.getcmd_desc
})(async (message, match) => {
  if (!message.fromMe) return;
  if (!match) return await message.send(text.file_path);
  const file = match.trim();
  if (!fs.existsSync(file)) return await message.send(text.file_not_found);
  const data = fs.readFileSync(file, "utf8");
  if (data.length > 4000) {
  return await message.send({document: Buffer.from(data), mimetype: "text/plain",fileName: file.split("/").pop()});}
  return await message.send("```\n" + data + "\n```");
});


Module({
  command: 'ssweb',
  package: 'tools',
  description: text.ssweb_desc
})(async (message, match) => {
  let url = match?.trim() || message.quoted?.body?.trim();
  if (!/^https?:\/\//i.test(url)) return await message.send(text.ssweb_usage);
  const link = `https://image.thum.io/get/width/1200/crop/900/fullpage/${url}`;
  const img = (await axios.get(link, { responseType: 'arraybuffer' })).data;
  await message.send({ image: img });
});


Module({
  command: 'short',
  package: 'tools',
  description: text.short_desc,
})(async (message, match) => {
  const url = (match || message.quoted?.text || '').trim();
  if (!url || !url.startsWith('http')) return await message.send(text.valid_url);
  const res = await axios.get(`https://tinyurl.com/api-create.php?url=${url}`);
  await message.send(text.short_url(res.data));
});

Module({
  command: 'qr',
  package: 'tools',
  description: text.qr_desc,
})(async (message, match) => {
  const text = match || message.quoted?.text;
  if (!text) return await message.send(lang.plugins.tools.text_required);
  const img = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${text}`;
  await message.send({ image: { url: img } }, { quoted: message });
});

Module({
  command: 'calc',
  package: 'tools',
  description: text.calc_desc,
})(async (message, match) => {
if (!match) return await message.send(text.expression_required);
try {const result = eval(match.replace(/[^-()\d/*+.]/g, ''));
await message.send(text.answer(result));
} catch {
await message.send(text.invalid);
}});


Module({
  command: 'tomp3',
  aliases: ['mp3'],
  description: text.tomp3_desc,
  package: 'tools'
})(async (message) => {
  try {
    const { buffer, mimetype } = await converter.downloadQuotedMedia(message);
    if (!/video|audio/.test(mimetype)) return message.send(text.valid_media);
    const output = await converter.toMp3(buffer, mimetype);
    return message.send({ audio: output, mimetype: 'audio/mpeg', fileName: 'converted.mp3' });
  } catch (error) {
    return message.send(text.conversion_failed(error.message));
  }
});

const addMediaConverter = (command, aliases, description, converterName, sendOptions) => {
  Module({ command, aliases, description, package: 'tools' })(async (message) => {
    try {
      const { buffer, mimetype } = await converter.downloadQuotedMedia(message);
      if (!mimetype) return message.send(text.reply_media);
      const output = await converter[converterName](buffer, mimetype);
      return message.send(sendOptions(output));
    } catch (error) {
      return message.send(text.converter_error(error.message));
    }
  });
};

addMediaConverter('tomp4', ['mp4'], text.converter_desc.tomp4, 'toMp4',
  output => ({ video: output, mimetype: 'video/mp4', fileName: 'converted.mp4' }));
addMediaConverter('tomov', ['mov'], text.converter_desc.tomov, 'toMov',
  output => ({ video: output, mimetype: 'video/quicktime', fileName: 'converted.mov' }));
addMediaConverter('towav', ['wav'], text.converter_desc.towav, 'toWav',
  output => ({ audio: output, mimetype: 'audio/wav', fileName: 'converted.wav' }));
addMediaConverter('toogg', ['ogg'], text.converter_desc.toogg, 'toOgg',
  output => ({ audio: output, mimetype: 'audio/ogg', fileName: 'converted.ogg' }));
addMediaConverter('togif', ['gif'], text.converter_desc.togif, 'toGif',
  output => ({ document: output, mimetype: 'image/gif', fileName: 'converted.gif' }));
addMediaConverter('topng', ['png'], text.converter_desc.topng, 'toPng',
  output => ({ image: output, mimetype: 'image/png', fileName: 'converted.png' }));
addMediaConverter('tojpg', ['jpg', 'jpeg'], text.converter_desc.tojpg, 'toJpg',
  output => ({ image: output, mimetype: 'image/jpeg', fileName: 'converted.jpg' }));
addMediaConverter('towebp', ['webp'], text.converter_desc.towebp, 'toWebp',
  output => ({ image: output, mimetype: 'image/webp', fileName: 'converted.webp' }));
addMediaConverter('tovideo', ['video'], text.converter_desc.tovideo, 'toVideo',
  output => ({ video: output, mimetype: 'video/mp4', fileName: 'converted.mp4' }));
