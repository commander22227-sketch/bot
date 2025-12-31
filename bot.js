const TelegramBot = require('node-telegram-bot-api');

// Bot tokeningiz
const token = '8451804558:AAF3Uabx9-J2yO8OzP31U3AIqcDcDHqnN7c';

// Botni yaratish
const bot = new TelegramBot(token, { polling: true });

// Ma'lumotlarni saqlash uchun ob'ektlar (Oddiyroq bo'lishi uchun xotirada saqlanadi)
const db = {
    users: {} 
};

// Asosiy menyu klaviaturasi
const mainMenu = {
    reply_markup: {
        keyboard: [
            ['Yangi kanal qo\'shish', 'Mening kanallarim'],
            ['Post yuborish']
        ],
        resize_keyboard: true
    }
};

// /start komandasi
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    if (!db.users[chatId]) {
        db.users[chatId] = { channels: [], state: null, tempPost: {} };
    }
    bot.sendMessage(chatId, "Assalomu alaykum! Kiber Post Botga xush kelibsiz.", mainMenu);
});

// Xabarlarni qayta ishlash
bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;

    if (!db.users[chatId]) {
        db.users[chatId] = { channels: [], state: null, tempPost: {} };
    }

    const user = db.users[chatId];

    // Menyularni tekshirish
    if (text === 'Yangi kanal qo\'shish') {
        user.state = 'WAITING_CHANNEL_ID';
        bot.sendMessage(chatId, "Kanalingiz ID sini yoki @username sini yuboring.\n(Eslatma: Bot kanalda admin bo'lishi kerak)");
        return;
    }

    if (text === 'Mening kanallarim') {
        if (user.channels.length === 0) {
            bot.sendMessage(chatId, "Siz hali kanal qo'shmagansiz.");
        } else {
            let list = "Sizning kanallaringiz:\n";
            user.channels.forEach((ch, index) => {
                list += `${index + 1}. ${ch}\n`;
            });
            bot.sendMessage(chatId, list);
        }
        return;
    }

    if (text === 'Post yuborish') {
        if (user.channels.length === 0) {
            user.state = 'WAITING_CHANNEL_ID';
            bot.sendMessage(chatId, "Avval kanal qo'shishingiz kerak! Kanal @username sini yuboring:");
        } else {
            const buttons = user.channels.map(ch => [{ text: ch, callback_data: `select_ch:${ch}` }]);
            bot.sendMessage(chatId, "Qaysi kanalga yubormoqchisiz?", {
                reply_markup: { inline_keyboard: buttons }
            });
        }
        return;
    }

    // State bo'yicha ishlash
    if (user.state === 'WAITING_CHANNEL_ID') {
        if (text && (text.startsWith('@') || !isNaN(text))) {
            user.channels.push(text);
            user.state = null;
            bot.sendMessage(chatId, `Kanal ${text} muvaffaqiyatli qo'shildi!`, mainMenu);
        } else {
            bot.sendMessage(chatId, "Xato! To'g'ri kanal @username sini yuboring.");
        }
    } else if (user.state === 'WAITING_POST_CONTENT') {
        user.tempPost.content = msg; // Rasm yoki tekstni saqlaymiz
        user.state = 'ASK_INLINE_BUTTON';
        bot.sendMessage(chatId, "Postga inline tugma qo'shilsinmi?", {
            reply_markup: {
                inline_keyboard: [
                    [{ text: "Ha", callback_data: "btn_yes" }, { text: "Yo'q", callback_data: "btn_no" }]
                ]
            }
        });
    } else if (user.state === 'WAITING_BTN_NAME') {
        user.tempPost.btnName = text;
        user.state = 'WAITING_BTN_URL';
        bot.sendMessage(chatId, "Tugma uchun URL (havola) yuboring:");
    } else if (user.state === 'WAITING_BTN_URL') {
        if (text.startsWith('http')) {
            user.tempPost.btnUrl = text;
            user.state = 'CONFIRM_POST';
            showPreview(chatId);
        } else {
            bot.sendMessage(chatId, "Xato! Link 'http' bilan boshlanishi kerak.");
        }
    }
});

// Inline tugmalar bosilganda
bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const data = query.data;
    const user = db.users[chatId];

    if (data.startsWith('select_ch:')) {
        user.tempPost.targetChannel = data.split(':')[1];
        user.state = 'WAITING_POST_CONTENT';
        bot.sendMessage(chatId, "Postni yuboring (Rasm + matn, matnni o'zi yoki rasmni o'zi):");
    }

    if (data === 'btn_yes') {
        user.state = 'WAITING_BTN_NAME';
        bot.sendMessage(chatId, "Tugma nomini kiriting:");
    }

    if (data === 'btn_no') {
        user.tempPost.btnName = null;
        user.state = 'CONFIRM_POST';
        showPreview(chatId);
    }

    if (data === 'send_post') {
        const post = user.tempPost;
        const options = {};
        if (post.btnName) {
            options.reply_markup = {
                inline_keyboard: [[{ text: post.btnName, url: post.btnUrl }]]
            };
        }

        try {
            if (post.content.photo) {
                const photoId = post.content.photo[post.content.photo.length - 1].file_id;
                await bot.sendPhoto(post.targetChannel, photoId, { caption: post.content.caption, ...options });
            } else {
                await bot.sendMessage(post.targetChannel, post.content.text, options);
            }
            bot.sendMessage(chatId, "✅ Post kanalga muvaffaqiyatli yuborildi!", mainMenu);
            user.state = null;
            user.tempPost = {};
        } catch (e) {
            bot.sendMessage(chatId, "Xatolik: Bot ushbu kanalda admin ekanligini va kanal nomi to'g'riligini tekshiring.");
        }
    }

    if (data === 'cancel_post') {
        user.state = null;
        user.tempPost = {};
        bot.sendMessage(chatId, "Bekor qilindi.", mainMenu);
    }
});

// Preview ko'rsatish funksiyasi
async function showPreview(chatId) {
    const user = db.users[chatId];
    const post = user.tempPost;
    const options = {};

    if (post.btnName) {
        options.reply_markup = {
            inline_keyboard: [[{ text: post.btnName, url: post.btnUrl }]]
        };
    }

    await bot.sendMessage(chatId, "Mana posti ko'rinishi:");
    
    if (post.content.photo) {
        const photoId = post.content.photo[post.content.photo.length - 1].file_id;
        await bot.sendPhoto(chatId, photoId, { caption: post.content.caption, ...options });
    } else {
        await bot.sendMessage(chatId, post.content.text, options);
    }

    bot.sendMessage(chatId, "Post kanalga joylansinmi?", {
        reply_markup: {
            inline_keyboard: [
                [{ text: "✅ Ha, yuborilsin", callback_data: "send_post" }],
                [{ text: "❌ Yo'q, bekor qilish", callback_data: "cancel_post" }]
            ]
        }
    });
}

console.log("Bot ishga tushdi..."); 