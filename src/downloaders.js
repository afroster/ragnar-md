// Setup: npm install youtube-dl-exec megajs
// Keep mediafire.js and gdrive.js in the same folder.
// Also needed: Node.js 22 or newer, ffmpeg, and Python 3.11+ (not on Windows).
// Only download things you own or have permission to download.
//
// Command line: node downloaders.js COMMAND "LINK OR SEARCH WORDS"
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const run = promisify(require("node:child_process").execFile);

const BROWSER =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36";

// Every function takes (input, options) and returns:
//   { title, link, files: [{ file, name, size, sizeText, mimetype, link }], ...extra details }
// Options for all of them:
//   download   false returns only the details and links (default true)
//   folder     where to save files (default "downloads")
//   maxSizeMB  refuse files bigger than this (default no limit)

// ---------- Apps and games (F-Droid: free, open-source Android apps) ----------

/** apk("vlc"), apk("org.videolan.vlc") or an F-Droid link. */
async function apk(input, options) {
  return getApp(await findApps(input), options);
}

/** game("chess"): same as apk, but only finds games. */
async function game(input, options) {
  const games = await listGames();
  const found = (await findApps(input)).filter((app) => games.has(app.id));
  return getApp(found, options);
}

async function findApps(input) {
  const text = needText(input, "an app name");
  const id =
    text.match(/f-droid\.org\/(?:[\w-]+\/)?packages\/([\w.]+)/)?.[1] ??
    text.match(/^[a-z]\w*(?:\.\w+)+$/i)?.[0];
  if (id) return [{ id }];
  const { apps } = await getJson(`https://search.f-droid.org/api/search_apps?q=${encodeURIComponent(text)}`);
  return apps.map((app) => ({ id: app.url.split("/packages/")[1].replace(/\/$/, ""), name: app.name, about: app.summary }));
}

async function getApp(found, options) {
  if (!found.length) throw new Error("Nothing found on F-Droid. It only has free, open-source apps.");
  const [app, ...others] = found;
  const info = await getJson(`https://f-droid.org/api/v1/packages/${app.id}`).catch((error) => {
    throw error.status === 404 ? new Error("That app is not on F-Droid.") : error;
  });
  const version =
    info.packages.find((item) => item.versionCode === info.suggestedVersionCode) ?? info.packages[0];
  if (!version) throw new Error("That app has no download.");
  const title = app.name ?? app.id;
  const link = `https://f-droid.org/repo/${app.id}_${version.versionCode}.apk`;
  const files = [{ link, name: `${title} ${version.versionName}.apk`, mimetype: "application/vnd.android.package-archive" }];
  return finish({ title, link, id: app.id, version: version.versionName, about: app.about ?? null, others: others.slice(0, 9) }, files, options);
}

let gamesCache = { time: 0, list: null };
async function listGames() {
  if (gamesCache.list && Date.now() - gamesCache.time < 24 * 60 * 60 * 1000) return gamesCache.list;
  const home = await getText("https://f-droid.org/en/packages/");
  const categories = new Set(home.match(/\/en\/categories\/[a-z-]+-game\//g));
  const list = new Set();
  await Promise.all([...categories].map(async (category) => {
    for (let page = 1; page <= 50; page++) {
      const html = await getText(`https://f-droid.org${category}${page > 1 ? `${page}/` : ""}`);
      for (const [, id] of html.matchAll(/class="package-header" href="\/en\/packages\/([\w.]+)\/"/g)) list.add(id);
      if (!html.includes(`${category}${page + 1}/`)) break;
    }
  }));
  if (!list.size) throw new Error("The list of games could not be read. Try again later.");
  gamesCache = { time: Date.now(), list };
  return list;
}

// ---------- Books (Project Gutenberg: free, out-of-copyright books) ----------

/** book("sherlock holmes") or a Gutenberg link. options.format: "epub" (default) or "txt". */
async function book(input, options = {}) {
  const text = needText(input, "a book name");
  const format = options.format ?? "epub";
  const type = { epub: "application/epub+zip", txt: "text/plain" }[format];
  if (!type) throw new Error('format must be "epub" or "txt".');

  const id = text.match(/gutenberg\.org\/(?:ebooks|files|cache\/epub)\/(\d+)/)?.[1];
  const query = id ? `ids=${id}` : `search=${encodeURIComponent(text)}`;
  const { results } = await getJson(`https://gutendex.com/books/?${query}`);
  const usable = results.filter((item) => Object.keys(item.formats).some((key) => key.startsWith(type)));
  if (!usable.length) throw new Error("Book not found. Only free, out-of-copyright books are available.");

  const [found, ...others] = usable;
  const link = Object.entries(found.formats).find(([key]) => key.startsWith(type))[1];
  const details = {
    title: found.title,
    link,
    author: found.authors.map((author) => author.name).join("; ") || null,
    language: found.languages.join(", "),
    cover: found.formats["image/jpeg"] ?? null,
    others: others.slice(0, 9).map((item) => ({ title: item.title, link: `https://www.gutenberg.org/ebooks/${item.id}` })),
  };
  return finish(details, [{ link, name: `${found.title}.${format}`, mimetype: type }], options);
}

// ---------- Code (GitHub) ----------

/**
 * github("owner/project"), a GitHub link, or search words: the project as a ZIP.
 * options.release: true gets the files of the newest release; text gets only matching files, such as ".apk".
 */
async function github(input, options = {}) {
  const text = needText(input, "a project name or GitHub link");
  const place = text.match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i);
  let repo;
  let others = [];
  if (place) {
    repo = await getJson(`https://api.github.com/repos/${place[1]}/${place[2]}`).catch((error) => {
      throw error.status === 404 ? new Error("Project not found, or it is private.") : error;
    });
  } else {
    const { items } = await getJson(`https://api.github.com/search/repositories?per_page=10&q=${encodeURIComponent(text)}`);
    if (!items.length) throw new Error("No project found.");
    [repo, ...others] = items;
  }
  const details = {
    title: repo.full_name,
    link: repo.html_url,
    about: repo.description,
    stars: repo.stargazers_count,
    license: repo.license?.name ?? null,
    others: others.map((item) => item.full_name),
  };

  if (options.release) {
    const release = await getJson(`https://api.github.com/repos/${repo.full_name}/releases/latest`).catch((error) => {
      throw error.status === 404 ? new Error("This project has no releases.") : error;
    });
    const word = typeof options.release === "string" ? options.release.toLowerCase() : "";
    const files = release.assets
      .filter((asset) => asset.name.toLowerCase().includes(word))
      .map((asset) => ({ link: asset.browser_download_url, name: asset.name, size: asset.size, mimetype: asset.content_type }));
    if (!files.length) throw new Error("The newest release has no matching files.");
    return finish({ ...details, version: release.tag_name }, files, options);
  }

  const branch = text.match(/\/tree\/([^?#]+?)\/?(?:[?#]|$)/)?.[1] ?? repo.default_branch;
  const link = `https://codeload.github.com/${repo.full_name}/zip/refs/heads/${branch}`;
  return finish(details, [{ link, name: `${repo.name}-${branch}.zip`, mimetype: "application/zip" }], options);
}

// ---------- Cloud files ----------

/** file(link): MediaFire, Google Drive, Dropbox, Pixeldrain or MEGA. */
async function file(input, options = {}) {
  const url = readLink(input);
  if (isHost(url, "mediafire.com")) return fromOwnFile(require("./mediafire").mediafire, input, options);
  if (isHost(url, "drive.google.com", "docs.google.com", "drive.usercontent.google.com")) {
    return fromOwnFile(require("./gdrive").gdrive, input, options);
  }
  if (isHost(url, "dropbox.com")) {
    url.searchParams.set("dl", "1");
    const name = decodeURIComponent(url.pathname.split("/").filter(Boolean).at(-1));
    return finish({ title: name, link: url.href }, [{ link: url.href, name, notPage: true }], options);
  }
  if (isHost(url, "pixeldrain.com")) {
    const id = url.pathname.match(/^\/(?:u|api\/file)\/(\w+)/)?.[1];
    if (!id) throw new Error("Send a Pixeldrain link to one file, like pixeldrain.com/u/...");
    const info = await getJson(`https://pixeldrain.com/api/file/${id}/info`).catch((error) => {
      throw error.status === 404 ? new Error("File not found. It may be deleted.") : error;
    });
    if (info.availability) throw new Error("Pixeldrain is not allowing downloads of this file right now.");
    const link = `https://pixeldrain.com/api/file/${id}?download`;
    return finish({ title: info.name, link }, [{ link, name: info.name, size: info.size, mimetype: info.mime_type }], options);
  }
  if (isHost(url, "mega.nz")) return mega(url, options);
  throw new Error("Use a MediaFire, Google Drive, Dropbox, Pixeldrain or MEGA link.");
}

async function fromOwnFile(get, input, options) {
  const { name, size, sizeText, mimetype, link, file: saved } = await get(input, options);
  return { title: name, link, files: [{ file: saved, name, size, sizeText, mimetype, link }] };
}

async function mega(url, options) {
  if (/^\/folder\/|^\/?#F!/.test(url.pathname + url.hash)) throw new Error("That is a folder. Send a link to one file.");
  const { File } = require("megajs");
  let item;
  try {
    item = File.fromURL(url.href);
    await item.loadAttributes();
  } catch {
    throw new Error("MEGA file not found, or the link is not complete.");
  }
  const details = { title: item.name, link: url.href };
  const info = { name: item.name, size: item.size, link: url.href };
  return finish(details, [{ ...info, open: () => item.download() }], options);
}

// ---------- GIFs and stickers ----------

/** gif("cat"): a free GIF from Wikimedia Commons. */
async function gif(input, options) {
  const text = needText(input, "search words");
  const query = new URLSearchParams({
    action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: "10",
    gsrsearch: `${text} filemime:image/gif`, prop: "imageinfo", iiprop: "url|size|mime|extmetadata",
  });
  const search = () => getJson(`https://commons.wikimedia.org/w/api.php?${query}`);
  let data = await search();
  if (data.error) {
    await new Promise((resolve) => setTimeout(resolve, 2000)); // the search is sometimes busy
    data = await search();
  }
  if (data.error) throw new Error("The GIF search is busy. Try again in a minute.");
  const found = Object.values(data.query?.pages ?? {})
    .sort((a, b) => a.index - b.index)
    .map((page) => ({ title: page.title.slice(5), ...page.imageinfo[0] }))
    .filter((item) => item.duration > 0); // leaves out GIFs that do not move
  if (!found.length) throw new Error("No GIF found. Try other words.");
  const [first, ...others] = found;
  const credit = (key) => first.extmetadata?.[key]?.value?.replace(/<[^>]*>/g, "").trim() || null;
  const details = {
    title: first.title,
    link: first.descriptionurl,
    author: credit("Artist"),
    license: credit("LicenseShortName"),
    others: others.map((item) => ({ title: item.title, link: item.url })),
  };
  return finish(details, [{ link: first.url, name: first.title, size: first.size, mimetype: "image/gif" }], options);
}

/**
 * sticker(media): makes a WhatsApp-size WebP sticker from a picture, GIF or video.
 * media is the Buffer your bot received, or the path of a file your bot saved.
 * Never pass text typed by a user as the path.
 */
async function sticker(media, options = {}) {
  const folder = path.resolve(options.folder ?? "downloads");
  await fs.promises.mkdir(folder, { recursive: true });
  const source = Buffer.isBuffer(media) ? path.join(folder, `${crypto.randomUUID()}.part`) : path.resolve(String(media));
  if (Buffer.isBuffer(media)) await fs.promises.writeFile(source, media);
  const target = path.join(folder, `sticker-${crypto.randomUUID().slice(0, 8)}.webp`);

  try {
    const { stdout } = await run("ffprobe", [
      "-v", "error", "-select_streams", "v:0", "-count_packets",
      "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", source,
    ]);
    const moving = Number.parseInt(stdout, 10) > 1;
    const limit = (moving ? 500 : 100) * 1024; // WhatsApp's sticker limits
    for (const [quality, fps] of [[75, 15], [50, 12], [30, 10], [15, 8], [5, 6]]) {
      await run("ffmpeg", [
        "-y", "-v", "error", ...(moving ? ["-t", "6"] : []), "-i", source, "-an",
        "-vf", `${moving ? `fps=${fps},` : ""}scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:-1:-1:color=0x00000000`,
        ...(moving ? [] : ["-frames:v", "1"]),
        "-c:v", moving ? "libwebp_anim" : "libwebp", "-quality", String(quality), "-loop", "0", target,
      ]);
      const { size } = await fs.promises.stat(target);
      if (size <= limit) {
        const item = { file: target, name: path.basename(target), size, sizeText: readableSize(size), mimetype: "image/webp", link: null };
        return { title: "Sticker", link: null, animated: moving, files: [item] };
      }
    }
    throw new Error("too big");
  } catch (error) {
    await fs.promises.rm(target, { force: true });
    if (error.code === "ENOENT") throw new Error("Stickers need ffmpeg. Install it and try again.");
    if (error.message === "too big") throw new Error("That is too detailed for a sticker. Try a shorter one.");
    throw new Error("That file is not a picture, GIF or video.");
  } finally {
    if (Buffer.isBuffer(media)) await fs.promises.rm(source, { force: true });
  }
}

// ---------- Social media (public posts only) ----------

/** reddit(link): the video or pictures of a post. */
async function reddit(input, options) {
  let url = readLink(input);
  if (!isHost(url, "reddit.com", "redd.it")) throw new Error("That is not a valid Reddit link.");
  if (/\/s\/\w+/.test(url.pathname) || isHost(url, "redd.it")) {
    url = new URL((await request(url.href)).url); // short share links
  }
  const post = url.pathname.match(/\/r\/[\w-]+\/comments\/\w+/)?.[0] ?? url.pathname.match(/\/user\/[\w-]+\/comments\/\w+/)?.[0];
  if (!post) throw new Error("Send a link to one Reddit post.");

  const html = await getText(`https://embed.reddit.com${post}/`);
  const info = await getJson(`https://www.reddit.com/oembed?url=https://www.reddit.com${post}/`).catch(() => ({}));
  const details = { title: info.title ?? "Reddit post", link: `https://www.reddit.com${post}/`, author: info.author_name ?? null };

  const packed = html.match(/packaged-media-json="([^"]+)"/)?.[1];
  const videos = packed ? JSON.parse(unescapeHtml(packed)).playbackMp4s?.permutations ?? [] : [];
  const best = videos.map((item) => item.source).sort((a, b) => b.dimensions.height - a.dimensions.height)[0];
  if (best) return finish(details, [{ link: best.url, name: `${details.title}.mp4`, mimetype: "video/mp4" }], options);

  const pictures = new Set(html.match(/https:\/\/(?:i|preview)\.redd\.it\/[\w-]+\.(?:jpe?g|png|gif|webp)/g)
    ?.map((link) => `https://i.redd.it/${link.split("/").at(-1).split("-").at(-1)}`));
  if (!pictures.size) throw new Error("This post has no video or picture, or it is private.");
  const files = [...pictures].map((link, index) => ({ link, name: `${details.title} ${index + 1}${path.extname(link)}`, notPage: true }));
  return finish(details, files, options);
}

/** threads(link): the videos and pictures of a post. */
async function threads(input, options) {
  const url = readLink(input);
  const code = url.pathname.match(/\/(?:post|t)\/([\w-]+)/)?.[1];
  if (!isHost(url, "threads.net", "threads.com") || !code) throw new Error("Send a link to one Threads post.");

  const html = await getText(`https://www.threads.net/t/${code}/embed`, {});
  // Keep only the post's own media, not profile pictures.
  const media = html.split(/class="[^"]*(?:SoloMediaContainer|MediaScrollImageContainer|SingleInnerMediaContainer)/).slice(1).join(" ");
  const videos = [...media.matchAll(/<(?:source|video)[^>]*\bsrc="([^"]+)"/g)].map((match) => unescapeHtml(match[1]));
  const pictures = [...media.matchAll(/<img[^>]*\bsrc="([^"]+)"/g)]
    .map((match) => unescapeHtml(match[1]))
    .filter((link) => !/-19\/|static\.cdninstagram|s150x150/.test(link));
  const files = [
    ...[...new Set(videos)].map((link, index) => ({ link, name: `threads-${code}-video-${index + 1}.mp4`, mimetype: "video/mp4" })),
    ...[...new Set(pictures)].map((link, index) => ({ link, name: `threads-${code}-${index + 1}.jpg`, mimetype: "image/jpeg" })),
  ];
  if (!files.length) throw new Error("This post has no video or picture, or it is private.");
  return finish({ title: `Threads post ${code}`, link: `https://www.threads.com/t/${code}` }, files, options);
}

/** snapchat(link): a public Spotlight video. */
async function snapchat(input, options) {
  const url = readLink(input);
  if (!isHost(url, "snapchat.com")) throw new Error("That is not a valid Snapchat link.");
  const html = await getText(url.href, {});
  const video = readDetails(html, "VideoObject");
  if (!video?.contentUrl) throw new Error("No public Spotlight video found at that link.");
  const details = { title: video.name || "Snapchat video", link: video.url ?? url.href, author: video.creator?.name ?? null };
  return finish(details, [{ link: video.contentUrl, name: `${details.title}.mp4`, mimetype: "video/mp4" }], options);
}

// ---------- Music ----------

/** soundcloud(link): MP3 of songs the artist lets people download. */
async function soundcloud(input, options = {}) {
  let url = readLink(input);
  if (!isHost(url, "soundcloud.com")) throw new Error("That is not a valid SoundCloud link.");
  const page = await request(url.href);
  url = new URL(page.url);
  const data = (await page.text()).match(/__sc_hydration = (\[.*?\]);<\/script>/s)?.[1];
  const song = data && JSON.parse(data).find((item) => item.hydratable === "sound")?.data;
  if (!song) throw new Error("Send a link to one public SoundCloud song.");

  const allowed = song.downloadable || /^(cc-|no-rights)/.test(song.license ?? "");
  const details = {
    title: song.title,
    link: song.permalink_url,
    author: song.user?.username ?? null,
    seconds: Math.round(song.duration / 1000),
    cover: song.artwork_url ?? null,
    license: song.license ?? null,
    downloadAllowed: allowed,
  };
  if (options.download === false) return { ...details, files: [] };
  if (!allowed) throw new Error(`The artist has not allowed downloads. Listen here: ${song.permalink_url}`);

  const folder = path.resolve(options.folder ?? "downloads");
  const temporary = path.join(folder, crypto.randomUUID());
  try {
    await require("youtube-dl-exec").exec(song.permalink_url, {
      output: `${temporary}.%(ext)s`, noPlaylist: true, extractAudio: true, audioFormat: "mp3",
    });
    const { size } = await fs.promises.stat(`${temporary}.mp3`);
    checkSize(size, options.maxSizeMB);
    const saved = freePath(folder, `${song.title}.mp3`);
    await fs.promises.rename(`${temporary}.mp3`, saved);
    const item = { file: saved, name: path.basename(saved), size, sizeText: readableSize(size), mimetype: "audio/mpeg", link: song.permalink_url };
    return { ...details, files: [item] };
  } catch (error) {
    await fs.promises.rm(`${temporary}.mp3`, { force: true });
    if (!error.stderr) throw error;
    throw new Error("SoundCloud refused the download. Try again later.");
  }
}

/** spotify(link): song, album or playlist details and the cover. Spotify's music is protected. */
async function spotify(input, options) {
  const url = readLink(input);
  const [, type, id] = url.pathname.match(/\/(track|album|playlist|artist|episode|show)\/(\w+)/) ?? [];
  if (!isHost(url, "open.spotify.com") || !id) throw new Error("That is not a valid Spotify link.");
  const html = await getText(`https://open.spotify.com/embed/${type}/${id}`);
  const data = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s)?.[1];
  const info = data && JSON.parse(data).props?.pageProps?.state?.data?.entity;
  if (!info) throw new Error("Not found on Spotify.");
  const card = await getJson(`https://open.spotify.com/oembed?url=https://open.spotify.com/${type}/${id}`).catch(() => ({}));
  const details = {
    title: info.title ?? info.name,
    link: `https://open.spotify.com/${type}/${id}`,
    type,
    author: info.artists?.map((artist) => artist.name).join(", ") || info.subtitle || null,
    seconds: info.duration ? Math.round(info.duration / 1000) : null,
    released: info.releaseDate?.isoString?.slice(0, 10) ?? null,
    songs: info.trackList?.map((song) => ({ title: song.title, author: song.subtitle })) ?? [],
  };
  const cover = card.thumbnail_url;
  return finish(details, cover ? [{ link: cover, name: `${details.title} cover.jpg`, mimetype: "image/jpeg" }] : [], options);
}

/** audiomack(link): song or album details and the cover. Audiomack only allows downloads in its own app. */
async function audiomack(input, options) {
  const url = readLink(input);
  if (!isHost(url, "audiomack.com") || !/\/(song|album|playlist)\//.test(url.pathname)) {
    throw new Error("Send a link to an Audiomack song or album.");
  }
  const html = await getText(url.href);
  const info = readDetails(html, "MusicRecording", "MusicAlbum", "MusicPlaylist");
  if (!info) throw new Error("Not found on Audiomack.");
  const [, minutes = 0, seconds = 0] = info.duration?.match(/PT(?:(\d+)M)?(?:(\d+)S)?/) ?? [];
  const details = {
    title: info.name,
    link: info.url ?? url.href,
    author: info.byArtist?.name ?? null,
    album: info.inAlbum?.name ?? null,
    seconds: Number(minutes) * 60 + Number(seconds) || null,
    released: info.datePublished ?? null,
  };
  const cover = [info.image].flat()[0];
  const link = typeof cover === "string" ? cover : cover?.url;
  return finish(details, link ? [{ link, name: `${info.name} cover${path.extname(new URL(link).pathname)}` }] : [], options);
}

// ---------- Helpers ----------

function needText(input, what) {
  const text = String(input ?? "").trim();
  if (!text) throw new Error(`Send ${what}.`);
  return text;
}

function readLink(input) {
  const text = needText(input, "a link");
  try {
    return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    throw new Error("That is not a valid link.");
  }
}

const isHost = (url, ...hosts) => hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));

async function request(link, headers = { "user-agent": BROWSER, "accept-language": "en" }) {
  let response;
  const waiting = new AbortController();
  const timer = setTimeout(() => waiting.abort(), 30_000); // only limits the wait for an answer, not the download
  try {
    response = await fetch(link, { headers, signal: waiting.signal });
  } catch {
    throw new Error(`${new URL(link).hostname} did not answer. Try again later.`);
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    await response.body?.cancel();
    const reason =
      response.status === 404 ? "Not found. It may be deleted or private."
      : [403, 429].includes(response.status) ? `${new URL(link).hostname} is blocking this computer or server. Try again later.`
      : `${new URL(link).hostname} answered with error ${response.status}.`;
    throw Object.assign(new Error(reason), { status: response.status });
  }
  return response;
}

const getText = async (link, headers) => (await request(link, headers)).text();
const getJson = async (link) => (await request(link, { "user-agent": "bot-downloaders/1.0", accept: "application/json" })).json();

const unescapeHtml = (text) =>
  text.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

// Reads the public details that websites publish for search engines.
function readDetails(html, ...types) {
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)) {
    try {
      const found = [JSON.parse(json)].flat().find((item) => types.includes(item["@type"]));
      if (found) return found;
    } catch {
      // Skip details that cannot be read.
    }
  }
  return null;
}

function readableSize(bytes) {
  if (!bytes) return null;
  const units = ["B", "KB", "MB", "GB", "TB"];
  const step = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** step).toFixed(step ? 2 : 0)} ${units[step]}`;
}

function checkSize(bytes, maxSizeMB = Infinity) {
  if (bytes > maxSizeMB * 1024 * 1024) throw new Error(`The file is too big (limit is ${maxSizeMB} MB).`);
}

// Saves the files one by one. If one fails, the ones already saved are removed.
async function finish(details, wanted, { download = true, folder = "downloads", maxSizeMB } = {}) {
  const files = [];
  try {
    for (const item of wanted) {
      const { link, name, size = null, mimetype = null } = item;
      const entry = { file: null, name, size, sizeText: readableSize(size), mimetype, link };
      if (download) {
        checkSize(size, maxSizeMB);
        Object.assign(entry, await save(item, folder, maxSizeMB));
      }
      files.push(entry);
    }
  } catch (error) {
    await Promise.all(files.map((entry) => entry.file && fs.promises.rm(entry.file, { force: true })));
    throw error;
  }
  return { ...details, files };
}

// Saves to a temporary name first, so a failed download never leaves a broken file.
async function save(item, folder, maxSizeMB) {
  let stream;
  let { mimetype } = item;
  if (item.open) {
    stream = item.open();
  } else {
    const response = await request(item.link);
    const type = response.headers.get("content-type")?.split(";")[0];
    if (item.notPage && type === "text/html") {
      await response.body?.cancel();
      throw new Error("That link opened a web page instead of a file. It may be private.");
    }
    mimetype ??= type;
    stream = Readable.fromWeb(response.body);
  }

  const target = path.resolve(folder);
  await fs.promises.mkdir(target, { recursive: true });
  const temporary = path.join(target, `${crypto.randomUUID()}.part`);
  let size = 0;
  try {
    await pipeline(
      stream,
      async function* (chunks) {
        for await (const chunk of chunks) {
          size += chunk.length;
          checkSize(size, maxSizeMB);
          yield chunk;
        }
      },
      fs.createWriteStream(temporary),
    );
    const saved = freePath(target, item.name);
    await fs.promises.rename(temporary, saved);
    return { file: saved, name: path.basename(saved), size, sizeText: readableSize(size), mimetype: mimetype ?? "application/octet-stream" };
  } catch (error) {
    await fs.promises.rm(temporary, { force: true });
    throw error;
  }
}

// Cleans the name and adds (1), (2)... instead of replacing an existing file.
function freePath(folder, name) {
  const { name: rawBase, ext } = path.parse(name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/^\.+|[. ]+$/g, ""));
  const base = [...rawBase].slice(0, 50).join("").replace(/[. ]+$/, "") || "file";
  let target = path.join(folder, `${base}${ext}`);
  for (let n = 1; fs.existsSync(target); n++) target = path.join(folder, `${base} (${n})${ext}`);
  return target;
}

const commands = { apk, game, book, github, file, gif, sticker, reddit, threads, snapchat, soundcloud, spotify, audiomack };
module.exports = commands;

if (require.main === module) {
  const [command, ...words] = process.argv.slice(2);
  const start = Object.hasOwn(commands, command ?? "") ? commands[command](words.join(" ")) : Promise.reject(new Error(`Commands: ${Object.keys(commands).join(", ")}`));
  start.then((result) => console.dir(result, { depth: 4 }), (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
