const mineflayer = require('mineflayer');
const { pathfinder, Movements, goals } = require('mineflayer-pathfinder');
const fs = require('fs');
const path = require('path');

const schematicsDir = path.join(__dirname, 'schematics');
if (!fs.existsSync(schematicsDir)) {
    fs.mkdirSync(schematicsDir);
}

let bot = null;
let lastArmorWarningTime = 0; // لمنع تكرار إرسال رسالة التحذير بشكل مزعج

function getShardsFromSidebar() {
    if (!bot || !bot.scoreboard || !bot.scoreboard.sidebar || !bot.scoreboard.sidebar.items) {
        return 0;
    }
    const items = Object.values(bot.scoreboard.sidebar.items);
    for (const item of items) {
        const text = item.displayName.toString();
        if (text.includes("Shards")) {
            const match = text.match(/(\d+)/);
            return match ? parseInt(match[0]) : 0;
        }
    }
    return 0;
}

async function sendServerCommand(cmd) {
    if (!bot) return false;
    try {
        bot.chat(cmd);
        return true;
    } catch (err) {
        console.log('خطأ في إرسال الأمر:', err);
        return false;
    }
}

function getInventory() {
    if (!bot) return [];
    return bot.inventory.items();
}

function getArmorSlots() {
    if (!bot) return {};
    return {
        helmet: bot.inventory.slots[5],
        chestplate: bot.inventory.slots[6],
        leggings: bot.inventory.slots[7],
        boots: bot.inventory.slots[8]
    };
}

async function tossItemBySlot(slot) {
    if (!bot) return false;
    const targetItem = bot.inventory.slots[slot];
    if (targetItem) {
        await bot.toss(targetItem.type, null, targetItem.count);
        return true;
    }
    return false;
}

async function bringItemBySlot(slot, username) {
    if (!bot) return false;
    const targetItem = bot.inventory.slots[slot];
    const player = bot.players[username];
    if (targetItem && player && player.entity) {
        bot.pathfinder.setGoal(new goals.GoalFollow(player.entity, 1), true);
        await new Promise(r => setTimeout(r, 2500));
        bot.pathfinder.stop();
        await bot.toss(targetItem.type, null, targetItem.count);
        return true;
    }
    return false;
}

async function equipItemBySlot(slot) {
    if (!bot) return false;
    const targetItem = bot.inventory.slots[slot];
    if (targetItem) {
        await bot.equip(targetItem, 'hand');
        return true;
    }
    return false;
}

async function useItemBySlot(slot) {
    if (!bot) return false;
    const targetItem = bot.inventory.slots[slot];
    if (targetItem) {
        await bot.equip(targetItem, 'hand');
        bot.activateItem();
        return true;
    }
    return false;
}

// دالة الأكل التلقائي عند انخفاض الصحة للنص (10 أو أقل)
async function autoEat() {
    if (!bot || bot.food >= 20) return;
    const foods = bot.inventory.items().filter(item => 
        item.name.includes('bread') || 
        item.name.includes('beef') || 
        item.name.includes('porkchop') || 
        item.name.includes('golden') || 
        item.name.includes('apple') || 
        item.name.includes('carrot')
    );
    if (foods.length > 0) {
        try {
            await bot.equip(foods[0], 'hand');
            await bot.consume();
        } catch (e) {
            // تجاهل خطأ الأكل إذا كان البوت مشغولاً
        }
    }
}

function createBot(ctx = null) {
    if (bot) {
        if (ctx) ctx.reply('⚠️ بوت ماينكرافت شغال أساساً!');
        return bot;
    }

    if (ctx) ctx.reply('🔄 جاري تشغيل بوت الماينكرافت والدخول للسيرفر...');

    bot = mineflayer.createBot({
        host: 'mdgames.wither.host',
        username: 'Adlya',
        password: '200aze77',
        version: '1.21',
        checkTimeoutInterval: 60000 
    });

    bot.loadPlugin(pathfinder);

    let lastCommandTime = 0;
    let followingUsername = null;

    async function sendThrottledCommand(cmd) {
        try {
            if (cmd.startsWith('/')) {
                const now = Date.now();
                if (now - lastCommandTime < 10000) {
                    await new Promise(r => setTimeout(r, 10000 - (now - lastCommandTime)));
                }
                lastCommandTime = Date.now();
            }
            bot.chat(cmd);
        } catch (err) {
            console.log('خطأ في إرسال الأمر:', err);
        }
    }

    bot.once('spawn', async () => {
        console.log('✅ دخلت Adlya السيرفر...');
        await new Promise(r => setTimeout(r, 3000));
        bot.chat('/login 200aze77');
        
        await new Promise(r => setTimeout(r, 2000));
        await sendThrottledCommand('/spawn');
        
        try {
            const defaultMove = new Movements(bot);
            defaultMove.allowSprinting = false; 
            defaultMove.allowParkour = false;
            defaultMove.canDig = false;
            bot.pathfinder.setMovements(defaultMove);
        } catch (e) {
            console.log('خطأ في إعدادات الحركة:', e);
        }
    });

    // مراقبة النوافذ والقوائم التفاعلية (مثل قوائم قبول الـ TPA أو الصناديق)
    bot.on('windowOpen', async (window) => {
        console.log('📦 فتحت نافذة جديدة في السيرفر');
        await new Promise(r => setTimeout(r, 500));

        const items = window.containerItems();
        for (const item of items) {
            if (!item) continue;
            const itemName = item.name.toLowerCase();
            if (
                itemName.includes('emerald') || 
                itemName.includes('paper') || 
                itemName.includes('wool') || 
                itemName.includes('accept') || 
                itemName.includes('tick') || 
                itemName.includes('yes')
            ) {
                try {
                    await bot.clickWindow(item.slot, 0, 0);
                    bot.chat('تم النقر على خيار القبول تلقائياً.');
                    break;
                } catch (err) {
                    console.log('خطأ في النقر داخل النافذة:', err);
                }
            }
        }
    });

    // حلقة الفحص المستمرة (للقتال، الأكل، ومراقبة الدروع)
    bot.on('physicsTick', async () => {
        if (!bot || !bot.entity) return;

        // 1. الأكل التلقائي إذا نزلت الصحة للنص أو أقل (<= 10)
        if (bot.health <= 10) {
            await autoEat();
        }

        // 2. قتل الوحوش لما تقرب منها (مسافة أقل من 4 بلوكات)
        const filterMobs = e => e.type === 'mob' && e.mobType !== 'ArmorStand' && e.position.distanceTo(bot.entity.position) < 4;
        const nearestMob = bot.nearestEntity(filterMobs);
        if (nearestMob) {
            try {
                bot.lookAt(nearestMob.position.offset(0, nearestMob.height, 0));
                bot.attack(nearestMob);
            } catch (err) {}
        }

        // 3. فحص الدروع وإذا وصلت متانتها للنص إرسال رسالة لـ fire_yasin
        const armor = getArmorSlots();
        let armorNeedsBreakWarning = false;
        for (const key of Object.keys(armor)) {
            const piece = armor[key];
            if (piece && piece.maxDurability && piece.durabilityUsed) {
                const remainingDurability = piece.maxDurability - piece.durabilityUsed;
                const halfDurability = piece.maxDurability / 2;
                if (remainingDurability <= halfDurability) {
                    armorNeedsBreakWarning = true;
                }
            }
        }

        if (armorNeedsBreakWarning) {
            const now = Date.now();
            // إرسال الرسالة كل 30 ثانية كحد أدنى لتجنب السبام
            if (now - lastArmorWarningTime > 30000) {
                bot.chat('/msg fire_yasin دروع رح تنكسر');
                lastArmorWarningTime = now;
            }
        }

        // 4. التتبع المستمر للاعب المحدّد
        if (followingUsername) {
            const player = bot.players[followingUsername];
            if (player && player.entity) {
                bot.pathfinder.setGoal(new goals.GoalFollow(player.entity, 1), true);
            }
        }
    });

    bot.on('messagestr', async (message, position) => {
        if (position !== 'chat' && position !== 'system') return;
        if (!message.includes('Adlya')) return;

        let sender = '';
        const indexAdlya = message.indexOf('Adlya');
        const prefixText = message.substring(0, indexAdlya);
        
        for (const playerName of Object.keys(bot.players)) {
            if (prefixText.includes(playerName)) {
                sender = playerName;
                break;
            }
        }

        const partsAfter = message.split('Adlya');
        const rawCmd = partsAfter[partsAfter.length - 1].trim();
        const lowerCmd = rawCmd.toLowerCase();

        try {
            if (lowerCmd === 'توقفي' || lowerCmd === 'وقف') {
                followingUsername = null;
                bot.pathfinder.stop();
                bot.clearControlStates();
                bot.chat('أبشر، توقفت عن كل شيء.');
            }
            else if (lowerCmd === 'اخرج' || lowerCmd === 'اطلع' || lowerCmd === 'مع السلامة' || lowerCmd === 'خروج') {
                bot.chat('مع السلامة! جارٍ الخروج...');
                setTimeout(() => { if (bot) bot.quit(); }, 1000);
            }
            else if (lowerCmd.includes('اتبعيني') || lowerCmd.includes('اتبعي')) {
                let targetPlayer = (sender && bot.players[sender]) ? bot.players[sender] : null;
                if (targetPlayer && targetPlayer.entity) {
                    followingUsername = targetPlayer.username;
                    bot.chat(`أبشر، بدأت أتتبعك يا ${targetPlayer.username}!`);
                } else {
                    bot.chat('ما قدرت ألقاك عشان أتتبعك!');
                }
            }
            else if (lowerCmd === 'بيت') {
                await sendThrottledCommand('/home 1');
            }
            else if (lowerCmd === 'tpaccept') {
                await sendThrottledCommand('/tpaccept');
            }
            else if (lowerCmd.startsWith('tpa')) {
                const args = rawCmd.split(/\s+/);
                const targetPlayer = args.slice(1).join(' ').trim();
                if (targetPlayer) {
                    await sendThrottledCommand(`/tpa ${targetPlayer}`);
                    bot.chat(`تم إرسال طلب انتقال إلى ${targetPlayer}`);
                } else {
                    bot.chat('الرجاء كتابة اسم اللاعب بعد tpa');
                }
            }
        } catch (e) {
            console.log('حدث خطأ:', e);
        }
    });

    bot.on('error', err => console.log('خطأ في البوت:', err));
    bot.on('end', () => {
        console.log('⚠️ انقطع اتصال بوت الماينكرافت');
        bot = null;
    });

    return bot;
}

function getBot() {
    return bot;
}

function stopBot() {
    if (bot) {
        bot.quit();
        bot = null;
    }
}

function getBotStatus() {
    if (!bot) return { online: false };
    return {
        online: true,
        health: bot.health,
        food: bot.food,
        shards: getShardsFromSidebar(),
        position: bot.entity ? {
            x: Math.round(bot.entity.position.x),
            y: Math.round(bot.entity.position.y),
            z: Math.round(bot.entity.position.z)
        } : null
    };
}

module.exports = { 
    createBot, getBot, stopBot, sendServerCommand, getBotStatus, 
    getInventory, getArmorSlots, tossItemBySlot, bringItemBySlot, equipItemBySlot, useItemBySlot 
};