var {Module} = require('../lib');

Module({
    on: "text"
}) (async (message) => {
        if (message.body.toLowerCase() === "hey") {
            await message.send("_Hey there_");
        }
    });
