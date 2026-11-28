module.exports = (sequelize, DataTypes) => {
    const Group = sequelize.define('Group', {
        jid: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true,
            validate: {
                notEmpty: true
            }
        },

        name: {
            type: DataTypes.STRING,
            defaultValue: 'Unknown Group'
        },

        isAnnounce: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },

        isLocked: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },

        welcome: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },

        goodbye: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },

        antiLink: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },

        antiSpam: {
            type: DataTypes.BOOLEAN,
            defaultValue: false
        },

        data: {
            type: DataTypes.TEXT,
            defaultValue: '{}'
        }
    }, {
        tableName: 'groups',
        timestamps: true
    });

    Group.prototype.getData = function () {
        try {
            return JSON.parse(this.data || '{}');
        } catch {
            return {};
        }
    };

    Group.prototype.setData = async function (key, value) {
        const data = this.getData();

        data[key] = value;
        this.data = JSON.stringify(data);
        return this.save();
    };

    Group.prototype.deleteData = async function (key) {
        const data = this.getData();
        delete data[key];
        this.data = JSON.stringify(data);

        return this.save();
    };

    Group.prototype.toggle = async function (setting) {
        const allowed = [
            'isAnnounce',
            'isLocked',
            'welcome',
            'goodbye',
            'antiLink',
            'antiSpam'
        ];

        if (!allowed.includes(setting)) {
            throw new Error(`Invalid group setting: ${setting}`);
        }

        this[setting] = !this[setting];
        await this.save();
        return this[setting];
    };

    Group.prototype.toJSON = function () {
        const values = { ...this.get() }; 
        delete values.data;
        return values;
    };

    Group.findOrCreateGroup = async function (jid, name = 'Unknown Group') {
        const [group, created] = await this.findOrCreate({
            where: { jid },
            defaults: { jid, name }
        });

        if (!created && name !== 'Unknown Group' && group.name !== name) {
            group.name = name;
            await group.save();
        }

        return group;
    };

    Group.findEnabled = function (setting) {
        const allowed = [
            'isAnnounce',
            'isLocked',
            'welcome',
            'goodbye',
            'antiLink',
            'antiSpam'
        ];

        if (!allowed.includes(setting)) {
            throw new Error(`Invalid group setting: ${setting}`);
        }

        return this.findAll({
            where: { [setting]: true }
        });
    };

    return Group;
};
