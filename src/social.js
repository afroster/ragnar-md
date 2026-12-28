const axios = require('axios');
const config = require('../../config');
const { fetchStream } = require('./stream');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';

// Finds the first link to a post on one site. Only real links on that site are
// opened, whatever else the message contains.
const linkOn = (host, post) => text => {
    for (const word of String(text || '').match(/https?:\/\/\S+/gi) || []) {
        try {
            const { hostname, pathname, href } = new URL(word);
            if (host.test(hostname) && post.test(hostname + pathname)) return href;
        } catch {}
    }
    return null;
};

const links = {
    facebook: linkOn(
        /^(?:[\w-]+\.)*(?:facebook\.com|fb\.com|fb\.watch)$/,
        /fb\.watch\/\w|\/(?:reel|videos?|watch|share|posts|permalink\.php|story\.php|video\.php)(?:\/|$)/
    ),
    instagram: linkOn(
        /^(?:[\w-]+\.)*(?:instagram\.com|instagr\.am)$/,
        /\/(?:p|reels?|tv|share)\/[\w-]/
    ),
    pinterest: linkOn(
        /^(?:pin\.it|(?:[\w-]+\.)?pinterest\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2}))$/,
        /pin\.it\/\w|\/pin\/[^/]/
    ),
    twitter: linkOn(
        /^(?:[\w-]+\.)?(?:twitter|x)\.com$/,
        /\/status(?:es)?\/\d/
    )
};

async function page(url) {
    const response = await axios.get(url, {
        timeout: 30000,
        responseType: 'text',
        headers: {
            'User-Agent': USER_AGENT,
            Accept: 'text/html,application/xhtml+xml',
            'Accept-Language': 'en-US,en;q=0.9',
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Site': 'none',
            'Sec-Fetch-Dest': 'document'
        }
    });

    const address = response.request?.res?.responseUrl || url;
    if (/\/(?:accounts\/)?login/.test(new URL(address).pathname)) {
        throw new Error('That post can only be opened after logging in, so I cannot get it');
    }

    return { html: response.data, address };
}

async function fetchWhole(url) {
    const { data } = await axios.get(url, {
        timeout: 120000,
        responseType: 'arraybuffer',
        maxContentLength: config.maxFileSize,
        headers: { 'User-Agent': USER_AGENT }
    });
    return Buffer.from(data);
}

// Tries each quality in turn, skipping the ones above the size limit and, when
// there is a choice, videos that are not H.264, which many phones cannot play.
async function fetchFile(file) {
    let failure;
    let unplayable;
    for (const url of file.urls) {
        try {
            const buffer = /\.m3u8(\?|$)/.test(url)
                ? await fetchStream(url, { headers: { 'User-Agent': USER_AGENT }, limit: config.maxFileSize })
                : await fetchWhole(url);
            if (file.type !== 'video' || buffer.includes('avc1')) return buffer;
            unplayable = unplayable || buffer;
        } catch (error) {
            failure = /maxContentLength/.test(error.message)
                ? new Error(`The file is bigger than ${Math.round(config.maxFileSize / 1024 / 1024)} MB`)
                : error;
        }
    }
    if (unplayable) return unplayable;
    throw failure;
}

module.exports = { USER_AGENT, page, links, fetchFile };
