const { Module } = require('../lib');
const axios = require('axios');

// ===== gemini.js =====
Module({
    command: 'gemini',
    package: 'ai',
    description: 'Ask Gemini 2.5 with text and optional image'
})(async (message, match) => {
    const api = 'AIzaSyClFUKysXJj-v4NxGwVeQZN7ygds7dpkcs';
    const prompt = match && match[1] ? match[1] : 'Describe this image';
    let contents = [{ parts: [{ text: prompt }] }];
    if (message.quoted && message.quoted.type === 'imageMessage') {
    const buffer = await message.quoted.download();
    const base64 = buffer.toString('base64');
    contents[0].parts.push({
        inline_data: {
        mime_type: 'image/jpeg',
        data: base64
            }
        });}
    const res = await axios.post(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    { contents },
    { headers: { 'Content-Type': 'application/json', 'X-goog-api-key': api } });
    const output = res.data?.candidates?.[0]?.content?.parts?.[0]?.text || 'err';
    await message.send(output);
});

// ===== kimi.js =====
Module({
  command: 'kimi',
  package: 'ai',
  description: 'Ask Kimi AI'
})(async (message, match) => {
  const q = match.trim()
  if (!q) return await message.send('usage: kimi <your question>')
  const url = `https://api.naxordeve.qzz.io/ai/chat/kimi?question=${q}&model=k1.5&search=false&deep_research=true`
  const res = await axios.get(url, { timeout: 20000 })
  if (!res.data?.success) return await message.send('error')
  const text = res.data.data?.text || 'busy'
  if (text.length < 4000) return await message.send(text)
  for (let i = 0; i < text.length; i += 3500) {
  await message.send(text.slice(i, i + 3500))
  }
})
