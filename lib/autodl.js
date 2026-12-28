const { sites, findPosts, sendPost } = require('./Class/sites');

const POSTS_PER_MESSAGE = 3;

// A private chat can arrive under a phone number or a hidden "lid" address.
const chatOf = message => message.from.endsWith('@lid') && message.key?.remoteJidAlt || message.from;

// Decides, per chat, which links are downloaded without a command. The settings
// live in the database, with a copy in memory because every message asks for them.
class AutoDownloadManager {
    constructor() {
        this.Model = null;
        this.chats = new Map();
        this.queue = Promise.resolve();
    }

    async init(database) {
        this.Model = database.get('AutoDownload');
        this.chats = new Map((await this.Model.findAll()).map(row => [row.jid, row]));
    }

    get(message) {
        return this.chats.get(chatOf(message)) || this.Model.build({ jid: chatOf(message) });
    }

    async change(message, values) {
        const row = this.get(message);
        const name = message.groupMetadata?.subject || (message.isGroup ? row.name : 'Private chat');
        await row.set({ ...values, name }).save();
        this.chats.set(row.jid, row);
        return row;
    }

    active() {
        return [...this.chats.values()].filter(row => row.enabled);
    }

    async stopAll() {
        const [count] = await this.Model.update({ enabled: false }, { where: { enabled: true } });
        for (const row of this.active()) await row.reload();
        return count;
    }

    // Downloads run one after another so a busy group cannot overload the bot.
    handle(message, prefix = '.') {
        const row = this.chats.get(chatOf(message));
        if (!row?.enabled || message.body.startsWith(prefix)) return null;

        const posts = findPosts(message.body).filter(post => row[post.site]).slice(0, POSTS_PER_MESSAGE);
        if (!posts.length) return null;

        this.queue = this.queue.then(() => this.download(message, row, posts));
        return this.queue;
    }

    async download(message, row, posts) {
        const react = emoji => message.react(emoji).catch(() => {});
        let failed = false;
        await react('⏳');

        for (const { site, link } of posts) {
            try {
                const post = await sites[site].scrape(link);
                if (!post.files.length) continue;
                await sendPost(message, post);
                await row.increment('downloads');
                await row.reload();
            } catch (error) {
                failed = true;
                console.error(`Auto download failed: ${link} | ${error.message}`);
            }
        }

        await react(failed ? '❌' : '');
    }
}

module.exports = new AutoDownloadManager();
module.exports.AutoDownloadManager = AutoDownloadManager;
