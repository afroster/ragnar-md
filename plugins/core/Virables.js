module.exports = (sequelize, DataTypes) => {
    return sequelize.define('Variable', {
        name: {
            type: DataTypes.STRING(128),
            primaryKey: true,
            allowNull: false,
            unique: true
        },

        value: {
            type: DataTypes.TEXT,
            allowNull: false
        },

        type: {
            type: DataTypes.STRING(20),
            allowNull: false,
            defaultValue: 'string'
        },

        description: {
            type: DataTypes.TEXT,
            allowNull: true
        }
    }, {
        tableName: 'variables',
        timestamps: true,
        indexes: [
            {
                unique: true,
                fields: ['name']
            }
        ]
    });
};
