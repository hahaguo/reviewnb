// ============================================================
// 复习调度系统 - 基于艾宾浩斯记忆曲线
// 以及：成就系统、连续天数统计、活跃日历
// ============================================================

// 复习间隔（毫秒）- 根据艾宾浩斯记忆曲线
// 每答对一次，下一次复习时间间隔变长
const REVIEW_INTERVALS = [
    5 * 60 * 1000,                // 第1次：5分钟后
    1 * 24 * 60 * 60 * 1000,      // 第2次：1天后
    2 * 24 * 60 * 60 * 1000,      // 第3次：2天后
    7 * 24 * 60 * 60 * 1000,      // 第4次：7天后
    15 * 24 * 60 * 60 * 1000,     // 第5次：15天后
    30 * 24 * 60 * 60 * 1000      // 第6次：30天后
];

// 消灭一只怪兽需要连续累计答对的次数（打中 6 下）
const DEFEAT_TARGET = 6;

// 本地日期 key：2024-01-31
function dayKey(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' +
        String(d.getMonth() + 1).padStart(2, '0') + '-' +
        String(d.getDate()).padStart(2, '0');
}

// 计算连续复习天数（今天或昨天必须复习过，往前连续累加）
function calcStreak(reviewLog) {
    if (!reviewLog || reviewLog.length === 0) return 0;
    const days = new Set(reviewLog.map(r => dayKey(r.t)));
    let streak = 0;
    const cursor = new Date();
    // 如果今天还没复习，从昨天开始算（保持已获得的连击不断）
    if (!days.has(dayKey(cursor.getTime()))) {
        cursor.setDate(cursor.getDate() - 1);
    }
    while (days.has(dayKey(cursor.getTime()))) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
}

// 最近 N 天的复习活跃情况
function calcActivityDays(reviewLog, days = 14) {
    const countMap = {};
    const correctMap = {};
    (reviewLog || []).forEach(r => {
        const k = dayKey(r.t);
        countMap[k] = (countMap[k] || 0) + 1;
        if (r.c) correctMap[k] = (correctMap[k] || 0) + 1;
    });
    const result = [];
    const today = new Date();
    for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const k = dayKey(d.getTime());
        result.push({
            key: k,
            date: d.getDate(),
            weekday: '日一二三四五六'[d.getDay()],
            count: countMap[k] || 0,
            correct: correctMap[k] || 0,
            isToday: i === 0
        });
    }
    return result;
}

// 最近 N 次复习是否全部正确（用于"百发百中"成就）
function isRecentPerfectRun(reviewLog, n = 5) {
    if (!reviewLog || reviewLog.length < n) return false;
    const tail = reviewLog.slice(-n);
    return tail.every(r => r.c === true);
}

// ============================================================
// 成就系统
// ============================================================
const ACHIEVEMENTS = [
    { id: 'first_catch',   icon: '🕵️', name: '初次捕获',   desc: '添加第一只错题怪兽' },
    { id: 'collector_20',  icon: '📚', name: '收藏家',     desc: '累计收录 20 只怪兽' },
    { id: 'first_hit',     icon: '👊', name: '初战告捷',   desc: '复习中第一次答对' },
    { id: 'perfect_5',     icon: '🎯', name: '百发百中',   desc: '连续答对 5 题' },
    { id: 'first_defeat',  icon: '⚔️', name: '首胜',       desc: '消灭第一只怪兽' },
    { id: 'slayer_10',     icon: '🗡️', name: '怪兽克星',   desc: '累计消灭 10 只怪兽' },
    { id: 'slayer_50',     icon: '🦸', name: '怪兽终结者', desc: '累计消灭 50 只怪兽' },
    { id: 'streak_3',      icon: '🔥', name: '三日之约',   desc: '连续 3 天复习' },
    { id: 'streak_7',      icon: '🌟', name: '七日勇士',   desc: '连续 7 天复习' },
    { id: 'reviews_100',   icon: '🏆', name: '复习达人',   desc: '累计复习 100 次' }
];

// 检查并解锁新成就，返回本次新解锁的成就数组
function checkAchievements(store) {
    const data = store.data;
    const stats = store.getStats();
    const unlocked = data.achievements || {};

    const conditions = {
        first_catch: stats.total >= 1,
        collector_20: stats.total >= 20,
        first_hit: stats.correctReviews >= 1,
        perfect_5: isRecentPerfectRun(data.reviewLog, 5),
        first_defeat: stats.defeatedLifetime >= 1,
        slayer_10: stats.defeatedLifetime >= 10,
        slayer_50: stats.defeatedLifetime >= 50,
        streak_3: stats.streak >= 3,
        streak_7: stats.streak >= 7,
        reviews_100: stats.reviews >= 100
    };

    const newly = [];
    ACHIEVEMENTS.forEach(a => {
        if (!unlocked[a.id] && conditions[a.id]) {
            unlocked[a.id] = Date.now();
            newly.push(a);
        }
    });
    if (newly.length > 0) {
        data.achievements = unlocked;
        store.save();
    }
    return newly;
}
