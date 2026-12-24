var {Module} = require('../lib/plugins');
const { startGame } = require('./games/flaggame');

Module({
    command: 'guessflag',
    aliases: ['gsflag'],
    package: 'games',
    description: 'Play the guess the flag game'
})(async (message) => {
    await startGame(message, message.from);
});
