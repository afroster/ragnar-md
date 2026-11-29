const config = require('../../config');
const defaults = Object.create(null);

function capture() {
    for (const key of Object.keys(config)) {
        defaults[key] = config[key];
    }

    return defaults;
}

function get(name) {
    return Object.prototype.hasOwnProperty.call(defaults, name)
        ? defaults[name]
        : undefined;
}

function has(name) {
    return Object.prototype.hasOwnProperty.call(defaults, name);
}

function all() {
    return { ...defaults };
}

function restore(name) {
    if (has(name)) {
        config[name] = defaults[name];
        return true;
    }

    delete config[name];
    return false;
}

function restoreAll() {
    for (const key of Object.keys(config)) {
        if (!has(key)) delete config[key];
    }

    for (const key of Object.keys(defaults)) {
        config[key] = defaults[key];
    }

    return config;
}

module.exports = {
    capture,
    get,
    has,
    all,
    restore,
    restoreAll
};
