const { Module } = require('../lib');
const { sites, sendPost } = require('../src/sites');

const download = site => async (message, match) => {
    const { name, scrape } = sites[site];
    const link = match || message.quoted?.text;
    if (!link) return message.send(`_Give me url ${name}, or reply to one_`);
    try { const post = await scrape(link);
        if (!post.files.length) return message.send(`${post.title}\n\n_This post has no photo or video_`);
    await message.send('_Downloading..._');
    await sendPost(message, post);
    } catch (error) {
    console.error(error.message);
    return message.send(`${error.message}`);
    }
};

Module({
    command: 'fb',
    aliases: ['facebook'],
    package: 'downloader',
    description: 'Download public Facebook videos and reels',
    usage: '<link>'
})(download('facebook'));

Module({
    command: 'ig',
    aliases: ['insta', 'instagram'],
    package: 'downloader',
    description: 'Download public Instagram reels, photos and albums',
    usage: '<link>'
})(download('instagram'));

Module({
    command: 'pin',
    aliases: ['pinterest'],
    package: 'downloader',
    description: 'Download Pinterest pictures, videos and albums',
    usage: '<link>'
})(download('pinterest'));

Module({
    command: 'tweet',
    aliases: ['x', 'twitter'],
    package: 'downloader',
    description: 'Download photos and videos from X (Twitter)',
    usage: '<link>'
})(download('twitter'));
