const fs = require('fs');
const os = require('os');
const path = require('path');
const ffmpeg = require('fluent-ffmpeg');

try {
  ffmpeg.setFfmpegPath(require('@ffmpeg-installer/ffmpeg').path);
} catch {}

const MIME_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'video/x-matroska': 'mkv'
};

function getExtension(mimetype = '', fallback = 'bin') {
  return MIME_EXTENSIONS[mimetype.split(';')[0].trim()] || fallback;
}

async function convertMedia(buffer, mimetype, outputExtension, options = {}) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw new Error('A valid media buffer is required');
  }

  const id = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const inputPath = path.join(os.tmpdir(), `ragnar-${id}-input.${getExtension(mimetype)}`);
  const outputPath = path.join(os.tmpdir(), `ragnar-${id}-output.${outputExtension}`);
  fs.writeFileSync(inputPath, buffer);
  try {
    await new Promise((resolve, reject) => {
      let command = ffmpeg(inputPath).outputOptions(['-y']);

      if (options.args) command = command.outputOptions(options.args);

      command
        .on('error', reject)
        .on('end', resolve)
        .save(outputPath);
    });

    return fs.readFileSync(outputPath);
  } finally {
    for (const file of [inputPath, outputPath]) {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
  }
}

function toMp3(buffer, mimetype) {
  return convertMedia(buffer, mimetype, 'mp3', {
    args: ['-vn', '-ac', '2', '-b:a', '128k', '-ar', '44100', '-f', 'mp3']
  });
}

function toMp4(buffer, mimetype) {
  return convertMedia(buffer, mimetype, 'mp4', {
    args: ['-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-f', 'mp4']
  });
}

function toMov(buffer, mimetype) {
  return convertMedia(buffer, mimetype, 'mov', {
    args: ['-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', '-f', 'mov']
  });
}

function toWav(buffer, mimetype) {
  return convertMedia(buffer, mimetype, 'wav', {
    args: ['-vn', '-ac', '2', '-ar', '44100', '-f', 'wav']
  });
}

function toOgg(buffer, mimetype) {
  return convertMedia(buffer, mimetype, 'ogg', {
    args: ['-vn', '-ac', '2', '-ar', '44100', '-c:a', 'libvorbis', '-f', 'ogg']
  });
}

function toGif(buffer, mimetype) {
  return convertMedia(buffer, mimetype, 'gif', {
    args: ['-vf', 'fps=10,scale=320:-1:flags=lanczos', '-loop', '0', '-f', 'gif']
  });
}

function toPng(buffer, mimetype) {
  return convertMedia(buffer, mimetype, 'png', {
    args: ['-frames:v', '1', '-f', 'image2']
  });
}

function toJpg(buffer, mimetype) {
  return convertMedia(buffer, mimetype, 'jpg', {
    args: ['-frames:v', '1', '-q:v', '2', '-f', 'image2']
  });
}

function toWebp(buffer, mimetype) {
  return convertMedia(buffer, mimetype, 'webp', {
    args: ['-frames:v', '1', '-quality', '80', '-f', 'webp']
  });
}

function toVideo(buffer, mimetype) {
  return convertMedia(buffer, mimetype, 'mp4', {
    args: ['-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-f', 'mp4']
  });
}

async function downloadQuotedMedia(message) {
  const media = message.quoted || message;
  if (!media.download) throw new Error('Reply to a media message');

  const mimetype = media.msg?.mimetype || media.mimetype || '';
  return {
    buffer: await media.download(),
    mimetype
  };
}

module.exports = {
  convertMedia,
  downloadQuotedMedia,
  toMp3,
  toMp4,
  toMov,
  toWav,
  toOgg,
  toGif,
  toPng,
  toJpg,
  toWebp,
  toVideo
};
