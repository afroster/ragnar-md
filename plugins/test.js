var {Module, lang} = require('../lib');
const text = lang.plugins.test;

Module({
    on: "text"
}) (async (message) => {
        if (message.body.toLowerCase() === "hey") {
            await message.send(text.greeting);
        }
    });
