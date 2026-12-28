const axios = require('axios');
const { links, USER_AGENT } = require('./social');

// What x.com itself uses to show a post to visitors who are not logged in. The
// token is the public one in X's website. X changes these from time to time.
const SITE_TOKEN = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
const POST_QUERY = '2ICDjqPd81tulZcYrtpTuQ/TweetResultByRestId';
const VISIT_LENGTH = 60 * 60 * 1000;

let visit = null;

const headers = extra => ({
    Authorization: `Bearer ${SITE_TOKEN}`,
    'User-Agent': USER_AGENT,
    ...extra
});

async function guestToken() {
    if (!visit || visit.expires < Date.now()) {
        const { data } = await axios.post('https://api.x.com/1.1/guest/activate.json', null, {
            timeout: 30000,
            headers: headers()
        });
        visit = { token: data.guest_token, expires: Date.now() + VISIT_LENGTH };
    }
    return visit.token;
}

function toFile(media) {
    if (media.type === 'photo') {
        return { type: 'image', urls: [`${media.media_url_https}?name=orig`, media.media_url_https] };
    }
    const urls = (media.video_info?.variants || [])
        .filter(item => item.content_type === 'video/mp4')
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))
        .map(item => item.url);
    return { type: 'video', urls };
}

const unwrap = result => result?.tweet || result;
const mediaOf = tweet => tweet?.legacy?.extended_entities?.media || [];

function readTweet(data) {
    const tweet = unwrap(data?.data?.tweetResult?.result);
    if (!tweet?.legacy) {
        throw new Error('X did not show that post. It may be private, deleted or marked 18+');
    }

    // A post without its own media often quotes the one that has it.
    const own = mediaOf(tweet);
    const media = own.length ? own : mediaOf(unwrap(tweet.quoted_status_result?.result));

    const user = tweet.core?.user_results?.result;
    const name = user?.core?.screen_name || user?.legacy?.screen_name;
    const words = (tweet.note_tweet?.note_tweet_results?.result?.text || tweet.legacy.full_text || '')
        .replace(/\s*https:\/\/t\.co\/\w+\s*$/, '');

    return {
        title: [name && `@${name}`, words].filter(Boolean).join('\n'),
        files: media.map(toFile).filter(file => file.urls.length)
    };
}

async function twitter(text) {
    const link = links.twitter(text);
    const id = link?.match(/\/status(?:es)?\/(\d+)/)?.[1];
    if (!id) throw new Error('That is not an X (Twitter) post link');

    const request = async () => axios.get(`https://api.x.com/graphql/${POST_QUERY}`, {
        timeout: 30000,
        validateStatus: () => true,
        params: {
            variables: JSON.stringify({
                tweetId: id, withCommunity: false, includePromotedContent: false, withVoice: false
            }),
            features: '{}',
            fieldToggles: '{}'
        },
        headers: headers({ 'x-guest-token': await guestToken() })
    });

    let response = await request();
    if ([401, 403, 429].includes(response.status)) {
        visit = null;
        response = await request();
    }
    if (response.status !== 200) {
        throw new Error(`X refused the request (${response.status}). Try again later`);
    }
    return readTweet(response.data);
}

module.exports = { twitter, readTweet };
