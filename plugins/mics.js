const { Module, lang } = require('../lib');
const Translator = require('../lib/Class/translate');
const uiText = lang.plugins.mics;

Module({
    command: 'ping',
    package: 'mics',
    description: uiText.ping_desc
})(async (message) => {
    const start = Date.now();
    const sent = await message.send(uiText.pong);
    const latency = Date.now() - start;
    await message.send(uiText.latency(latency), { edit: sent.key });
});

Module({
  command: 'tr',
  package: 'mics',
  description: uiText.translate_desc
})(async (message, match) => {
  if (!match) return await message.send(uiText.translate_prompt);
  const args = match.split(' ');
  const lang = args[0];
  const text = args.slice(1).join(' ');
  if (!text) return await message.send(uiText.translate_text_prompt);
  const translator = new Translator();
  const result = await translator.translate(text, lang);
  if (result.status !== 200) return await message.send(uiText.translate_error(result.error));
  const { originalText, translatedText, targetLanguage, sourceLanguage } = result.data;
  const response = `*${translatedText}`;
  await message.send(response);
});

Module({
    command: 'uptime',
    package: 'mics',
    description: uiText.uptime_desc
})(async (message) => {
    if (!message.fromMe) return;
    const tts = process.uptime();
    const days = Math.floor(tts / 86400);
    const hours = Math.floor((tts % 86400) / 3600);
    const minutes = Math.floor((tts % 3600) / 60);
    const seconds = Math.floor(tts % 60);
    const uptime = `${days}d ${hours}h ${minutes}m ${seconds}s`;
    const sent = await message.send(uiText.uptime_sending);
    await message.send(uiText.uptime(uptime), { edit: sent.key });
});
