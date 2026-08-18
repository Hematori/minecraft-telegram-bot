const { Telegraf, Markup } = require('telegraf');
const { 
    createBot, getBot, stopBot, sendServerCommand, getBotStatus, 
    getInventory, getArmorSlots, tossItemBySlot, bringItemBySlot, equipItemBySlot, useItemBySlot 
} = require('./bot');

const telegramToken = '8891879609:AAHyYNU_8ROMnE41BOcfoDpHLsIx8aqEOEk';
const tg = new Telegraf(telegramToken);

const helpText = `
🤖 **دليل أوامر بوت ماينكرافت وتيليجرام المتطور:**

[ 🎛️ لوحة التحكم والإدارة ]
- /panel : فتح لوحة التحكم السريعة بالأزرار التفاعلية.
- /startbot : تشغيل بوت الماينكرافت وإدخاله السيرفر.
- /stopbot : إيقاف البوت وفصله تماماً.
- /status : عرض حالة البوت التفصيلية (الصحة، الجوع، الإحداثيات، والشاردز).
- /nearby : عرض اللاعبين القريبين من البوت ومسافاتهم.
- /stopmove : إيقاف حركة البوت والتتبع فوراً.

[ 🎒 إدارة المخزون والدروع ]
- /items : عرض حقيبة البوت والتحكم الكامل بالأغراض (رمي، جلب، حمل، استخدام).
- /armor : عرض الدروع الحالية وإمكانية رميها عند التلف.

[ 💬 الدردشة والتواصل ]
- /chat [النص] : إرسال رسالة في الشات العام داخل السيرفر باسم البوت.

[ 🚀 أوامر السيرفر السريعة ]
- /spawn : العودة للسباون.
- /home : الانتقال للبيت الأساسي (/home 1).
- /tpaccept : قبول آخر طلب انتقال (Tpa).
- /tpa [اسم اللاعب] : إرسال طلب انتقال للاعب محدد.

[ 🕹️ أوامر الشات الداخلي (اكتبها في ماينكرافت بعد اسم البوت Adlya) ]
- \`Adlya اخرج\` أو \`مع السلامة\` : خروج البوت من السيرفر.
- \`Adlya توقفي\` : إيقاف التتبع والحركة.
- \`Adlya اتبعيني\` : بدء تتبعك باستمرار.
- \`Adlya بيت\` : الانتقال للبيت.
`;

// دالة لتوليد أشرطة التقدم البصرية
function getProgressBar(current, max = 20) {
    const filledCount = Math.round((current / max) * 10);
    const emptyCount = 10 - filledCount;
    return '█'.repeat(filledCount) + '░'.repeat(emptyCount);
}

tg.start((ctx) => {
    ctx.reply(helpText, { parse_mode: 'Markdown' });
});

tg.command(['help', 'mused', 'مساعد'], (ctx) => {
    ctx.reply(helpText, { parse_mode: 'Markdown' });
});

// أمر لوحة التحكم السريعة
tg.command('panel', (ctx) => {
    ctx.reply('🎛️ **لوحة تحكم بوت الماينكرافت:**\nاختر الإجراء السريع المطلوب:', {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
            [Markup.button.callback('📊 الحالة', 'panel_status'), Markup.button.callback('🎒 الحقيبة', 'panel_items')],
            [Markup.button.callback('🛡️ الدروع', 'panel_armor'), Markup.button.callback('👥 القريبين', 'panel_nearby')],
            [Markup.button.callback('🚀 السباون', 'panel_spawn'), Markup.button.callback('🏠 البيت', 'panel_home')],
            [Markup.button.callback('🛑 إيقاف الحركة', 'panel_stopmove'), Markup.button.callback('❌ إيقاف البوت', 'panel_stopbot')]
        ])
    });
});

tg.command('startbot', (ctx) => {
    createBot(ctx);
});

tg.command('stopbot', (ctx) => {
    const bot = getBot();
    if (!bot) {
        return ctx.reply('❌ البوت ليس مشغلاً أساساً!');
    }
    stopBot();
    ctx.reply('🛑 تم إيقاف بوت الماينكرافت وفصله عن السيرفر.');
});

// إيقاف حركة البوت من تيليجرام
tg.command('stopmove', (ctx) => {
    const bot = getBot();
    if (!bot) return ctx.reply('❌ البوت غير متصل.');
    if (bot.pathfinder) bot.pathfinder.stop();
    bot.clearControlStates();
    ctx.reply('🛑 تم إيقاف حركة البوت وتتبعه فوراً.');
});

// عرض اللاعبين القريبين
tg.command('nearby', (ctx) => {
    const bot = getBot();
    if (!bot || !bot.entity) return ctx.reply('❌ البوت غير متصل بالسيرفر.');

    let found = [];
    for (const player of Object.values(bot.players)) {
        if (player.username !== bot.username && player.entity) {
            const dist = Math.round(bot.entity.position.distanceTo(player.entity.position));
            found.push(`- **${player.username}** (على بعد ${dist} بلوكة)`);
        }
    }

    if (found.length === 0) {
        return ctx.reply('👥 لا يوجد أي لاعبين قريبين في نطاق رؤية البوت.');
    }

    ctx.reply(`👥 **اللاعبون القريبون من البوت:**\n\n${found.join('\n')}`, { parse_mode: 'Markdown' });
});

tg.command('chat', (ctx) => {
    const bot = getBot();
    if (!bot) {
        return ctx.reply('❌ البوت ليس مشغلاً!');
    }
    const text = ctx.message.text.replace('/chat', '').trim();
    if (!text) {
        return ctx.reply('⚠️ الرجاء كتابة نص بعد الأمر.');
    }
    bot.chat(text);
    ctx.reply(`💬 تم الإرسال في الشات: *${text}*`, { parse_mode: 'Markdown' });
});

tg.command('status', (ctx) => {
    const status = getBotStatus();
    if (!status.online) {
        return ctx.reply('🔴 بوت الماينكرافت متوقف حالياً.');
    }
    const pos = status.position ? `X: ${status.position.x}, Y: ${status.position.y}, Z: ${status.position.z}` : 'غير متوفرة';
    const healthBar = getProgressBar(status.health, 20);
    const foodBar = getProgressBar(status.food, 20);

    const msg = `
📊 **حالة بوت الماينكرافت (Adlya):**
- 🟢 الحالة: **متصل ويعمل**
- ❤️ الصحة: \`${status.health}/20\` [${healthBar}]
- 🍗 الجوع: \`${status.food}/20\` [${foodBar}]
- 💎 الشاردز: \`${status.shards}\`
- 📍 الإحداثيات: \`${pos}\`
    `;
    
    ctx.reply(msg, {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
            [Markup.button.callback('🔄 تحديث الحالة', 'refresh_status')]
        ])
    });
});

// أزرار لوحة التحكم التفاعلية
tg.action('panel_status', async (ctx) => {
    await ctx.answerCbQuery();
    const status = getBotStatus();
    if (!status.online) return ctx.editMessageText('🔴 بوت الماينكرافت متوقف حالياً.');
    const pos = status.position ? `X: ${status.position.x}, Y: ${status.position.y}, Z: ${status.position.z}` : 'غير متوفرة';
    ctx.editMessageText(`📊 **الحالة الحالية:**\n- الصحة: ${status.health}/20\n- الجوع: ${status.food}/20\n- الشاردز: ${status.shards}\n- الإحداثيات: ${pos}`, {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([[Markup.button.callback('🔙 رجوع للوحة التحكم', 'panel_back')]])
    });
});

tg.action('panel_items', async (ctx) => {
    await ctx.answerCbQuery();
    const bot = getBot();
    if (!bot) return ctx.editMessageText('❌ البوت غير متصل.');
    const items = getInventory();
    if (items.length === 0) return ctx.editMessageText('📦 حقيبة البوت فارغة.', Markup.inlineKeyboard([[Markup.button.callback('🔙 رجوع للوحة التحكم', 'panel_back')]]));
    const buttons = items.slice(0, 10).map((item) => [Markup.button.callback(`📦 ${item.name} (${item.count})`, `item_slot_${item.slot}`)]);
    buttons.push([Markup.button.callback('🔙 رجوع للوحة التحكم', 'panel_back')]);
    ctx.editMessageText('📦 **أغراض حقيبة البوت:**', Markup.inlineKeyboard(buttons));
});

tg.action('panel_armor', async (ctx) => {
    await ctx.answerCbQuery();
    const bot = getBot();
    if (!bot) return ctx.editMessageText('❌ البوت غير متصل.');
    const armor = getArmorSlots();
    const buttons = [];
    if (armor.helmet) buttons.push([Markup.button.callback(`🛡️ خوذة: ${armor.helmet.name}`, `armor_toss_5`)]);
    if (armor.chestplate) buttons.push([Markup.button.callback(`🛡️ صدر: ${armor.chestplate.name}`, `armor_toss_6`)]);
    if (armor.leggings) buttons.push([Markup.button.callback(`🛡️ بنطال: ${armor.leggings.name}`, `armor_toss_7`)]);
    if (armor.boots) buttons.push([Markup.button.callback(`🛡️ حذاء: ${armor.boots.name}`, `armor_toss_8`)]);
    buttons.push([Markup.button.callback('🔙 رجوع للوحة التحكم', 'panel_back')]);
    if (buttons.length === 1) return ctx.editMessageText('🛡️ البوت لا يرتدي أي دروع.', Markup.inlineKeyboard(buttons));
    ctx.editMessageText('🛡️ **اختر الدرع لرميه:**', Markup.inlineKeyboard(buttons));
});

tg.action('panel_nearby', async (ctx) => {
    await ctx.answerCbQuery();
    const bot = getBot();
    if (!bot || !bot.entity) return ctx.editMessageText('❌ البوت غير متصل.');
    let found = [];
    for (const p of Object.values(bot.players)) {
        if (p.username !== bot.username && p.entity) {
            const dist = Math.round(bot.entity.position.distanceTo(p.entity.position));
            found.push(`- ${p.username} (${dist} بلوكة)`);
        }
    }
    const text = found.length > 0 ? `👥 **القريبون:**\n${found.join('\n')}` : '👥 لا توجد لاعبين قريبين.';
    ctx.editMessageText(text, Markup.inlineKeyboard([[Markup.button.callback('🔙 رجوع للوحة التحكم', 'panel_back')]]));
});

tg.action('panel_spawn', async (ctx) => {
    await ctx.answerCbQuery();
    const bot = getBot();
    if (!bot) return ctx.editMessageText('❌ البوت غير متصل.');
    await sendServerCommand('/spawn');
    ctx.editMessageText('🚀 تم إرسال أمر /spawn بنجاح!', Markup.inlineKeyboard([[Markup.button.callback('🔙 رجوع للوحة التحكم', 'panel_back')]]));
});

tg.action('panel_home', async (ctx) => {
    await ctx.answerCbQuery();
    const bot = getBot();
    if (!bot) return ctx.editMessageText('❌ البوت غير متصل.');
    await sendServerCommand('/home 1');
    ctx.editMessageText('🏠 تم إرسال أمر /home 1 بنجاح!', Markup.inlineKeyboard([[Markup.button.callback('🔙 رجوع للوحة التحكم', 'panel_back')]]));
});

tg.action('panel_stopmove', async (ctx) => {
    await ctx.answerCbQuery();
    const bot = getBot();
    if (!bot) return ctx.editMessageText('❌ البوت غير متصل.');
    if (bot.pathfinder) bot.pathfinder.stop();
    bot.clearControlStates();
    ctx.editMessageText('🛑 تم إيقاف حركة البوت بنجاح.', Markup.inlineKeyboard([[Markup.button.callback('🔙 رجوع للوحة التحكم', 'panel_back')]]));
});

tg.action('panel_stopbot', async (ctx) => {
    await ctx.answerCbQuery();
    const bot = getBot();
    if (!bot) return ctx.editMessageText('❌ البوت متوقف أساساً.');
    stopBot();
    ctx.editMessageText('🛑 تم إيقاف وفصل بوت الماينكرافت تماماً.');
});

tg.action('panel_back', (ctx) => {
    ctx.editMessageText('🎛️ **لوحة تحكم بوت الماينكرافت:**\nاختر الإجراء السريع المطلوب:', {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([
            [Markup.button.callback('📊 الحالة', 'panel_status'), Markup.button.callback('🎒 الحقيبة', 'panel_items')],
            [Markup.button.callback('🛡️ الدروع', 'panel_armor'), Markup.button.callback('👥 القريبين', 'panel_nearby')],
            [Markup.button.callback('🚀 السباون', 'panel_spawn'), Markup.button.callback('🏠 البيت', 'panel_home')],
            [Markup.button.callback('🛑 إيقاف الحركة', 'panel_stopmove'), Markup.button.callback('❌ إيقاف البوت', 'panel_stopbot')]
        ])
    });
});

tg.action('refresh_status', async (ctx) => {
    await ctx.answerCbQuery('تم التحديث!');
    const status = getBotStatus();
    if (!status.online) return ctx.editMessageText('🔴 بوت الماينكرافت متوقف حالياً.');
    const pos = status.position ? `X: ${status.position.x}, Y: ${status.position.y}, Z: ${status.position.z}` : 'غير متوفرة';
    const healthBar = getProgressBar(status.health, 20);
    const foodBar = getProgressBar(status.food, 20);
    
    ctx.editMessageText(`📊 **حالة بوت الماينكرافت (Adlya):**\n- 🟢 الحالة: **متصل ويعمل**\n- ❤️ الصحة: \`${status.health}/20\` [${healthBar}]\n- 🍗 الجوع: \`${status.food}/20\` [${foodBar}]\n- 💎 الشاردز: \`${status.shards}\`\n- 📍 الإحداثيات: \`${pos}\``, {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard([[Markup.button.callback('🔄 تحديث الحالة', 'refresh_status')]])
    });
});

tg.command('items', (ctx) => {
    const bot = getBot();
    if (!bot) {
        return ctx.reply('❌ بوت الماينكرافت غير متصل!');
    }

    const items = getInventory();
    if (items.length === 0) {
        return ctx.reply('📦 حقيبة البوت فارغة تماماً.');
    }

    const buttons = items.map((item) => {
        return [Markup.button.callback(`📦 ${item.name} (${item.count}) [خانة ${item.slot}]`, `item_slot_${item.slot}`)];
    });

    ctx.reply('📦 اختر الغرض المحدد الذي تريد التحكم به:', Markup.inlineKeyboard(buttons));
});

tg.command('armor', (ctx) => {
    const bot = getBot();
    if (!bot) {
        return ctx.reply('❌ بوت الماينكرافت غير متصل!');
    }

    const armor = getArmorSlots();
    const buttons = [];

    if (armor.helmet) buttons.push([Markup.button.callback(`🛡️ خوذة: ${armor.helmet.name} [خانة 5]`, `armor_toss_5`)]);
    if (armor.chestplate) buttons.push([Markup.button.callback(`🛡️ درع الصدر: ${armor.chestplate.name} [خانة 6]`, `armor_toss_6`)]);
    if (armor.leggings) buttons.push([Markup.button.callback(`🛡️ بنطال: ${armor.leggings.name} [خانة 7]`, `armor_toss_7`)]);
    if (armor.boots) buttons.push([Markup.button.callback(`🛡️ حذاء: ${armor.boots.name} [خانة 8]`, `armor_toss_8`)]);

    if (buttons.length === 0) {
        return ctx.reply('🛡️ البوت لا يرتدي أي دروع حالياً.');
    }

    ctx.reply('🛡️ **اختر الدرع الذي تريد رميه:**', {
        parse_mode: 'Markdown',
        ...Markup.inlineKeyboard(buttons)
    });
});

tg.action(/^armor_toss_(\d+)$/, async (ctx) => {
    const slot = parseInt(ctx.match[1]);
    await ctx.answerCbQuery();

    const bot = getBot();
    if (!bot) return ctx.editMessageText('❌ البوت غير متصل.');

    const item = bot.inventory.slots[slot];
    if (!item) return ctx.editMessageText('❌ لا يوجد درع في هذه الخانة.');

    const success = await tossItemBySlot(slot);
    if (success) {
        ctx.editMessageText(`🗑️ تم رمي الدرع (${item.name}) بنجاح!`);
    } else {
        ctx.editMessageText(`❌ فشل في رمي الدرع.`);
    }
});

tg.action(/^item_slot_(\d+)$/, async (ctx) => {
    const slot = ctx.match[1];
    await ctx.answerCbQuery();
    
    const bot = getBot();
    if (!bot || !bot.inventory.slots[slot]) {
        return ctx.editMessageText('❌ عذراً، هذا الغرض لم يعد موجوداً في الخانة المحددة.');
    }
    
    const item = bot.inventory.slots[slot];
    await ctx.editMessageText(
        `🛠️ الغرض المحدد: ${item.name}\n📦 الكمية: ${item.count} | 📍 خانة رقم: ${slot}\n\nاختر الإجراء المطلوب:`,
        Markup.inlineKeyboard([
            [Markup.button.callback('🗑️ ارمي', `action_toss_${slot}`), Markup.button.callback('🏃‍♂️ جلب إلي', `action_bring_${slot}`)],
            [Markup.button.callback('🤲 حمل باليد', `action_equip_${slot}`), Markup.button.callback('⚡ استخدام', `action_use_${slot}`)],
            [Markup.button.callback('⬅️ رجوع للقائمة', 'action_back')]
        ])
    );
});

tg.action(/^action_(toss|bring|equip|use)_(\d+)$/, async (ctx) => {
    const actionType = ctx.match[1];
    const slot = parseInt(ctx.match[2]);
    await ctx.answerCbQuery();

    const bot = getBot();
    if (!bot) return ctx.editMessageText('❌ البوت غير متصل.');
    
    const item = bot.inventory.slots[slot];
    if (!item) return ctx.editMessageText('❌ الغرض غير موجود في هذه الخانة بعد الآن.');

    let success = false;
    let actionNameAr = '';

    if (actionType === 'toss') {
        success = await tossItemBySlot(slot);
        actionNameAr = 'رمي';
    } else if (actionType === 'bring') {
        let targetPlayer = null;
        let minDist = Infinity;
        for (const p of Object.values(bot.players)) {
            if (p.username !== bot.username && p.entity) {
                const dist = bot.entity.position.distanceTo(p.entity.position);
                if (dist < minDist) {
                    minDist = dist;
                    targetPlayer = p;
                }
            }
        }
        if (targetPlayer) {
            success = await bringItemBySlot(slot, targetPlayer.username);
            actionNameAr = `جلب إلى اللاعب ${targetPlayer.username}`;
        } else {
            return ctx.editMessageText('❌ لا توجد أي لاعبين قريبين لكي أجلب لهم الغرض.');
        }
    } else if (actionType === 'equip') {
        success = await equipItemBySlot(slot);
        actionNameAr = 'حمل';
    } else if (actionType === 'use') {
        success = await useItemBySlot(slot);
        actionNameAr = 'استخدام';
    }

    if (success) {
        ctx.editMessageText(`✅ تم تنفيذ (${actionNameAr}) على الغرض ${item.name} بنجاح!`);
    } else {
        ctx.editMessageText(`❌ فشل في تنفيذ الإجراء على الغرض ${item.name}.`);
    }
});

tg.action('action_back', (ctx) => {
    const bot = getBot();
    if (!bot) return ctx.editMessageText('❌ البوت غير متصل.');

    const items = getInventory();
    if (items.length === 0) {
        ctx.editMessageText('📦 حقيبة البوت فارغة تماماً.');
        return;
    }
    const buttons = items.map((item) => {
        return [Markup.button.callback(`📦 ${item.name} (${item.count}) [خانة ${item.slot}]`, `item_slot_${item.slot}`)];
    });
    ctx.editMessageText('📦 اختر الغرض المحدد الذي تريد التحكم به:', Markup.inlineKeyboard(buttons));
});

tg.command('spawn', async (ctx) => {
    const bot = getBot();
    if (!bot) { return ctx.reply('❌ البوت متوقف!'); }
    await sendServerCommand('/spawn');
    ctx.reply('🚀 تم إرسال أمر /spawn للبوت.');
});

tg.command('home', async (ctx) => {
    const bot = getBot();
    if (!bot) { return ctx.reply('❌ البوت متوقف!'); }
    await sendServerCommand('/home 1');
    ctx.reply('🏠 تم إرسال أمر الانتقال للبيت /home 1.');
});

tg.command('tpaccept', async (ctx) => {
    const bot = getBot();
    if (!bot) { return ctx.reply('❌ البوت متوقف!'); }
    await sendServerCommand('/tpaccept');
    ctx.reply('✅ تم قبول طلب الانتقال /tpaccept.');
});

tg.command('tpa', async (ctx) => {
    const bot = getBot();
    if (!bot) { return ctx.reply('❌ البوت متوقف!'); }
    const playerName = ctx.message.text.replace('/tpa', '').trim();
    if (!playerName) {
        ctx.reply('⚠️ الرجاء كتابة اسم اللاعب بعد الأمر، مثال:\n`/tpa Steve`', { parse_mode: 'Markdown' });
        return;
    }
    await sendServerCommand(`/tpa ${playerName}`);
    ctx.reply(`🚀 تم إرسال طلب انتقال للاعب: ${playerName}`);
});

tg.launch();
console.log('🤖 بوت تيليجرام المتطور يعمل بنجاح مع لوحة التحكم والأوامر التفاعلية!');