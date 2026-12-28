const { facebook } = require('./facebook');
const { instagram } = require('./instagram');
const { pinterest } = require('./pinterest');
const { twitter } = require('./twitter');
const { fetchFile, links } = require('./social');

// Every site the bot downloads from. The names are also the database columns
// of the auto-download settings.
const sites = {
    facebook: { name: 'Facebook', scrape: facebook, words: ['facebook', 'fb'] },
    instagram: { name: 'Instagram', scrape: instagram, words: ['instagram', 'insta', 'ig'] },
    pinterest: { name: 'Pinterest', scrape: pinterest, words: ['pinterest', 'pin'] },
    twitter: { name: 'X (Twitter)', scrape: twitter, words: ['twitter', 'tweet', 'x'] }
};

const siteFor = word => Object.keys(sites).find(site => sites[site].words.includes(word));

// The posts linked in a message, as [{ site, link }].
function findPosts(text) {
    const found = [];
    for (const word of new Set(String(text || '').match(/https?:\/\/\S+/gi) || [])) {
        const site = Object.keys(sites).find(name => links[name](word));
        if (site) found.push({ site, link: word });
    }
    return found;
}

async function sendPost(message, post) {
    for (const [index, file] of post.files.entries()) {
        await message.send({
            [file.type]: await fetchFile(file),
            caption: index === 0 ? post.title.slice(0, 1000) : ''
        });
    }
}

module.exports = { sites, siteFor, findPosts, sendPost };
