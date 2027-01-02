const { Module, lang } = require('../lib');
const axios = require('axios');
const he = require('he');
const cheerio = require('cheerio')
const text = lang.plugins.info;


Module({
  command: 'anime',
  package: 'info',
  description: text.anime_desc
})(async (message, match) => {
  if (!match) return message.send(text.anime_usage);
  let query = `
      query ($search: String) {
        Media (search: $search, type: ANIME) {
          title { romaji english native }
          episodes
          status
          genres
          averageScore
          description(asHtml: false)
          siteUrl
          coverImage { large }
        }
      }
    `;
    let variables = { search: match };
    let res = await axios.post('https://graphql.anilist.co', { query, variables });
    let ani = res.data.data.Media;
    if (!ani) return message.send(text.anime_not_found);
    let desc = he.decode(ani.description.replace(/<[^>]*>/g, ''));
    let caption = `*${ani.title.romaji || ani.title.english}*\n`
             + `${text.episodes(ani.episodes || '?')}\n`
             + `${text.status(ani.status)}\n`
             + `${text.score(ani.averageScore || '?')}\n`
             + `${text.genres(ani.genres.join(', '))}\n\n`
             + `${desc}\n\n`
             + `${ani.siteUrl}`;
    
    message.send({ image: { url: ani.coverImage.large }, caption });
});

Module({
  command: 'character',
  package: 'info',
  description: text.character_desc
})(async (message, match) => {
  if (!match) return message.send(text.character_usage);
    let query = `
      query ($search: String) {
        Character(search: $search) {
          name { full native }
          description(asHtml: false)
          image { large }
          siteUrl
          media(perPage: 3) {
            nodes {
              title { romaji }
            }
          }
        }
      }
    `;
    let variables = { search: match };
    let res = await axios.post('https://graphql.anilist.co', { query, variables });
    let ch = res.data.data.Character;
    if (!ch) return message.send(text.not_found);
    let desc = ch.description.replace(/<[^>]*>/g, '').slice(0, 500);
    let medias = ch.media.nodes.map(m => m.title.romaji).join(', ');
    let txt = `*${ch.name.full}* (${ch.name.native})\n`
            + `${text.appears(medias || text.not_available)}\n\n`
            + `${desc}\n\n`
            + `${text.more_info(ch.siteUrl)}`;
    await message.send(txt, { image: ch.image.large });

});      

Module({
  command: 'manga',
  package: 'info',
  description: text.manga_desc
})(async (message, match) => {
  if (!match) return message.send(text.manga_usage);
  let query = `
      query ($search: String) {
        Media (search: $search, type: MANGA) {
          title { romaji english native }
          chapters
          volumes
          status
          genres
          averageScore
          description(asHtml: false)
          siteUrl
        }
      }
    `;
    let variables = { search: match };
    let res = await axios.post('https://graphql.anilist.co', { query, variables });
    let manga = res.data.data.Media;
    if (!manga) return message.send(text.not_found);
    let desc = manga.description.replace(/<[^>]*>/g, '').slice(0, 500);
    let txt = `*${manga.title.romaji || manga.title.english}*\n`
            + `${text.chapters_volumes(manga.chapters || '?', manga.volumes || '?')}\n`
            + `${text.status(manga.status)}\n`
            + `${text.score(manga.averageScore || '?')}\n`
            + `${text.genres(manga.genres.join(', '))}\n\n`
            + `${desc}\n\n`
            + `${text.more_info(manga.siteUrl)}`;
 await message.send(txt);
  
});

Module({
  command: "lyrics",
  package: "info",
  description: text.lyrics_desc
})(async (message, match) => {
  if (!match) return await message.send(text.lyrics_prompt);
  const url = `https://lrclib.net/api/search?q=${match}`;
  const headers = {"User-Agent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",Referer: "https://lrclib.net"};
  const { data } = await axios.get(url, { headers });
  if (!data.length) return await message.send(text.no_lyrics);
  const r = data[0];
  const lyrics = `🎵 *${r.trackName}* by *${r.artistName}*\n\n${r.plainLyrics || text.no_lyrics_result}`;
  await message.send({image: { url: "https://files.catbox.moe/6jx2fn.jpg" },caption: lyrics.length > 4000 ? lyrics.slice(0, 4000) + text.truncated : lyrics
  });
});

Module({
  command: 'weather',
  package: 'info',
  description: text.weather_desc
})(async (message, match) => {
  let city = match || 'Johannesburg'
  let res = await axios.get(`https://wttr.in/${city}?0`)
  let $ = cheerio.load(res.data)
  let raw = $('pre').html()
  if (!raw) return message.send(text.error)
  raw = raw.replace(/<\/?span[^>]*>/g, '')
  let weather = he.decode(raw.trim())
  message.send('```' + weather + '```');
})
