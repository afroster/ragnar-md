const crypto = require('crypto');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const WebP = require('node-webpmux');

const run = promisify(execFile);
const ffmpeg = require('@ffmpeg-installer/ffmpeg').path;

const MAX_STICKER_BYTES = 950 * 1024;
const VIDEO_SECONDS = 5;
const SOUND_SECONDS = 10;

// Smaller settings are used only when the sticker comes out too big.
const QUALITIES = [
    { fps: 15, quality: 60 },
    { fps: 10, quality: 40 },
    { fps: 8, quality: 20 }
];

async function withFile(buffer, use) {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'ragnar-sticker-'));
    try {
        const input = path.join(folder, 'input');
        await fs.writeFile(input, buffer);
        return await use(input, name => path.join(folder, name));
    } finally {
        await fs.rm(folder, { recursive: true, force: true });
    }
}

function toWebp(media, seconds) {
    return withFile(media, async (input, file) => {
        for (const { fps, quality } of QUALITIES) {
            const output = file(`${quality}.webp`);
            await run(ffmpeg, [
                '-y', '-t', String(seconds), '-i', input, '-an',
                '-vf', `fps=${fps},scale=512:512:force_original_aspect_ratio=increase,crop=512:512`,
                '-c:v', 'libwebp', '-quality', String(quality), '-loop', '0', output
            ]);
            const webp = await fs.readFile(output);
            if (webp.length <= MAX_STICKER_BYTES) return webp;
        }
        throw new Error('That is too big for a sticker. Try a shorter or simpler video');
    });
}

function toSound(media, seconds) {
    return withFile(media, async (input, file) => {
        const output = file('sound.ogg');
        try {
            await run(ffmpeg, [
                '-y', '-i', input, '-vn', '-map', '0:a:0', '-t', String(seconds),
                '-c:a', 'libopus', '-b:a', '48k', '-ar', '48000', '-ac', '1', output
            ]);
        } catch {
            throw new Error('I could not find any sound in that');
        }
        return fs.readFile(output);
    });
}

// Sticker details as WhatsApp stores them, including which sound belongs to it.
function createExif(sound, { packname, author }) {
    const json = Buffer.from(JSON.stringify({
        'sticker-pack-id': `ragnar.${crypto.randomBytes(6).toString('hex')}`,
        'sticker-pack-name': packname,
        'sticker-pack-publisher': author,
        emojis: ['🔊'],
        'sound-sha256': crypto.createHash('sha256').update(sound).digest('base64')
    }));
    const header = Buffer.from([
        0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41,
        0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00
    ]);
    const exif = Buffer.concat([header, json]);
    exif.writeUInt32LE(json.length, 14);
    return exif;
}

// Returns what Baileys needs to send a sticker with sound: { sticker, sound }.
async function build({ type, picture, audio, packname, author }) {
    const isVideo = type === 'videoMessage';
    const sound = await toSound(audio || picture, isVideo ? VIDEO_SECONDS : SOUND_SECONDS);

    const webp = type === 'stickerMessage' ? picture : await toWebp(picture, isVideo ? VIDEO_SECONDS : 1);

    const image = new WebP.Image();
    await image.load(webp);

    // Sound plays on animated stickers, so a still one becomes a one-frame animation.
    if (!image.hasAnim) {
        const frame = await WebP.Image.generateFrame({ buffer: webp, delay: 1000 });
        image.convertToAnim();
        image.frames.push(frame);
    }
    image.exif = createExif(sound, { packname, author });

    return { sticker: await image.save(null), sound };
}

module.exports = { build };
