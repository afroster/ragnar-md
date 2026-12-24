/* 
@Ragnar md 
*/

const axios = require('axios');

const games = new Map();
const scores = new Map();

const countries = [
    { name: 'Zimbabwe', aliases: ['zimbabwe'], code: 'zw' },
    { name: 'South Africa', aliases: ['south africa', 'rsa'], code: 'za' },
    { name: 'Nigeria', aliases: ['nigeria'], code: 'ng' },
    { name: 'Ghana', aliases: ['ghana'], code: 'gh' },
    { name: 'Kenya', aliases: ['kenya'], code: 'ke' },
    { name: 'Uganda', aliases: ['uganda'], code: 'ug' },
    { name: 'Tanzania', aliases: ['tanzania'], code: 'tz' },
    { name: 'Zambia', aliases: ['zambia'], code: 'zm' },
    { name: 'Botswana', aliases: ['botswana'], code: 'bw' },
    { name: 'Namibia', aliases: ['namibia'], code: 'na' },
    { name: 'Mozambique', aliases: ['mozambique'], code: 'mz' },
    { name: 'Angola', aliases: ['angola'], code: 'ao' },
    { name: 'Egypt', aliases: ['egypt'], code: 'eg' },
    { name: 'Morocco', aliases: ['morocco'], code: 'ma' },
    { name: 'Ethiopia', aliases: ['ethiopia'], code: 'et' },
    { name: 'United States', aliases: ['united states', 'usa', 'america'], code: 'us' },
    { name: 'United Kingdom', aliases: ['united kingdom', 'uk', 'britain'], code: 'gb' },
    { name: 'Canada', aliases: ['canada'], code: 'ca' },
    { name: 'France', aliases: ['france'], code: 'fr' },
    { name: 'Germany', aliases: ['germany'], code: 'de' },
    { name: 'Brazil', aliases: ['brazil'], code: 'br' },
    { name: 'Japan', aliases: ['japan'], code: 'jp' },
    { name: 'China', aliases: ['china'], code: 'cn' },
    { name: 'India', aliases: ['india'], code: 'in' },
    { name: 'Australia', aliases: ['australia'], code: 'au' },
    { name: 'Italy', aliases: ['italy'], code: 'it' },
    { name: 'Spain', aliases: ['spain'], code: 'es' },
    { name: 'Portugal', aliases: ['portugal'], code: 'pt' },
    { name: 'Russia', aliases: ['russia'], code: 'ru' },
    { name: 'Mexico', aliases: ['mexico'], code: 'mx' },
    { name: 'Argentina', aliases: ['argentina'], code: 'ar' },
    { name: 'Turkey', aliases: ['turkey', 'turkiye'], code: 'tr' },
    { name: 'Saudi Arabia', aliases: ['saudi arabia'], code: 'sa' },
    { name: 'South Korea', aliases: ['south korea', 'korea'], code: 'kr' },
    { name: 'Indonesia', aliases: ['indonesia'], code: 'id' },
    { name: 'Sweden', aliases: ['sweden'], code: 'se' },
    { name: 'Norway', aliases: ['norway'], code: 'no' },
    { name: 'Switzerland', aliases: ['switzerland'], code: 'ch' },
    { name: 'Netherlands', aliases: ['netherlands', 'holland'], code: 'nl' },
    { name: 'Ireland', aliases: ['ireland'], code: 'ie' },
    { name: 'New Zealand', aliases: ['new zealand'], code: 'nz' }
];

const normalize = text =>
    String(text || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .replace(/[^a-z\s]/g, '')
        .replace(/\s+/g, ' ');

const getRandom = array =>
    array[Math.floor(Math.random() * array.length)];
const getScore = player => scores.get(player) || 0;
const getFlag = async country => {
    const response = await axios.get(
        `https://flagcdn.com/w640/${country.code}.png`,
        {
            responseType: 'arraybuffer',
            timeout: 15000
        }
    );

    return Buffer.from(response.data);
};

const startGame = async (message, chat) => {
    if (games.has(chat)) {
        return message.send('_gne already in_');
    }

    const country = getRandom(countries);
    const game = {
        country,
        message,
        chat,
        ended: false,
        hintUsed: false,
        timer: null
    };

    games.set(chat, game);
    try {
        const flag = await getFlag(country);
        if (games.get(chat) !== game) return;
        await message.send(flag, {
            caption: `*Guess*

*Time*: 30sc

*Reward*: 10p

Reply with the country n

Cmds:
.flaghint - Get a hint
.flagstop - Stop the g`,
            quoted: message
        });

        game.timer = setTimeout(async () => {
            await endGame(chat, game);
        }, 30000);

    } catch (error) {
        if (games.get(chat) === game) {
            games.delete(chat);
        }

        return message.send('_Try again_');
    }
};

const endGame = async (chat, game, reveal = true) => {
    if (games.get(chat) !== game) return;
    games.delete(chat);
    game.ended = true;

    clearTimeout(game.timer);

    if (reveal) {
        await game.message.send(
            `*TimeS UP*\n\nCorrect answer:*${game.country.name}*`
        );
    }
};

module.exports = {
    games,
    scores,
    countries,
    normalize,
    getRandom,
    getScore,
    startGame,
    endGame
};
