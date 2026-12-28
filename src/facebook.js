const cheerio = require('cheerio');
const { page, links } = require('./social');

function findVideos(value, found = new Map()) {
    if (!value || typeof value !== 'object') return found;

    if (value.browser_native_sd_url || value.browser_native_hd_url) {
        const urls = [value.browser_native_hd_url, value.browser_native_sd_url].filter(Boolean);
        if (!found.has(value.id)) found.set(value.id, urls);
    }

    for (const key in value) findVideos(value[key], found);
    return found;
}

// A reel page also carries the next reels in the feed, so the video is matched
// by id instead of taking the first one.
function readVideo(html, address) {
    const $ = cheerio.load(html);
    const videos = new Map();

    $('script[type="application/json"]').each((i, el) => {
        const text = $(el).text();
        if (!text.includes('browser_native_')) return;
        try { findVideos(JSON.parse(text), videos); } catch {}
    });

    const where = `${address} ${$('meta[property="og:url"]').attr('content') || ''}`;
    const id = [...videos.keys()].find(video => where.includes(video)) ||
        (videos.size === 1 ? [...videos.keys()][0] : null);
    if (!id) throw new Error('No public video there. It may be private, deleted or a photo post');

    const title = ($('meta[property="og:title"]').attr('content') || '')
        .split(' | ')
        .filter(part => !/^[\d.,]+[KMB]? (views|reactions)/i.test(part) && part !== 'Facebook')
        .join(' | ');

    return { title, files: [{ type: 'video', urls: videos.get(id) }] };
}

async function facebook(text) {
    const link = links.facebook(text);
    if (!link) throw new Error('That is not a Facebook link');

    const { html, address } = await page(link);
    return readVideo(html, address);
}

module.exports = { facebook, readVideo };
