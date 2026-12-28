const axios = require('axios');
const { page, links, USER_AGENT } = require('./social');

const pinId = address => address.match(/\/pin\/(?:[^/?#]*--)?(\d+)/)?.[1];

const largest = images => images?.orig || images?.originals ||
    Object.values(images || {}).sort((a, b) => (b.width || 0) - (a.width || 0))[0];

// Whole files come first. Many newer videos only have a stream (.m3u8), which
// the downloader joins into a file.
function videoFile(video) {
    const items = Object.values(video?.video_list || {}).filter(item => item?.url);
    const isStream = item => /\.m3u8(\?|$)/.test(item.url);
    const urls = items
        .sort((a, b) => isStream(a) - isStream(b) || (b.height || 0) - (a.height || 0))
        .map(item => item.url);
    return urls.length ? { type: 'video', urls: [...new Set(urls)] } : null;
}

function imageFile(images) {
    const image = largest(images);
    return image?.url ? { type: 'image', urls: [image.url] } : null;
}

function readPin(pin) {
    const pages = (pin.story_pin_data?.pages || [])
        .flatMap(item => item.blocks || [])
        .map(block => videoFile(block.video) || imageFile(block.image?.images));
    const slides = (pin.carousel_data?.carousel_slots || [])
        .map(slot => videoFile(slot.videos) || imageFile(slot.images));

    const video = videoFile(pin.videos);
    const album = [...pages, ...slides].filter(Boolean);
    const files = video ? [video] : album.length ? album : [imageFile(pin.images)].filter(Boolean);
    if (!files.length) throw new Error('That pin has no picture or video I can download');

    const title = [
        pin.title || pin.grid_title || pin.closeup_unified_description,
        pin.pinner?.username && `@${pin.pinner.username}`
    ].filter(Boolean).join('\n').trim();

    return { title, files };
}

async function pinterest(text) {
    const link = links.pinterest(text);
    if (!link) throw new Error('That is not a Pinterest pin link');

    const id = pinId(link) || pinId((await page(link)).address);
    if (!id) throw new Error('That is not a Pinterest pin link');

    const { data, status } = await axios.get('https://www.pinterest.com/resource/PinResource/get/', {
        timeout: 30000,
        validateStatus: code => code < 500,
        params: {
            source_url: `/pin/${id}/`,
            data: JSON.stringify({ options: { id, field_set_key: 'unauth_react_main_pin' }, context: {} })
        },
        headers: {
            'User-Agent': USER_AGENT,
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-Pinterest-PWS-Handler': 'www/pin/[id].js'
        }
    });

    if (status === 404) throw new Error('Pinterest did not show that pin. It may be private or deleted');
    if (status !== 200) throw new Error(`Pinterest refused the request (${status}). Try again later`);
    return readPin(data.resource_response.data);
}

module.exports = { pinterest, readPin, pinId };
