const EventEmitter = require('events');
const config = require('../../config');
const defaults = require('./defaults');

const {
    validateName,
    validateValue
} = require('./validator');

const {
    parseInput,
    encode,
    decode,
    getType
} = require('./parser');

const events = new EventEmitter();
events.setMaxListeners(50);
const cache = new Map();
let database = null;
let Variable = null;
let initialized = false;
let initializing = null;
let queue = Promise.resolve();

function execute(callback) {
    const operation = queue.then(callback);
    queue = operation.catch(() => {});
    return operation;
}

function ensureReady() {
    if (!initialized || !Variable) {
        throw new Error('Variable manager has not been initialized');
    }
}

function apply(name, value) {
    config[name] = value;
    cache.set(name, value);
    events.emit('change', {
        name,
        value,
        type: getType(value)
    });

    events.emit(`change:${name}`, value);
}

function restore(name) {
    const exists = defaults.restore(name);
    cache.delete(name);
    events.emit('delete', {
        name,
        restored: exists,
        value: config[name]
    });

    events.emit(`delete:${name}`, config[name]);

    return exists;
}

function init(db) {
    if (initialized) return Promise.resolve(api);
    if (initializing) return initializing;

    initializing = (async () => {
        if (!db || typeof db.get !== 'function') {
            throw new Error('A valid database instance is required');
        }

        database = db;
        Variable = database.get('Variable');
        defaults.capture();
        await reloadInternal();
        initialized = true;
        events.emit('ready');
        return api;
    })();

    return initializing.finally(() => {
        initializing = null;
    });
}

async function reloadInternal() {
    const rows = await Variable.findAll();

    const updated = new Map();

    for (const row of rows) {
        const name = validateName(row.name);
        const value = decode(row.value);

        updated.set(name, value);
    }

    for (const name of cache.keys()) {
        if (!updated.has(name)) {
            defaults.restore(name);
        }
    }

    cache.clear();

    for (const [name, value] of updated) {
        config[name] = value;
        cache.set(name, value);
    }

    events.emit('reload', api.all());

    return api;
}

function set(name, input, options = {}) {
    return execute(async () => {
        ensureReady();

        name = validateName(name);

        const value = options.parse === false
            ? input
            : parseInput(input);

        validateValue(value);

        const serialized = encode(value);
        const type = getType(value);

        await Variable.upsert({
            name,
            value: serialized,
            type,
            description: options.description || null
        });

        apply(name, value);

        return value;
    });
}

function setMany(values, options = {}) {
    return execute(async () => {
        ensureReady();

        if (!values || typeof values !== 'object' || Array.isArray(values)) {
            throw new Error('Bulk variables must be an object');
        }

        const entries = Object.entries(values);

        if (!entries.length) {
            throw new Error('No variables supplied');
        }

        const prepared = entries.map(([key, input]) => {
            const name = validateName(key);
            const value = options.parse === false
                ? input
                : parseInput(input);

            validateValue(value);

            return {
                name,
                value,
                serialized: encode(value),
                type: getType(value)
            };
        });

        await database.transaction(async transaction => {
            for (const item of prepared) {
                await Variable.upsert({
                    name: item.name,
                    value: item.serialized,
                    type: item.type
                }, { transaction });
            }
        });

        for (const item of prepared) {
            apply(item.name, item.value);
        }

        events.emit('bulk', prepared.map(item => ({
            name: item.name,
            value: item.value
        })));

        return prepared.length;
    });
}

function remove(name) {
    return execute(async () => {
        ensureReady();

        name = validateName(name);

        const deleted = await Variable.destroy({
            where: { name }
        });

        restore(name);

        return deleted > 0;
    });
}

function removeMany(names) {
    return execute(async () => {
        ensureReady();

        if (!Array.isArray(names) || !names.length) {
            throw new Error('Provide an array of variable names');
        }

        const validated = [...new Set(names.map(validateName))];
        const deleted = await database.transaction(async transaction => {
            return Variable.destroy({
                where: {
                    name: validated
                },
                transaction
            });
        });
        for (const name of validated) {
            restore(name);
        }

        return deleted;
    });
}

function get(name) {
    name = String(name || '').trim().toUpperCase();
    if (cache.has(name)) {
        return cache.get(name);
    }

    return config[name];
}

function has(name) {
    name = String(name || '').trim().toUpperCase();
    return cache.has(name) ||
        Object.prototype.hasOwnProperty.call(config, name);
}

function all() {
    return Object.fromEntries(cache);
}

function count() {
    return cache.size;
}

function reload() {
    return execute(async () => {
        ensureReady();
        return reloadInternal();
    });
}

function reset(name) {
    return remove(name);
}

function resetAll() {
    return execute(async () => {
        ensureReady();

        const names = Array.from(cache.keys());

        await database.transaction(async transaction => {
            await Variable.destroy({
                where: {},
                transaction
            });
        });

        for (const name of names) {
            restore(name);
        }

        events.emit('reset');

        return names.length;
    });
}

async function exportVariables() {
    ensureReady();

    const rows = await Variable.findAll({
        order: [['name', 'ASC']]
    });

    const result = {};

    for (const row of rows) {
        result[row.name] = decode(row.value);
    }

    return {
        application: 'Ragnar MD',
        version: 1,
        exportedAt: new Date().toISOString(),
        variables: result
    };
}

function importVariables(data, options = {}) {
    return execute(async () => {
        ensureReady();
        const variables = data && data.variables
            ? data.variables
            : data;

        if (
            !variables ||
            typeof variables !== 'object' ||
            Array.isArray(variables)
        ) {
            throw new Error('Invalid variable backup');
        }

        const entries = Object.entries(variables);
        if (!entries.length) {
            throw new Error('Backup contains no variables');
        }

        const prepared = entries.map(([key, value]) => {
            const name = validateName(key);

            validateValue(value);

            return {
                name,
                value,
                serialized: encode(value),
                type: getType(value)
            };
        });

        await database.transaction(async transaction => {
            if (options.replace) {
                await Variable.destroy({
                    where: {},
                    transaction
                });
            }

            for (const item of prepared) {
                await Variable.upsert({
                    name: item.name,
                    value: item.serialized,
                    type: item.type
                }, { transaction });
            }
        });

        if (options.replace) {
            for (const name of cache.keys()) {
                if (!prepared.some(item => item.name === name)) {
                    defaults.restore(name);
                }
            }

            cache.clear();
        }

        for (const item of prepared) {
            apply(item.name, item.value);
        }

        events.emit('import', prepared.length);
        return prepared.length;
    });
}

function on(event, callback) {
    events.on(event, callback);
    return api;
}

function once(event, callback) {
    events.once(event, callback);
    return api;
}

function off(event, callback) {
    events.off(event, callback);
    return api;
}

function getDefaults() {
    return defaults.all();
}

const api = {
    init,
    set,
    setMany,
    delete: remove,
    deleteMany: removeMany,
    get,
    has,
    all,
    count,
    reload,
    reset,
    resetAll,
    export: exportVariables,
    import: importVariables,
    getDefaults,
    on,
    once,
    off,
    events,
    parse: parseInput,
    serialize: encode,
    deserialize: decode,
    getType,
    isReady: () => initialized
};

module.exports = api;
