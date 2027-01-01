/*
@ragnar-bot
*/

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");

 
async function mediafire(link, options = {}) {
  const { download = true, folder = "downloads", maxSizeMB = Infinity } = options;
  const key = getKey(link);
  const details = await fetch(
    `https://www.mediafire.com/api/1.5/file/get_info.php?quick_key=${key}&response_format=json`,
  ).then((res) => res.json()).catch(() => null);
  if (!details) throw new Error("MediaFire did not answer. Try again later");
  const info = details.response?.file_info;
  if (!info) throw new Error("File not found. It may be deleted or private");
  if (info.password_protected === "yes") throw new Error("This file needs a password");
  const size = Number(info.size);
  if (download) checkSize(size, maxSizeMB);
  const result = {
    name: info.filename,
    size,
    sizeText: readableSize(size),
    mimetype: info.mimetype || "application/octet-stream",
    link: await getDirectLink(key),
    file: null,
  };
  if (!download) return result;
  const response = await fetch(result.link);
  const isPage = response.headers.get("content-type")?.includes("text/html");
  if (!response.ok || (isPage && !result.mimetype.includes("html"))) {
    await response.body?.cancel();
    throw new Error("MediaFire refused the download. Try again later");
  }

  const saved = await save(response, result.name, folder, maxSizeMB);
  if (info.hash && saved.sha256 !== info.hash) {
    await fs.promises.rm(saved.file, { force: true });
    throw new Error("The download was damaged. Try again");
  }
  return { ...result, file: saved.file };
}

function getKey(link) {
  const text = String(link ?? "").trim();
  if (/mediafire\.com\/folder\//i.test(text)) {
    throw new Error("That is a folder. Send a link to one file");
  }
  const key = text.match(
    /^(?:https?:\/\/)?(?:www\.|m\.|app\.)?mediafire\.com\/(?:file(?:_premium)?\/|view\/|download\/|\?)([a-z0-9]{11,15})(?![a-z0-9])/i,
  )?.[1];
  if (!key) throw new Error("That is not a valid MediaFire file link");
  return key;
}

async function getDirectLink(key) {
  const response = await fetch(`https://www.mediafire.com/file/${key}/file`);
  const button = (await response.text()).match(/<a\b[^>]*\bid="downloadButton"[^>]*>/)?.[0] ?? "";
  const hidden = button.match(/data-scrambled-url="([^"]+)"/)?.[1];
  const link = hidden
    ? Buffer.from(hidden, "base64").toString()
    : button.match(/href="([^"]+)"/)?.[1]?.replaceAll("&amp;", "&");
  if (!/^https:\/\/download\d+\.mediafire\.com\//.test(link ?? "")) {
    throw new Error("MediaFire did not give a download link. Try again later");
  }
  return link;
}


function readableSize(bytes) {
  if (!bytes) return null;
  const units = ["B", "KB", "MB", "GB", "TB"];
  const step = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** step).toFixed(step ? 2 : 0)} ${units[step]}`;
}

function checkSize(bytes, maxSizeMB) {
  if (bytes > maxSizeMB * 1024 * 1024) {
    throw new Error(`The file is too big (limit is ${maxSizeMB} MB)`);
  }
}

async function save(response, name, folder, maxSizeMB) {
  const target = path.resolve(folder);
  await fs.promises.mkdir(target, { recursive: true });
  const temporary = path.join(target, `${crypto.randomUUID()}.part`);
  const hash = crypto.createHash("sha256");
  let size = 0;
  try {
    await pipeline(
      Readable.fromWeb(response.body),
      async function* (chunks) {
        for await (const chunk of chunks) {
          size += chunk.length;
          checkSize(size, maxSizeMB);
          hash.update(chunk);
          yield chunk;
        }
      },
      fs.createWriteStream(temporary),
    );
    const file = freePath(target, name);
    await fs.promises.rename(temporary, file);
    return { file, size, sha256: hash.digest("hex") };
  } catch (error) {
    await fs.promises.rm(temporary, { force: true });
    throw error;
  }
}

function freePath(folder, name) {
  const clean = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/^\.+|[. ]+$/g, "").slice(-150) || "file";
  const { name: base, ext } = path.parse(clean);
  let file = path.join(folder, clean);
  for (let n = 1; fs.existsSync(file); n++) file = path.join(folder, `${base} (${n})${ext}`);
  return file;
}

module.exports = { mediafire };
if (require.main === module) {
  mediafire(process.argv[2]).then(console.log, (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
