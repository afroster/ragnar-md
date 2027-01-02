const { Module, lang } = require('../lib');
const { sites, sendPost } = require('../src/sites');
const text = lang.plugins.social;

const download = site => async (message, match) => {
    const { name, scrape } = sites[site];
    const link = match || message.quoted?.text;
    if (!link) return message.send(text.prompt(name));
    try { const post = await scrape(link);
        if (!post.files.length) return message.send(text.no_media(post.title));
    await message.send(text.downloading);
    await sendPost(message, post);
    } catch (error) {
    console.error(error.message);
    return message.send(text.error(error.message));
    }
};

Module({
    command: 'fb',
    aliases: ['facebook'],
    package: 'downloader',
    description: text.fb_desc,
    usage: text.usage
})(download('facebook'));

Module({
    command: 'ig',
    aliases: ['insta', 'instagram'],
    package: 'downloader',
    description: text.ig_desc,
    usage: text.usage
})(download('instagram'));

Module({
    command: 'pin',
    aliases: ['pinterest'],
    package: 'downloader',
    description: text.pin_desc,
    usage: text.usage
})(download('pinterest'));

Module({
    command: 'tweet',
    aliases: ['x', 'twitter'],
    package: 'downloader',
    description: text.tweet_desc,
    usage: text.usage
})(download('twitter'));
