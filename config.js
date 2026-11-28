require('dotenv').config();
const isTrue = (x) => x === 'true' || x === true;

module.exports = {
    DATABASE: process.env.DATABASE || './database/database.db',
    prefix: process.env.PREFIX || '',
    owner: process.env.OWNER_NUMBER || '',
    sudo: process.env.SUDO || '',
    packname: process.env.PACKNAME || 'Ragnar',
    author: process.env.AUTHOR || 'Diegoson',
    SESSION_ID: process.env.SESSION_ID || '',
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE) || 100 * 1024 * 1024,
    timezone: process.env.TIMEZONE || 'UTC',
    WORK_TYPE: process.env.WORK_TYPE || 'private'
    
};
