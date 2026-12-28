const { page, links } = require('./social');

const toFile = item => item.is_video && item.video_url
    ? { type: 'video', urls: [item.video_url] }
    : { type: 'image', urls: [item.display_url] };

// Instagram's embed page carries the whole post, albums included, without a login.
function readPost(html) {
    const context = html.match(/"contextJSON":("(?:[^"\\]|\\.)*")/);
    const post = context && JSON.parse(JSON.parse(context[1])).gql_data?.shortcode_media;
    if (!post) throw new Error('Instagram did not show that post. It may be private or deleted');

    const album = post.edge_sidecar_to_children?.edges;
    const title = [
        post.owner?.username && `@${post.owner.username}`,
        post.edge_media_to_caption?.edges?.[0]?.node.text
    ].filter(Boolean).join('\n');

    return { title, files: album ? album.map(edge => toFile(edge.node)) : [toFile(post)] };
}

async function instagram(text) {
    const link = links.instagram(text);
    if (!link) throw new Error('That is not an Instagram post or reel link');

    const code = address => address.match(/\/(?:p|reels?|tv)\/([\w-]+)/)?.[1];
    const id = code(link) || code((await page(link)).address);
    if (!id) throw new Error('That is not an Instagram post or reel link');

    const { html } = await page(`https://www.instagram.com/p/${id}/embed/captioned/`);
    return readPost(html);
}

module.exports = { instagram, readPost };
