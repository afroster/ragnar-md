
const { Module } = require('../lib/plugins');
const variables = require('./core/variables');
const config = require('../config');
const { format } = require('./core/parser');

Module({
    command: 'setvar',
    package: 'owner',
    description: 'Set a runtime variable',
    owner: true
})(async (message, match) => {
    const input = String(match || '').trim();
    const separator = input.indexOf(' ');
    if (separator === -1) return message.send('setvar NAME/Key');  
    const name = input.slice(0, separator).trim();
    const value = input.slice(separator + 1).trim();
    try { const result = await variables.set(name, value);
        return message.send(
            `${name.toUpperCase()} updated successfully\n` +
            `Type: ${variables.getType(result)}\n` +
            `Value: ${format(result)}`
        );
    } catch (error) {
        return message.send(error.message);
    }
});

Module({
    command: 'delvar',
    package: 'owner',
    description: 'Delete a runtime variable',
    owner: true
})(async (message, match) => {
    const name = String(match || '').trim();
    if (!name) {lreturn message.send('delvar NAME');
    }try {
        const deleted = await variables.delete(name);
        return message.send(
            deleted
                ? `${name.toUpperCase()} deleted successfully. Default restored if available`
                : `${name.toUpperCase()} was not found`
        );
    } catch (error) {
        return message.send(error.message);
    }
});

Module({
    command: 'getvar',
    package: 'owner',
    description: 'Get a runtime variable',
    owner: true
})(async (message, match) => {
    const name = String(match || '').trim().toUpperCase();
    if (!name) return message.send('getvar NAME');
    if (!variables.has(name)) return message.send(`${name} does not exist`);
    const value = variables.get(name);
    return message.send(
        `${name}\nType: ${variables.getType(value)}\nValue: ${format(value)}`
    );
});

Module({
    command: 'vars',
    package: 'owner',
    description: 'List runtime variables',
    owner: true
})(async (message) => {
    const entries = Object.entries(variables.all());
    if (!entries.length) return message.send('No runtime variables configured');
    const output = entries.map(([name, value]) =>
        `${name} (${variables.getType(value)}): ${format(value)}`
    );
    return message.send(output.join('\n\n'));
});

Module({
    command: 'resetvar',
    package: 'owner',
    description: 'Reset runtime variables',
    owner: true
})(async (message) => {
    try { const count = await variables.resetAll();
        return message.send(`${count} variables reseted`);
    } catch (error) {
        return message.send(error.message);
    }
});
