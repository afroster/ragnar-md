require('dotenv').config({ quiet: true });
const env = process.env;

module.exports = {
    DATABASE: env.DATABASE || './database/database.db',
    prefix: env.PREFIX || '.',
    owner: env.OWNER_NUMBER || '',
    sudo: env.SUDO || '',
    packname: env.PACKNAME || 'RagnarBot',
    author: env.AUTHOR || 'Diegoson',
    SESSION_ID: env.SESSION_ID || '',
   // HASTEBIN: env.HASTEBIN || '',
    PAIR_NUMBER: (env.PAIR_NUMBER || '').replace(/\D/g, ''),
    maxFileSize: parseInt(env.MAX_FILE_SIZE) || 100 * 1024 * 1024,
    maxMovieSize: parseInt(env.MAX_MOVIE_SIZE) || 700 * 1024 * 1024,
    timezone: env.TIMEZONE || 'Africa/Johannesburg',
    WORK_TYPE: (env.WORK_TYPE || env.WORKTYPE || 'private').toLowerCase(),
    BUTTONS: (env.BUTTONS || 'true').toLowerCase() !== 'false'
};
