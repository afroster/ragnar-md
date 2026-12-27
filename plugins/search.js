const { Module } = require('../lib');
const axios = require('axios');
const cheerio = require('cheerio');

const fetch = require('node-fetch');

// ===== genius.js =====
Module({
    command: 'geniuslyrics',
    description: 'Search song lyrics',
    package: 'search'
})(async (message, match) => {
  const alert='https://www.mzazi.shop/api/lyrics/genius',_afro_='mzazi_GL-oBSPZrD87c7Tcp-ZOAESJROAM9HMP',query=(match||message['body']?.['split']('\x20')['slice'](0x1)['join']('\x20'))?.['trim']();if(!query)return message['send']('Provide\x20a\x20song\x20name.\x0aExample:\x20.lyrics\x20blinding\x20lights\x20weeknd');const {data}=await axios['get'](alert,{'params':{'q':query,'apikey':_afro_},'timeout':0x7530});var {}=(this===globalThis&&(globalThis['alert']=alert,globalThis['_afro_']=_afro_,globalThis['query']=query,globalThis['data']=data),0x0);
        if (!data?.status || !data.result?.length) return message.send('_Nor lyrics found_');
        const songs = data.result.slice(0, 5);
        const caption = songs.map((song, index) => {
            return `*${index + 1}. ${song.title}*\n` +
                `*Artist:* ${song.artist}\n` +
                `*Views:* ${(song.stats?.pageviews || 0).toLocaleString()}\n` +
                `*URL:* ${song.url}`;
        }).join('\n\n');

        const artwork = songs[0].song_art;
        if (artwork) {
            try {
                const { data: image } = await axios.get(artwork, {
                    responseType: 'arraybuffer',
                    timeout: 20000
                });

                return message.send({
                    image: Buffer.from(image),
                    caption
                });
            } catch (error) {
                console.error(error.message);
            }}

        return message.send(caption);
});

// ===== pinterest.js =====
Module({
  command: "pinterest",
  package: "search",
  description: "Search Pinterest images"
})(async (message, match) => {
  if (!match) return message.send("_Please provide a search term_")
  let query = match.trim();
  let res 
  res = await axios.get(`https://garfield-apis.onrender.com/search/pinterest?query=${query}`)
  let data = res.data
  if (!data.results || data.results.length === 0) return message.send("_err_")
  let results = data.results.slice(0, 5)
  for (let url of results) {
  await message.sendFromUrl(url)
  }
})

Module({
  command: 'pint',
  package: 'downloader',
  description: 'Search Pinterest images'
})(async (message, match) => {
  if (!match) return message.send('Enter a search keyword or pinterest url');
  let img;
  if (/^(https?:\/\/)?(www\.)?(pin\.it|pinterest\.com)\/.+/.test(match)) {
    const res = await axios.get(match, {
      maxRedirects: 5,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    const $ = cheerio.load(res.data);
    img = $('meta[property="og:image"]').attr('content');
    if (!img) return message.send('_not found_');
  } else {
    const q = `${match} site:pinterest.com`;
    const url = `https://www.google.com/search?q=${q}&tbm=isch`;
    const { data } = await axios.get(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' }});
    const $ = cheerio.load(data);
    const images = [];
    $('img').each((_, el) => {
    const src = $(el).attr('data-iurl') || $(el).attr('data-src') || $(el).attr('src');
    if (src?.startsWith('http')) images.push(src); });
    if (!images.length) return message.send('_eish_');
    img = images[Math.floor(Math.random() * images.length)]; }
    await message.send({ image: { url: img }, caption: `${match}` });
});

// ===== wiki.js =====
Module({
  command: 'wiki',
  package: 'search',
  description: 'Search Wikipedia and get a summary',
})(async (message, match) => {
  if (!match) return message.send('_Please provide a search query_');
  const res = await fetch(`https://api.naxordeve.qzz.io/api/search/wiki?q=${match}`);
  if (!res.ok) return message.send('_err_');
  const data = await res.json();
  let text = `
*${data.title}*
${data.description}

${data.summary}

Read more: ${data.page}
  `;

  await message.send({image: { url: data.image },caption: text
  });
});
