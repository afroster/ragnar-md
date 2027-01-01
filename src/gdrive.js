const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");

/**
 * Get a public Google Drive file. Docs, Sheets and Slides are saved as Office files.
 * @Ragnar md 
 * @D8egoson
 */
async function gdrive(link, options = {}) {
  const { download = true, folder = "downloads", maxSizeMB = Infinity, format } = options;
  const directLink = getDirectLink(link, format);
  const response = await fetch(directLink, { headers: { "accept-encoding": "identity" } });
  const disposition = response.headers.get("content-disposition");
  if (!response.ok || !disposition) throw new Error(await explain(response));
  const size = Number(response.headers.get("content-length")) || null;
  const result = {
    name: getName(disposition),
    size,
    sizeText: readableSize(size),
    mimetype: (response.headers.get("content-type") ?? "application/octet-stream").split(";")[0],
    link: directLink,
    file: null,
  };
  try {
    if (!download) return result;
    checkSize(size, maxSizeMB);
    const saved = await save(response, result.name, folder, maxSizeMB);
    return { ...result, size: saved.size, sizeText: readableSize(saved.size), file: saved.file };
  } finally {
    if (!response.body.locked) await response.body.cancel();
  }
}

function getDirectLink(link, format) {
  let url;
  try {
    const text = String(link ?? "").trim();
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    throw new Error("That is not a valid Google Drive link");
  }
  if (!["drive.google.com", "docs.google.com", "drive.usercontent.google.com"].includes(url.hostname)) {
    throw new Error("That is not a valid Google Drive link");
  }
  if (/\/folders\//.test(url.pathname)) {
    throw new Error("That is a folder. Send a link to one file");
  }

  const doc = url.pathname.match(/\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/([\w-]{20,})/);
  if (doc) {
    const [, kind, id] = doc;
    const type = format ?? { document: "docx", spreadsheets: "xlsx", presentation: "pptx" }[kind];
    return kind === "presentation"
      ? `https://docs.google.com/presentation/d/${id}/export/${encodeURIComponent(type)}`
      : `https://docs.google.com/${kind}/d/${id}/export?format=${encodeURIComponent(type)}`;
  }

  const id = url.pathname.match(/\/d\/([\w-]{20,})/)?.[1] ?? url.searchParams.get("id");
  if (!/^[\w-]{20,}$/.test(id ?? "")) throw new Error("That is not a valid Google Drive link.");
  const query = new URLSearchParams({ id, export: "download", confirm: "t" });
  const resourceKey = url.searchParams.get("resourcekey");
  if (resourceKey) query.set("resourcekey", resourceKey);
  return `https://drive.usercontent.google.com/download?${query}`;
}

function getName(disposition) {
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {}
  }
  const plain = disposition.match(/filename="([^"]+)"/i)?.[1];
  return plain ? Buffer.from(plain, "latin1").toString("utf8") : "file";
}

async function explain(response) {
  const page = await response.text().catch(() => "");
  if (/quota|too many users/i.test(page)) {
  return "Too many people downloaded this file. Google blocks it for a while, so try later";}
  if ([401, 403].includes(response.status) || response.url.includes("accounts.google.com")) {
  return 'This file is private. Share it as "Anyone with the link" first';}
  if (response.status === 404) return "File not found. It may be deleted or private";
  return "Google Drive refused the download. Try again later";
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

module.exports = { gdrive };
if (require.main === module) {
  gdrive(process.argv[2]).then(console.log, (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
