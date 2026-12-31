const warns = new Map();
let database = null;

const key = (chat, user) => `${chat}:${user}`;

module.exports = {
    init(db) {
        database = db;
    },

    get(chat, user) {
        return warns.get(key(chat, user)) || [];
    },

    add(chat, user, reason = 'No reason') {
        const list = [...this.get(chat, user), { reason, at: Date.now() }];
        warns.set(key(chat, user), list);
        return list.length;
    },

    reset(chat, user) {
        warns.delete(key(chat, user));
    },

    get database() {
        return database;
    }
};
