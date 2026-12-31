module.exports = (sequelize, DataTypes) => {
    const site = { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true };

    return sequelize.define('AutoDownload', {
        jid: {
            type: DataTypes.STRING,
            primaryKey: true
        },
        name: {
            type: DataTypes.STRING,
            allowNull: true
        },
        enabled: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false
        },
        downloads: {
            type: DataTypes.INTEGER,
            allowNull: false,
            defaultValue: 0
        },
        facebook: site,
        instagram: site,
        pinterest: site,
        twitter: site
    }, {
        tableName: 'auto_downloads',
        timestamps: true
    });
};
