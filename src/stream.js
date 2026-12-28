const axios = require('axios');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const run = promisify(execFile);
const ffmpeg = require('@ffmpeg-installer/ffmpeg').path;

const attribute = (line, name) => line.match(new RegExp(`${name}="?([^",]+)`))?.[1];

// Chooses the best H.264 version in a stream's list, with its separate sound if it has one.
function chooseVersion(playlist, address) {
    const lines = playlist.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const versions = lines.flatMap((line, index) => line.startsWith('#EXT-X-STREAM-INF') ? [{
        url: new URL(lines[index + 1], address).href,
        bandwidth: Number(line.match(/[:,]BANDWIDTH=(\d+)/)?.[1] || 0),
        playable: /avc1/.test(line),
        audio: attribute(line, 'AUDIO')
    }] : []);
    if (!versions.length) return { video: address, audio: null };

    const best = versions.sort((a, b) => b.playable - a.playable || b.bandwidth - a.bandwidth)[0];
    const sound = best.audio && lines.find(line =>
        line.startsWith('#EXT-X-MEDIA') && attribute(line, 'GROUP-ID') === best.audio && attribute(line, 'URI'));
    return { video: best.url, audio: sound ? new URL(attribute(sound, 'URI'), address).href : null };
}

// The files that make up one track, in order. Pieces cut from one big file are listed once.
function listParts(playlist, address) {
    const parts = playlist.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
        .map(line => line.startsWith('#EXT-X-MAP') ? attribute(line, 'URI') : line)
        .filter(line => line && !line.startsWith('#'))
        .map(line => new URL(line, address).href);
    return [...new Set(parts)];
}

// Downloads a video that a site only offers as a stream and joins it into one MP4.
async function fetchStream(address, { headers, limit }) {
    let left = limit;
    const get = async (url, responseType) => {
        const { data } = await axios.get(url, { headers, responseType, timeout: 60000, maxContentLength: left });
        return data;
    };

    const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'ragnar-stream-'));
    try {
        const track = async (url, name) => {
            const chunks = [];
            for (const part of listParts(await get(url, 'text'), url)) {
                const chunk = Buffer.from(await get(part, 'arraybuffer'));
                left = Math.max(1, left - chunk.length);
                chunks.push(chunk);
            }
            const file = path.join(folder, name);
            await fs.writeFile(file, Buffer.concat(chunks));
            return file;
        };

        const { video, audio } = chooseVersion(await get(address, 'text'), address);
        const inputs = [await track(video, 'video')];
        if (audio) inputs.push(await track(audio, 'audio'));

        const output = path.join(folder, 'output.mp4');
        await run(ffmpeg, [
            '-y', ...inputs.flatMap(file => ['-i', file]),
            ...inputs.flatMap((file, index) => ['-map', inputs.length > 1 ? `${index}:${index ? 'a' : 'v'}:0` : '0']),
            '-c', 'copy', '-movflags', '+faststart', output
        ]);
        return await fs.readFile(output);
    } finally {
        await fs.rm(folder, { recursive: true, force: true });
    }
}

module.exports = { fetchStream, chooseVersion, listParts };
