const { Module } = require('../lib');
const axios = require('axios');
const fs = require('fs');

const StickerBuilder = require('../lib/sticker');
const ffmpeg = require('fluent-ffmpeg')
const path = require('path')
const os = require('os');

// ===== carbon.js =====
Module({
  command: "carbon",
  package: "tools"
})(async (message, match) => {
  if (!match) return message.send("_Please provide code_");
  let code = match;
  let url = `https://api.naxordeve.qzz.io/tools/carbon?code=${code}`;
  await message.send({image: { url },caption: "*Carbon*"
  });
});

// ===== circle.js =====
Module({
  command: "circle",
  package: "tools",
  description: "Convert an image into a circle"
})(async (message) => {
  if (!message.quoted || !/imageMessage/.test(message.quoted.type)) {
  return message.send("_Reply to an image_");}
  let buf = await message.quoted.download();
  let circled = await StickerBuilder.circleImage(buf);
  await message.send({ image: circled });
});

// ===== fetch.js =====
Module({
  command: 'get',
  package: 'tools',
  description: 'Download file, image, video, audio, etc',
})(async (message, match) => {
  const input = match || message.quoted?.text || '';
  if (!input) return await message.send('_url required_');
  const url = (input.match(/https?:\/\/[^\s]+/) || [])[0];
  if (!url) return await message.send('_Invalid URL_');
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
  if (size > 100 * 1024 * 1024) return await message.send('_File too large_');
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

// ===== getfile.js =====
Module({
  command: "getcmd",
  package: "tools",
  description: "Get file source code"
})(async (message, match) => {
  if (!message.fromMe) return;
  if (!match) return await message.send("_Give a file path, e.g. `plugins/ping.js`_");
  const file = match.trim();
  if (!fs.existsSync(file)) return await message.send("_File not found_");
  const data = fs.readFileSync(file, "utf8");
  if (data.length > 4000) {
  return await message.send({document: Buffer.from(data), mimetype: "text/plain",fileName: file.split("/").pop()});}
  return await message.send("```\n" + data + "\n```");
});

// ===== ssweb.js =====
Module({
  command: 'ssweb',
  package: 'tools',
  description: 'Full-page web screenshot'
})(async (message, match) => {
  let url = match?.trim() || message.quoted?.body?.trim();
  if (!/^https?:\/\//i.test(url)) return await message.send('_ssweb <url> or reply to url_');
  const link = `https://image.thum.io/get/width/1200/crop/900/fullpage/${url}`;
  const img = (await axios.get(link, { responseType: 'arraybuffer' })).data;
  await message.send({ image: img });
});


Module({
  command: 'short',
  package: 'tools',
  description: 'Shorten a url using tinyurl',
})(async (message, match) => {
  const url = (match || message.quoted?.text || '').trim();
  if (!url || !url.startsWith('http')) return await message.send('_valid url required_');
  const res = await axios.get(`https://tinyurl.com/api-create.php?url=${url}`);
  await message.send(`*short:*\n${res.data}`);
});

Module({
  command: 'qr',
  package: 'tools',
  description: 'Generate QR code',
})(async (message, match) => {
  const text = match || message.quoted?.text;
  if (!text) return await message.send('_text required_');
  const img = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${text}`;
  await message.send({ image: { url: img } }, { quoted: message });
});

Module({
  command: 'calc',
  package: 'tools',
  description: 'Solve math expressions',
})(async (message, match) => {
if (!match) return await message.send('_expression required_');
try {const result = eval(match.replace(/[^-()\d/*+.]/g, ''));
await message.send(`*answer*:\n\n*${result}*`);
} catch {
await message.send('_invalid_');
}});

// ===== tomp3.js =====
Module({
  command: "tomp3",
  description: "Convert video/audio to MP3",
  package: "tools"
})(async (message, match) => {
  if (!message.quoted) return message.send("Reply to a video or audio file")
  const mime = message.quoted.msg.mimetype || ''
  if (!/video|audio/.test(mime)) return message.send("Reply to a valid video/audio file")
  const buffer = await message.quoted.download();
  const tmc = (buf, ext) => { const p = path.join(os.tmpdir(), `tmp-${Date.now()}.${ext}`); fs.writeFileSync(p, buf); return p }
  const convertToMp3 = async (buf) => {
  const inFile = tmc(buf,'mp4'), outFile = tmc(Buffer.alloc(0),'mp3')
  await new Promise((res,rej) => { ffmpeg(inFile).addOptions(["-y","-i",inFile,"-vn","-ac","2","-b:a","128k","-ar","44100","-f","mp3"]).on('error', e=>rej(e)).on('end', ()=>res(true)).save(outFile) })
  const mp3 = fs.readFileSync(outFile); fs.unlinkSync(inFile); fs.unlinkSync(outFile); return mp3}
  const mp3Buffer = await convertToMp3(buffer)
  return message.send({ audio: mp3Buffer, mimetype: "audio/mpeg" })
})
