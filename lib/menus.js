// Remembers the numbered menus the bot sends, so "1" works both as a reply to
// the menu and as a plain message typed right after it.
const EXPIRY = 10 * 60 * 1000;
const LIMIT = 200;

const byId = new Map();
const latest = new Map();

const chatKey = message => `${message.from}|${message.sender}`;

async function sendMenu(message, text, image) {
    const sent = image
        ? await message.send({ image, caption: text })
        : await message.send(text);

    if (sent?.key?.id) byId.set(sent.key.id, text);
    if (byId.size > LIMIT) byId.delete(byId.keys().next().value);

    latest.set(chatKey(message), { text, openedBy: message.id, expires: Date.now() + EXPIRY });
    return sent;
}

// The text of the menu this message answers, or '' when it answers none.
function menuText(message) {
    const quotedId = message.quoted?.id || message.content?.contextInfo?.stanzaId;
    if (quotedId) {
        return byId.get(quotedId) || message.quoted?.text || '';
    }

    const key = chatKey(message);
    const menu = latest.get(key);
    if (!menu || menu.openedBy === message.id) return '';

    // Anything other than a number means the person has moved on, so a later
    // number (a game move, for example) must not open an old menu.
    if (menu.expires < Date.now() || !/^\d+$/.test(message.body.trim())) {
        latest.delete(key);
        return '';
    }

    return menu.text;
}

module.exports = { sendMenu, menuText };
