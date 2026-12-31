const { randomUUID } = require('crypto');
const axios = require('axios');
const { DecodedSignature } = require('shazamio-core');
const { convertMedia } = require('../lib/converter');

const listen_sec = 60;
const par_sec = 12;
const shortest_p = 3;
const samp_rate = 16000;
async function askShazam(signature) {
    const id = () => randomUUID().toUpperCase();
    const { data } = await axios.post(
        `https://amp.shazam.com/discovery/v5/en-US/US/iphone/-/tag/${id()}/${id()}`,
        {
            timezone: 'Africa/',
            signature,
            timestamp: Date.now(),
            context: {},
            geolocation: {}
        },
        {
            timeout: 20000,
            params: {
                sync: 'true',
                webv3: 'true',
                sampling: 'true',
                connected: '',
                shazamapiversion: 'v3',
                sharehub: 'true',
                hubv5minorversion: 'v5.1',
                hidelb: 'true',
                video: 'v3'
            },
            headers: {
                'X-Shazam-Platform': 'IPHONE',
                'X-Shazam-AppVersion': '14.1.0',
                'Accept-Language': 'en-US',
                'User-Agent': 'Shazam/14.1.0 (iPhone; iOS 17.0)'
            }
        }
    );

    return data.matches?.length ? data.track : null;
}

function fingerprint(samples) {
    const part = DecodedSignature.new(samples, samp_rate, 1);
    const signature = { uri: part.uri, samplems: part.samplems };
    part.free();
    return signature;
}

async function readSamples(buffer, mimetype) {
    try {
        const pcm = await convertMedia(buffer, mimetype, 'pcm', {
            args: ['-vn', '-t', String(listen_sec), '-ac', '1', '-ar', String(samp_rate), '-f', 'f32le']
        });
        return new Float32Array(new Uint8Array(pcm).buffer);
    } catch (error) {
        if (/does not contain any stream/i.test(error.message)) return null;
        throw error;
    }
}

function splitParts(samples) {
    const size = par_sec * samp_rate;
    const parts = [];
    for (let start = 0; start < samples.length; start += size) {
        const part = samples.slice(start, start + size);
        const isSilent = part.every(sample => Math.abs(sample) < 0.001);
        if (part.length >= shortest_p * samp_rate && !isSilent) parts.push(part);
    }
    return parts;
}

function describe(track) {
    const details = track.sections?.find(section => section.type === 'SONG')?.metadata || [];
    const detail = name => details.find(item => item.title === name)?.text;
    return {
        title: track.title,
        artist: track.subtitle,
        album: detail('Album'),
        released: detail('Released'),
        genre: track.genres?.primary,
        cover: track.images?.coverarthq || track.images?.coverart,
        url: track.url
    };
}

async function recognize(buffer, mimetype, ask = askShazam) {
    const samples = await readSamples(buffer, mimetype);
    if (!samples) return null;
    for (const part of splitParts(samples)) {
        const track = await ask(fingerprint(part));
        if (track) return describe(track);
    }

    return null;
}

module.exports = { recognize };
