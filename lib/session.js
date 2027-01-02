const fs = require('fs');
var path = require('path');
const axios = require('axios');
const config = require('../config');

async function SessionCode(session, fd) {
    try {
        if (!session || !session.startsWith("xastral"))
            throw new Error("Invalid SESSION_ID format");
        const x = session.split("~")[1];
        if (!x) throw new Error("Invalid SESSION_ID format");
        const tk = config.HASTEBIN || process.env.HASTEBIN;
        const ctx = `https://hastebin.com/raw/${x}`;
        const con = {
            method: 'get',
            url: ctx,
            headers: { 'Authorization': `Bearer ${tk}` }
        };

        const res = await axios(con);
        const content = typeof res.data === 'string'
            ? res.data
            : res.data?.content;
        if (!content) throw new Error("Session data missing");
        if (!fs.existsSync(fd)) fs.mkdirSync(fd, { recursive: true });
        const n = path.join(fd, "creds.json");
        const ss = typeof content === "string"
            ? content
            : JSON.stringify(content);

        fs.writeFileSync(n, ss);
        console.log("✅ connected");
        return true;
    } catch (error) {
        throw error;
    }
}
module.exports = { SessionCode };
