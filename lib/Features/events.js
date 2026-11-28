const EventEmitter = require('events');

class BotEvents extends EventEmitter {
    constructor() {
        super();

        this.database = null;
        this.conn = null;
        this.logger = null;
    }

    emitEvent(event, ...args) {
        return this.emit(event, ...args);
    }

    onEvent(event, callback) {
        this.on(event, callback);
        return this;
    }

    onceEvent(event, callback) {
        this.once(event, callback);
        return this;
    }
}

module.exports = BotEvents;
