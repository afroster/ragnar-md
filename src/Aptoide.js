'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { Readable } = require('node:stream');

const API_BASE = 'https://ws75.aptoide.com/api/7';
const USER_AGENT = 'Ragnar-Aptoide/1.0';
const DEFAULT_TIMEOUT = 30000;
const MAX_LIMIT = 100;

class AptoideError extends Error {
    constructor(message, cause) {
        super(message);
        this.name = 'AptoideError';
        if (cause) this.cause = cause;
    }
}

function encode(value) {
    return encodeURIComponent(String(value));
}

function formatSize(bytes) {
    if (!Number.isFinite(Number(bytes)) || Number(bytes) <= 0) {
        return 'Unknown';
    }

    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let size = Number(bytes);
    let index = 0;
    while (size >= 1024 && index < units.length - 1) {
        size /= 1024;
        index++;
    }

    return `${size.toFixed(2)} ${units[index]}`;
}

function safeFilename(value) {
    return String(value || 'application')
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
        .replace(/\s+/g, '_')
        .slice(0, 150);
}

function validatePackage(packageName) {
    if (
        typeof packageName !== 'string' ||
        !/^[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+$/.test(packageName)
    ) {
        throw new AptoideError('A valid Android package name is required');
    }
}

function getAppData(json) {
    return (
        json?.nodes?.meta?.data ||
        json?.data ||
        json?.nodes?.data ||
        null
    );
}

function normalizeApp(app) {
    if (!app) return null;

    const file = app.file || {};
    const developer = app.developer || {};
    const stats = app.stats || {};
    const rating = stats.rating || {};
    const malware = file.malware || {};
    const hardware = file.hardware || {};
    const media = app.media || {};

    const screenshots =
        media.screenshots ||
        media.screenshoots ||
        app.screenshots ||
        [];

    return {
        id: app.id ?? null,
        name: app.name ?? null,
        package: app.package ?? null,
        store: {
            id: app.store?.id ?? null,
            name: app.store?.name ?? null,
            avatar: app.store?.avatar ?? null
        },

        developer: {
            id: developer.id ?? null,
            name: developer.name ?? null,
            website: developer.website ?? null,
            email: developer.email ?? null,
            privacy: developer.privacy ?? null
        },

        description: media.description ?? app.description ?? null,
        whatsNew: media.news ?? media.whats_new ?? app.news ?? null,

        images: {
            icon: app.icon ?? null,
            graphic: app.graphic ?? null,
            screenshots: screenshots.map(item => {
                if (typeof item === 'string') {
                    return {
                        url: item,
                        width: null,
                        height: null
                    };
                }

                return {
                    url: item?.url ?? item?.uri ?? null,
                    width: item?.width ?? null,
                    height: item?.height ?? null
                };
            })
        },

        version: {
            name: file.vername ?? app.vername ?? null,
            code: file.vercode ?? app.vercode ?? null,
            added: app.added ?? null,
            modified: app.modified ?? null,
            updated: app.updated ?? null
        },

        file: {
            size: file.filesize ?? file.size ?? app.size ?? null,
            formattedSize: formatSize(
                file.filesize ?? file.size ?? app.size
            ),
            md5: file.md5sum ?? null,
            sha1: file.signature?.sha1 ?? null,
            downloadUrl: file.path ?? null,
            alternativeUrl: file.path_alt ?? null,
            malwareRank: malware.rank ?? null,
            malwareReason: malware.reason ?? null
        },

        compatibility: {
            sdk: hardware.sdk ?? null,
            screen: hardware.screen ?? null,
            gles: hardware.gles ?? null,
            cpus: hardware.cpus ?? [],
            densities: hardware.densities ?? []
        },

        permissions: file.used_permissions ?? [],
        features: file.used_features ?? [],

        rating: {
            average: rating.avg ?? null,
            total: rating.total ?? null
        },

        downloads: stats.pdownloads ?? null,

        category: app.category ?? app.groups ?? null,
        age: app.age ?? null,

        raw: app
    };
}

class Aptoide {
    constructor(options = {}) {
        this.timeout = options.timeout || DEFAULT_TIMEOUT;
        this.userAgent = options.userAgent || USER_AGENT;
        this.downloadDirectory = path.resolve(
            options.downloadDirectory || './downloads'
        );
    }

    async request(endpoint, options = {}) {
        const controller = new AbortController();
        const timeout = setTimeout(
            () => controller.abort(),
            options.timeout || this.timeout
        );

        try {
            const response = await fetch(`${API_BASE}${endpoint}`, {
                method: 'GET',
                headers: {
                    'User-Agent': this.userAgent,
                    Accept: 'application/json'
                },
                signal: controller.signal
            });

            if (!response.ok) {
                throw new AptoideError(
                    `Aptoide returned HTTP ${response.status}`
                );
            }

            const json = await response.json().catch(error => {
                throw new AptoideError(
                    'Aptoide returned invalid JSON',
                    error
                );
            });

            if (
                json?.info?.status &&
                json.info.status.toUpperCase() !== 'OK'
            ) {
                throw new AptoideError(
                    json.info.message ||
                    json.info.status ||
                    'API request failed'
                );
            }

            return json;
        } catch (error) {
            if (error instanceof AptoideError) throw error;

            throw new AptoideError(
                error.name === 'AbortError'
                    ? 'Aptoide request timed out'
                    : `Request failed: ${error.message}`,
                error
            );
        } finally {
            clearTimeout(timeout);
        }
    }

    async search(text, options = {}) {
        if (
            typeof text !== 'string' ||
            text.trim().length < 2 ||
            text.trim().length > 100
        ) {
            throw new AptoideError(
                'Search text must contain between 2 and 100 characters'
            );
        }

        const limit = Math.min(
            Math.max(Number(options.limit) || 25, 1),
            MAX_LIMIT
        );

        const offset = Math.max(
            Number(options.offset) || 0,
            0
        );

        const mature = options.mature === false ? 0 : 1;

        const endpoint =
            `/apps/search/query=${encode(text.trim())}` +
            `/limit=${limit}/offset=${offset}/mature=${mature}`;

        const json = await this.request(endpoint);
        const list = json?.datalist?.list;

        if (!Array.isArray(list)) {
            throw new AptoideError('Unexpected Aptoide search response');
        }

        return {
            total: json.datalist.total ?? 0,
            count: json.datalist.count ?? list.length,
            offset: json.datalist.offset ?? offset,
            limit: json.datalist.limit ?? limit,
            next: json.datalist.next ?? null,
            apps: list.map(normalizeApp),
            raw: json
        };
    }

    async getApp(packageName) {
        validatePackage(packageName);
        const endpoint =
            `/app/get/package_name=${encode(packageName)}`;

        const json = await this.request(endpoint);
        const data = getAppData(json);

        if (!data) {
            throw new AptoideError(
                `${packageName}`
            );
        }

        if (
            data.package &&
            data.package.toLowerCase() !== packageName.toLowerCase()
        ) {
            throw new AptoideError(
                'Aptoide returned details for a different package'
            );
        }

        return normalizeApp(data);
    }

    async getDownloadUrl(packageName) {
        const app = await this.getApp(packageName);

        const url =
            app.file.downloadUrl ||
            app.file.alternativeUrl;

        if (!url) {
            throw new AptoideError(
                'download rl not provided'
            );
        }

        return {
            name: app.name,
            package: app.package,
            version: app.version,
            size: app.file.size,
            md5: app.file.md5,
            url
        };
    }

    async download(packageName, options = {}) {
        const app = await this.getApp(packageName);

        const downloadUrl =
            app.file.downloadUrl ||
            app.file.alternativeUrl;
        if (!downloadUrl) {
            throw new AptoideError(' dl url not found');
        }
        const parsedUrl = new URL(downloadUrl);
        if (
            parsedUrl.protocol !== 'https:' ||
            !/(^|\.)aptoide\.(com|net)$/i.test(parsedUrl.hostname)
        ) {
            throw new AptoideError(
                'Untrusted APK download host'
            );
        }

        await fs.promises.mkdir(this.downloadDirectory, {
            recursive: true
        });

        const filename = safeFilename(
            options.filename ||
            `${app.name || packageName}-${app.version.name || 'latest'}.apk`
        );

        const finalPath = path.resolve(
            this.downloadDirectory,
            filename.endsWith('.apk') ? filename : `${filename}.apk`
        );

        const temporaryPath = `${finalPath}.part`;
        const response = await fetch(downloadUrl, {
            headers: {
                'User-Agent': this.userAgent
            },
            redirect: 'follow',
            signal: AbortSignal.timeout(options.timeout || 120000)
        }).catch(error => {
            throw new AptoideError(
                `failed: ${error.message}`,
                error
            );
        });

        if (!response.ok || !response.body) {
            throw new AptoideError(
                ` ${response.status}`
            );
        }

        const finalUrl = new URL(response.url);
        if (
            finalUrl.protocol !== 'https:' ||
            !/(^|\.)aptoide\.(com|net)$/i.test(finalUrl.hostname)
        ) {
            await response.body.cancel().catch(() => {});
            throw new AptoideError(
                'untrusted host'
            );
        }

        const hash = crypto.createHash('md5');
        let bytes = 0;
        const meter = new (require('node:stream').Transform)({
            transform(chunk, encoding, callback) {
                bytes += chunk.length;
                hash.update(chunk);
                callback(null, chunk);
            }
        });
        try {
            await pipeline(
                Readable.fromWeb(response.body),
                meter,
                fs.createWriteStream(temporaryPath)
            );

            const actualMd5 = hash.digest('hex');
            const expectedMd5 = app.file.md5?.toLowerCase();
            if (expectedMd5 && actualMd5 !== expectedMd5) {
                throw new AptoideError(
                    'MD5failed'
                );
            }

            const handle = await fs.promises.open(temporaryPath, 'r');

            try {
                const header = Buffer.alloc(4);
                await handle.read(header, 0, 4, 0);

                if (
                    header[0] !== 0x50 ||
                    header[1] !== 0x4b
                ) {
                    throw new AptoideError(
                        'not a valid ZIP/APK archive'
                    );
                }
            } finally {
                await handle.close();
            }

            const expectedSize = Number(app.file.size);
            if (expectedSize > 0 && bytes !== expectedSize) {
                throw new AptoideError(
                    `_size mismatch: expected ${expectedSize}, received ${bytes}`
                );
            }

            await fs.promises.rename(temporaryPath, finalPath);

            return {
                name: app.name,
                package: app.package,
                version: app.version,
                size: bytes,
                formattedSize: formatSize(bytes),
                md5: actualMd5,
                path: finalPath,
                downloadUrl
            };
        } catch (error) {
            await fs.promises.rm(temporaryPath, {
                force: true
            }).catch(() => {});

            throw error instanceof AptoideError
                ? error
                : new AptoideError(
                    `err ${error.message}`,
                    error
                );
        }
    }
}

const aptoide = new Aptoide();

module.exports = {
    Aptoide,
    AptoideError,
    aptoide,
    search: (...args) => aptoide.search(...args),
    getApp: (...args) => aptoide.getApp(...args),
    getDownloadUrl: (...args) => aptoide.getDownloadUrl(...args),
    download: (...args) => aptoide.download(...args),
    formatSize
};
