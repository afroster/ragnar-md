const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const https = require('https');
const { execFile } = require('child_process');
const { promisify } = require('util');

const exec = promisify(execFile);

class Updator {
    constructor(options = {}) {
        this.repo = options.repo || 'afroster/ragnar-md';
        this.branch = options.branch || 'master';
        this.directory = path.resolve(options.directory || process.cwd());
        this.preserve = options.preserve || [
            '.env',
            'config.js',
            'node_modules',
            '.git',
            'lib/Session',
            'sessions',
            'database.db',
            'database.sqlite',
            'database.json'
        ];

        this.onStatus = options.onStatus || (() => {});
        this.onRestart = options.onRestart || null;
    }

    status(message) {
        this.onStatus(message);
    }

    async request(url) {
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Ragnar-Updater',
                'Accept': 'application/vnd.github+json'
            },
            redirect: 'follow'
        });

        if (!response.ok) {
            throw new Error(`Request failed: ${response.status} ${response.statusText}`);
        }

        return response;
    }

    async getPackage(url) {
        const response = await this.request(url);
        return response.json();
    }

    async getVersion() {
        const file = path.join(this.directory, 'package.json');
        if (!fs.existsSync(file)) {
            throw new Error('Local package.json not found...');
        }

        return require(file).version;
    }

    async getLatestVersion() {
        const url = `https://raw.githubusercontent.com/${this.repo}/${this.branch}/package.json`;
        const pkg = await this.getPackage(url);

        return pkg.version;
    }

    compareVersions(current, latest) {
        const parse = version => {
            const match = String(version).match(/^v?(\d+)\.(\d+)\.(\d+)/);

            return match
                ? match.slice(1).map(Number)
                : [0, 0, 0];
        };

        const a = parse(current);
        const b = parse(latest);

        for (let i = 0; i < 3; i++) {
            if (b[i] > a[i]) return 1;
            if (b[i] < a[i]) return -1;
        }

        return 0;
    }

    async check() {
        this.status('Checking for updates...');
        const current = await this.getVersion();
        const latest = await this.getLatestVersion();
        return {
            current,
            latest,
            updateAvailable: this.compareVersions(current, latest) > 0
        };
    }

    async download(url, destination) {
        this.status('Downloading update...');
        const response = await this.request(url);
        const buffer = Buffer.from(await response.arrayBuffer());
        await fs.promises.writeFile(destination, buffer);
    }

    isPreserved(relative) {
        const normalized = relative.split(path.sep).join('/');
        return this.preserve.some(item => {
            const target = item.replace(/\\/g, '/').replace(/\/$/, '');
            return normalized === target ||
                normalized.startsWith(`${target}/`);
        });
    }

    async copyDirectory(source, destination, relative = '') {
        const entries = await fs.promises.readdir(source, {
            withFileTypes: true
        });

        for (const entry of entries) {
            const relativePath = path.join(relative, entry.name);
            const sourcePath = path.join(source, entry.name);
            const destinationPath = path.join(destination, entry.name);
            if (this.isPreserved(relativePath)) continue;
            if (entry.isSymbolicLink()) continue;
            if (entry.isDirectory()) {
                await fs.promises.mkdir(destinationPath, {
                    recursive: true
                });
                await this.copyDirectory(
                    sourcePath,
                    destinationPath,
                    relativePath
                );
            } else if (entry.isFile()) {
                await fs.promises.mkdir(path.dirname(destinationPath), {
                    recursive: true
                });
                await fs.promises.copyFile(
                    sourcePath,
                    destinationPath
                );
            }
        }
    }

    async installDependencies() {
        const pkg = path.join(this.directory, 'package.json');
        if (!fs.existsSync(pkg)) return;
        this.status('Installing dependencies...');
        const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
        await exec(command, [
            'install',
            '--no-audit',
            '--no-fund'
        ], {
            cwd: this.directory,
            windowsHide: true,
            timeout: 300000
        });
    }

    async update() {
        const info = await this.check();
        if (!info.updateAvailable) {
            this.status('Ragnar is already up to date...');
            return {
                success: true,
                updated: false,
                ...info
            };
        }

        this.status(`Updating ${info.current} -> ${info.latest}`);
        const temporary = await fs.promises.mkdtemp(
            path.join(os.tmpdir(), 'ragnar-update-')
        );
        const archive = path.join(temporary, 'update.tar.gz');
        const extracted = path.join(temporary, 'source');

        try {
            await fs.promises.mkdir(extracted, {
                recursive: true
            });

            const url = `https://codeload.github.com/${this.repo}/tar.gz/refs/heads/${this.branch}`;
            await this.download(url, archive);

            this.status('Extracting update...');

            await exec('tar', [
                '-xzf',
                archive,
                '-C',
                extracted,
                '--strip-components=1'
            ], {
                windowsHide: true,
                timeout: 120000
            });

            const remotePackage = path.join(extracted, 'package.json');
            if (!fs.existsSync(remotePackage)) {
                throw new Error('Invalid update archive: package.json missing');
            }

            this.status('Applying update...');

            await this.copyDirectory(
                extracted,
                this.directory
            );

            await this.installDependencies();

            const result = {
                success: true,
                updated: true,
                previousVersion: info.current,
                version: info.latest,
                restartRequired: true
            };

            this.status('Update completed successfully');

            if (this.onRestart) {
                await this.onRestart(result);
            }

            return result;

        } catch (error) {
            this.status(`Update failed: ${error.message}`);
            throw error;

        } finally {
            await fs.promises.rm(temporary, {
                recursive: true,
                force: true
            });
        }
    }
}

module.exports = Updator;
