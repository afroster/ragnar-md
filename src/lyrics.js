const axios = require('axios');

const http = axios.create({
    timeout: 30000,
    headers: { 'User-Agent': 'RagnarBot (https://github.com/afroster/ragnar-md)' }
});

const words = text => String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .match(/[\p{L}\p{N}]+/gu) || [];

// Every word of the title must be in what the person typed, or it is another song.
const matches = (song, query) => {
    const typed = new Set(words(query));
    const title = words(song.title);
    return title.length > 0 && title.every(word => typed.has(word));
};

// Official Genius API. Needs a free token from https://genius.com/api-clients
async function searchGenius(query, token) {
    const { data } = await http.get('https://api.genius.com/search', {
        params: { q: query },
        headers: { Authorization: `Bearer ${token}` }
    });

    return (data.response?.hits || [])
        .filter(hit => hit.type === 'song')
        .map(({ result }) => ({
            title: result.title,
            artist: result.primary_artist?.name || result.artist_names,
            cover: result.song_art_image_url,
            views: result.stats?.pageviews,
            url: result.url
        }));
}

async function searchDeezer(query) {
    const { data } = await http.get('https://api.deezer.com/search', { params: { q: query, limit: 10 } });

    return (data.data || []).map(song => ({
        title: song.title,
        artist: song.artist?.name,
        album: song.album?.title,
        cover: song.album?.cover_xl,
        duration: song.duration
    }));
}

async function searchLyrics(params) {
    const { data } = await http.get('https://lrclib.net/api/search', { params });
    return data.filter(item => item.plainLyrics);
}

async function lyricsOf(song) {
    const artist = words(song.artist).join(' ');
    const found = (await searchLyrics({ track_name: song.title, artist_name: song.artist }))
        .filter(item => words(item.artistName).join(' ').includes(artist));
    if (!found.length) return null;

    const distance = item => song.duration ? Math.abs(item.duration - song.duration) : 0;
    return found.sort((a, b) => distance(a) - distance(b))[0].plainLyrics;
}

async function findSongs(query, token) {
    if (token) {
        try {
            const songs = await searchGenius(query, token);
            if (songs.length) return songs;
        } catch (error) {
            console.error(`Genius search failed: ${error.message}`);
        }
    }

    return searchDeezer(query).catch(error => {
        console.error(`Song search failed: ${error.message}`);
        return [];
    });
}

async function findLyrics(query, token = process.env.GENIUS_ACCESS_TOKEN) {
    const songs = (await findSongs(query, token)).filter(song => matches(song, query));

    for (const song of songs.slice(0, 3)) {
        const lyrics = await lyricsOf(song);
        if (lyrics) return { ...song, lyrics };
    }

    const [first] = await searchLyrics({ q: query });
    if (!first) return null;

    return {
        title: first.trackName,
        artist: first.artistName,
        album: first.albumName,
        lyrics: first.plainLyrics
    };
}

module.exports = { findLyrics, matches };
