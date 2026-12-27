const NAME_REGEX = /^[A-Z][A-Z0-9_]{0,127}$/;
const REGEX_FLAGS = /^[dgimsuvy]*$/;
const RESERVED = new Set([
    '__PROTO__',
    'PROTOTYPE',
    'CONSTRUCTOR',
    'SESSION_ID',
    'DATABASE'
]);

function validateName(name) {
    if (typeof name !== 'string') {
    throw new TypeError('Variable name must be a string');
    }

    name = name.trim().toUpperCase();
    if (!NAME_REGEX.test(name)) {
    throw new Error(
            'Invalid variable name. Use A-Z, 0-9 and underscores'
        );
    }

    if (RESERVED.has(name)) {
    throw new Error(`${name} is a reserved variable`);
    }

    return name;
}

function validateRegex(pattern, flags = '') {
    if (typeof pattern !== 'string') {
    throw new TypeError('Regex pattern must be a string');
    }

    if (typeof flags !== 'string' || !REGEX_FLAGS.test(flags)) {
    throw new Error('Invalid Regex flags');
    }

    try {
    return new RegExp(pattern, flags);
    } catch (error) {
    throw new Error(`Invalid Regex: ${error.message}`);
    }
}

function validateValue(value) {
    if (value === undefined) {
    throw new Error('Variable value cannot be undefined');
    }try {
    JSON.stringify(value);
    } catch {
    throw new Error('Variable value cannot be serialized');
    }

    return value;
}

module.exports = {
    NAME_REGEX,
    RESERVED,
    validateName,
    validateRegex,
    validateValue
};
