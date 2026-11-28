const crypto = require('crypto');
const WebP = require('node-webpmux');

const {
    proto,
    prepareWAMessageMedia
} = require('@whiskeysockets/baileys');

class SoundSticker {
    constructor(conn) {
        this.conn = conn;
        this.proto = proto;
        this.installCodec();
    }

    installCodec() {
        const Message = proto.Message;
        const Sticker = Message.StickerMessage;

        if (Message.__soundStickerPatched) return;
        const stickerEncode = Sticker.encode;
        Sticker.encode = function (message, writer) {
            const audio = message?.audioMessage;
            if (audio) delete message.audioMessage;
            const result = stickerEncode.call(this, message, writer);
            if (audio) {
                message.audioMessage = audio;
                Message.AudioMessage.encode(
                    audio,
                    result.uint32(210).fork()
                ).ldelim();
            }

            return result;
        };

        const stickerFromObject = Sticker.fromObject;

        Sticker.fromObject = function (object) {
            const result = stickerFromObject.call(this, object);

            if (object?.audioMessage) {
                result.audioMessage = Message.AudioMessage.fromObject(
                    object.audioMessage
                );
            }

            return result;
        };

        const messageEncode = Message.encode;

        Message.encode = function (message, writer) {
            const wrapper = message?.audioStickerMessage;

            if (wrapper) {
                delete message.stickerMessage;
                delete message.audioStickerMessage;
            }

            const result = messageEncode.call(this, message, writer);
            if (wrapper) {
                message.audioStickerMessage = wrapper;

                Message.FutureProofMessage.encode(
                    wrapper,
                    result.uint32(1074).fork()
                ).ldelim();
            }

            return result;
        };

        const messageFromObject = Message.fromObject;

        Message.fromObject = function (object) {
            const result = messageFromObject.call(this, object);
            if (object?.audioStickerMessage) {
                result.audioStickerMessage =
                    Message.FutureProofMessage.fromObject(
                        object.audioStickerMessage
                    );
            }

            return result;
        };

        Message.__soundStickerPatched = true;
    }

    createExif(audio, emoji = '🔊', pack = 'Ragnar', author = 'Diegoson') {
        const metadata = {
            'sticker-pack-id': `ragnar.${crypto.randomBytes(6).toString('hex')}`,
            'sticker-pack-name': pack,
            'sticker-pack-publisher': author,
            emojis: [emoji],
            'sound-sha256': crypto
                .createHash('sha256')
                .update(audio)
                .digest('base64')
        };

        const json = Buffer.from(JSON.stringify(metadata));
        const header = Buffer.from([
            0x49, 0x49, 0x2a, 0x00,
            0x08, 0x00, 0x00, 0x00,
            0x01, 0x00, 0x41, 0x57,
            0x07, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x16, 0x00,
            0x00, 0x00
        ]);

        const exif = Buffer.concat([header, json]);
        exif.writeUIntLE(json.length, 14, 4);
        return exif;
    }

    async send(jid, options = {}) {
        const {
            sticker,
            audio,
            emoji = '🔊',
            pack = 'Ragnar',
            author = 'Diegoson',
            animated = true
        } = options
        if (!Buffer.isBuffer(sticker) || !Buffer.isBuffer(audio)) {
            throw new Error('Sticker and audio must be Buffers');
        }

        if (!this.conn?.waUploadToServer) {
            throw new Error('Invalid Baileys connection');
        }

        if (sticker.length > 950 * 1024 || audio.length > 950 * 1024) {
            throw new Error('Sticker or audio exceeds the 950 KB limit');
        }

        const image = new WebP.Image();
        await image.load(sticker);
        image.exif = this.createExif(audio, emoji, pack, author);
        const stickerBuffer = await image.save(null);
        const audioMedia = await prepareWAMessageMedia(
            {
                audio,
                mimetype: 'audio/ogg; codecs=opus',
                ptt: false
            },
            { upload: this.conn.waUploadToServer }
        );

        const stickerMedia = await prepareWAMessageMedia(
            {
                sticker: stickerBuffer,
                isAnimated: animated
            },
            { upload: this.conn.waUploadToServer }
        );

        stickerMedia.stickerMessage.isAnimated = Boolean(animated);
        stickerMedia.stickerMessage.audioMessage =
            audioMedia.audioMessage;
        const message = {
            audioStickerMessage: {
                message: stickerMedia
            },
            messageContextInfo: {
                messageSecret: crypto.randomBytes(32)
            }
        };

        return this.conn.relayMessage(jid, message, {});
    }
}

module.exports = SoundSticker;              
