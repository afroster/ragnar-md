const { Module } = require('../lib');

const Translator = require('../lib/Class/translate');

// ===== ping.js =====
Module({
    command: 'ping',
    package: 'mics',
    description: 'Replies with the bot latency'
})(async (message) => {
    const start = Date.now();
    const sent = await message.send('🏓 Pong...');
    const latency = Date.now() - start;
    await message.send(`Latency: ${latency} ms`, { edit: sent.key });
});

// ===== translator.js =====
Module({
  command: 'tr',
  package: 'mics',
  description: 'Translate text to any language'
})(async (message, match) => {
  if (!match) return await message.send('_Please provide text and lang_\n\neg: .tr en hello');
  const args = match.split(' ');
  const lang = args[0];
  const text = args.slice(1).join(' ');
  if (!text) return await message.send('_Please provide text _\n\neg: .tr en hello');
  const translator = new Translator();
  const result = await translator.translate(text, lang);
  if (result.status !== 200) return await message.send(`_${result.error}_`);
  const { originalText, translatedText, targetLanguage, sourceLanguage } = result.data;
  const response = `*${translatedText}`;
  await message.send(response);
});

// ===== uptime.js =====
Module({
    command: 'uptime',
    package: 'mics',
    description: 'Shows how long the bot has been running'
})(async (message) => {
    if (!message.fromMe) return;
    const tts = process.uptime();
    const days = Math.floor(tts / 86400);
    const hours = Math.floor((tts % 86400) / 3600);
    const minutes = Math.floor((tts % 3600) / 60);
    const seconds = Math.floor(tts % 60);
    const uptime = `${days}d ${hours}h ${minutes}m ${seconds}s`;
    const sent = await message.send('uptime...');
    await message.send(`*Uptime:* ${uptime}`, { edit: sent.key });
});
