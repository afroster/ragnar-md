const { validateRegex } = require('./validator');

function parseInput(value) {
    if (typeof value !== 'string') return value;
    value = value.trim();
    if (!value.length) return '';
    const regx_match = value.match(/^\/((?:\\.|[^/])*)\/([dgimsuvy]*)$/);
    if (regx_match) {
        return validateRegex(regx_match[1], regx_match[2]);
    }try {
        return JSON.parse(value);
    } catch {
        return value;
    }
}

function encode(value) {
    return JSON.stringify(value, (key, item) => {
        if (item instanceof RegExp) {
            return {
                __ragnar_type__: 'RegExp',
                source: item.source,
                flags: item.flags
            };
        }

        return item;
    });
}

function decode(value) {
    return JSON.parse(value, (key, item) => {
        if (
            item &&
            typeof item === 'object' &&
            item.__ragnar_type__ === 'RegExp' &&
            typeof item.source === 'string' &&
            typeof item.flags === 'string'
        ) {
            return validateRegex(item.source, item.flags);
        }

        return item;
    });
}

function getType(value) {
    if (value instanceof RegExp) return 'regex';
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';

    return typeof value;
}

function format(value) {
    if (value instanceof RegExp) {
        return value.toString();
    }

    if (typeof value === 'object' && value !== null) {
        return JSON.stringify(value, null, 2);
    }

    return String(value);
}

module.exports = {
    parseInput,
    encode,
    decode,
    getType,
    format
};
