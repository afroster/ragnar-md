const { existsSync } = require("node:fs");
const path = require("node:path");
const YouTube = require("youtube-sr").default;
const ytdl = require("youtube-dl-exec");
const { YtDlp } = require("ytdlp-nodejs");


async function youtube(action, input, options = {}) {
  const text = typeof input === "string" ? input.trim() : "";
  if (!text) throw new Error("Give some search q nor url");
  const { type = "video", safeSearch = false } = options;
  const limit = options.limit ?? (action === "playlist" ? 100 : 10);
  switch (action) {
    case "search":
      if (type === "video") {
        const videos = await YouTube.search(text, { limit, type, safeSearch });
        return videos.slice(0, limit).map(formatVideo);
      }
      if (type === "channel") return searchChannels(text, limit);
      if (type === "playlist") return searchPlaylists(text, limit);
      throw new Error(`Unknown search type "${type}".`);
    case "video":
      return getVideo(text);
    case "playlist":
      return getPlaylist(text, limit);
    case "suggestions":
      return (await YouTube.getSuggestions(text)).slice(0, limit);
    case "download":
      return saveMedia(video_url(getVideoId(text)), options);
    default:
      throw new Error(`Unknown action "${action}".`);
  }
}


const video_url = (id) => `https://www.youtube.com/watch?v=${id}`;
const playlist_url = (id) => `https://www.youtube.com/playlist?list=${id}`;
function formatVideo(v) {
  return {
    id: v.id,
    title: v.title,
    url: video_url(v.id),
    channel: v.channel?.name ?? null,
    duration: v.duration ? v.durationFormatted : null, 
    views: v.views || null,
    uploadedAt: v.uploadedAt ?? null,
    thumbnail: v.thumbnail?.url ?? null,
  };
}

function getVideoId(text) {
  const id = /^[\w-]{11}$/.test(text)
    ? text
    : text.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/)?.[1];
  if (!id) throw new Error("That is not a valid YouTube video url or ID");
  return id;
}

async function getVideo(text) {
  const id = getVideoId(text);
  const video = await YouTube.getVideo(video_url(id)).catch(() => null);
  if (video?.title) return formatVideo(video);
  const res = await fetch(
    `https://www.youtube.com/oembed?format=json&url=${video_url(id)}`,
  );
  if (!res.ok) throw new Error("Video not found, or it is private");
  const info = await res.json();
  return {
    id,
    title: info.title,
    url: video_url(id),
    channel: info.author_name,
    duration: null,
    views: null,
    uploadedAt: null,
    thumbnail: info.thumbnail_url,
  };
}

const downloaders = [
  {
    name: "youtube-dl-exec",
    run: async (url, flags) => (await ytdl.exec(url, flags)).stdout,
  },
  {
    name: "ytdlp-nodejs",
    run: async (url, flags) =>
      (await new YtDlp().execAsync(url, { rawArgs: toArgs(flags) })).stdout,
  },
];

async function saveMedia(url, options = {}) {
  const { audioOnly = false, folder = ".", quality, connections = 8 } = options;
  if (quality !== undefined && !(Number.isInteger(quality) && quality > 0)) {
    throw new Error("quality must be a number such as 720");
  }
  if (!Number.isInteger(connections) || connections < 1 || connections > 16) {
    throw new Error("connections must be a whole number from 1 to 16");
  }
  const size = quality ? `[height<=${quality}]` : "";
  const flags = {
    output: path.join(path.resolve(folder), "%(title).120B [%(id)s].%(ext)s"),
    noPlaylist: true,
    jsRuntimes: "node",
    concurrentFragments: connections, 
    httpChunkSize: "10M", 
    print: "after_move:SAVED_FILE:%(filepath)s",
    ...(audioOnly
      ? { format: "bestaudio/best", extractAudio: true, audioFormat: "mp3" }
      : { format: `bestvideo[ext=mp4]${size}+bestaudio[ext=m4a]/best[ext=mp4]${size}/best${size}` }),
  };

  const problems = [];
  for (const { name, run } of downloaders) {
    try {
      const file = (await run(url, flags)).match(/SAVED_FILE:(.+)/)?.[1].trim();
      if (!file || !existsSync(file)) throw new Error("_No file was saved_");
      return { file, downloader: name };
    } catch (error) {
      problems.push(`${name}: ${explain(error)}`);
    }
  }
  throw new Error(`Download failed\n${problems.join("\n")}`);
}

// { noPlaylist: true, format: "best" } becomes ["--no-playlist", "--format", "best"]
function toArgs(flags) {
  return Object.entries(flags).flatMap(([key, value]) => {
    const flag = `--${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
    return value === true ? [flag] : [flag, String(value)];
  });
}

function explain(error) {
  const reason = String(error.stderr || error.message).trim();
  if (/not a bot/i.test(reason)) return "YouTube is blocking this computer or server";
  if (/ffmpeg|ffprobe/i.test(reason)) return "ffmpeg is missing. Install it and try again";
  return reason.split("\n").at(-1);
}

async function readPage(url) {
  const res = await fetch(url, { headers: { "accept-language": "en-US,en" } });
  if (!res.ok) throw new Error(`YouTube answered with error ${res.status}`);
  const json = (await res.text()).match(/var ytInitialData = (\{.*?\});<\/script>/s)?.[1];
  if (!json) throw new Error("YouTube's page could not be read. Try again later");
  return JSON.parse(json);
}

function findAll(node, key, found = []) {
  if (node && typeof node === "object") {
    for (const [name, value] of Object.entries(node)) {
      if (name === key) found.push(value);
      else findAll(value, key, found);
    }
  }
  return found;
}

const search_url = (text, filter) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(text)}&sp=${filter}&hl=en`;
const badge = (card) => findAll(card.contentImage, "thumbnailBadgeViewModel")[0]?.text ?? null;
const image = (card) => findAll(card.contentImage, "sources")[0]?.at(-1)?.url ?? null;
const details = (card) =>
  findAll(card.metadata, "metadataParts").map((row) => row.map((part) => part.text?.content ?? null));

async function searchChannels(text, limit) {
  const page = await readPage(search_url(text, "EgIQAg%3D%3D"));
  return findAll(page, "channelRenderer").slice(0, limit).map((c) => {
    const labels = [c.subscriberCountText?.simpleText, c.videoCountText?.simpleText];
    return {
      id: c.channelId,
      name: c.title?.simpleText ?? null,
      url: `https://www.youtube.com/channel/${c.channelId}`,
      subscribers: labels.find((label) => label?.includes("subscriber")) ?? null,
    };
  });
}

async function searchPlaylists(text, limit) {
  const page = await readPage(search_url(text, "EgIQAw%3D%3D"));
  return findAll(page, "lockupViewModel")
    .filter((card) => card.contentType === "LOCKUP_CONTENT_TYPE_PLAYLIST")
    .slice(0, limit)
    .map((card) => ({
      id: card.contentId,
      title: card.metadata?.lockupMetadataViewModel?.title?.content ?? null,
      url: playlist_url(card.contentId),
      channel: details(card)[0]?.[0] ?? null,
      videoCount: badge(card), 
      thumbnail: image(card),
    }));
}

async function getPlaylist(text, limit) {
  const id = text.match(/[?&]list=([\w-]+)/)?.[1] ?? (/^[\w-]{13,}$/.test(text) ? text : null);
  if (!id) throw new Error("That is not a valid YouTube playlist link or ID");
  const page = await readPage(`${playlist_url(id)}&hl=en`);
  const title = page.metadata?.playlistMetadataRenderer?.title;
  if (!title) throw new Error("Playlist not found, or it is private");
  const videos = findAll(page.contents, "lockupViewModel")
    .filter((card) => card.contentType === "LOCKUP_CONTENT_TYPE_VIDEO")
    .slice(0, limit)
    .map((card) => {
      const rows = details(card);
      return {
        id: card.contentId,
        title: card.metadata?.lockupMetadataViewModel?.title?.content ?? null,
        url: video_url(card.contentId),
        channel: rows[0]?.[0] ?? null,
        duration: badge(card),
        views: rows[1]?.[0] ?? null, 
        uploadedAt: rows[1]?.[1] ?? null,
        thumbnail: image(card),
      };
    });

  return { id, title, url: playlist_url(id), videos };
}

module.exports = { youtube };
