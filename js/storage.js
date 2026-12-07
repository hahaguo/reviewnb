// ============================================================
// 数据层 - 错题怪兽的存储与统计
// 使用 localStorage 持久化，无任何后端依赖
// ============================================================
const STORAGE_KEY = 'mistakeMonsterData';
const DATA_VERSION = 1;

// 每只怪兽随机分配一个表情，让错题更有"收集感"
const MONSTER_EMOJIS = ['👾', '🦖', '🦕', '🐙', '🦂', '🕷️', '🦇', '🐲', '🐊', '🦑', '👽', '🤖', '👹', '👺'];

class MistakeStore {
    constructor() {
        this.onSaveError = null; // 由 app 层注入：localStorage 写入失败时提醒用户
        this.data = this.load();
    }

    defaultData() {
        return {
            version: DATA_VERSION,
            stars: 0,                 // 累计星星
            mistakes: [],             // 所有错题怪兽
            reviewLog: [],            // 全局复习记录 [{t: 时间戳, c: 是否答对}]
            achievements: {},         // 已解锁成就 {id: 解锁时间}
            settings: { sound: true },// 设置
            createdAt: Date.now()
        };
    }

    load() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.version === DATA_VERSION && Array.isArray(parsed.mistakes)) {
                    // 补齐可能缺失的字段
                    parsed.reviewLog = parsed.reviewLog || [];
                    parsed.achievements = parsed.achievements || {};
                    parsed.settings = parsed.settings || { sound: true };
                    parsed.stars = parsed.stars || 0;
                    return parsed;
                }
            }
        } catch (e) {
            console.warn('数据读取失败，使用全新数据', e);
        }
        return this.defaultData();
    }

    // 保存，返回是否成功（localStorage 可能满）
    save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
            return true;
        } catch (e) {
            console.warn('数据保存失败（可能存储空间已满）', e);
            if (typeof this.onSaveError === 'function') {
                try { this.onSaveError(e); } catch (ignored) { /* 回调失败不影响主流程 */ }
            }
            return false;
        }
    }

    // ---------- 增删改查 ----------
    add({ subject, question, wrongAnswer, correctAnswer, reason, note, photo }) {
        const now = Date.now();
        const mistake = {
            id: 'm' + now + Math.random().toString(36).slice(2, 6),
            subject,
            question,
            wrongAnswer: wrongAnswer || '',
            correctAnswer,
            reason: reason || '',
            note: note || '',
            photo: photo || null,
            monster: MONSTER_EMOJIS[Math.floor(Math.random() * MONSTER_EMOJIS.length)],
            createdAt: now,
            reviewCount: 0,
            correctCount: 0,      // 累计打中次数
            wrongCount: 0,
            nextReviewTime: now,  // 新捕获的怪兽马上就可以打
            history: [],          // 单只怪兽的复习历史
            status: 'active',     // active 挑战中 / mastered 已消灭
            defeatedAt: null
        };
        this.data.mistakes.unshift(mistake); // 最新的排前面
        this.save();
        return mistake;
    }

    update(id, patch) {
        const m = this.getById(id);
        if (!m) return null;
        ['subject', 'question', 'wrongAnswer', 'correctAnswer', 'reason', 'note', 'photo']
            .forEach(k => {
                if (patch[k] !== undefined) m[k] = patch[k];
            });
        this.save();
        return m;
    }

    remove(id) {
        this.data.mistakes = this.data.mistakes.filter(m => m.id !== id);
        this.save();
    }

    getById(id) {
        return this.data.mistakes.find(m => m.id === id) || null;
    }

    getAll() {
        return this.data.mistakes;
    }

    getActive() {
        return this.data.mistakes.filter(m => m.status === 'active');
    }

    getMastered() {
        return this.data.mistakes.filter(m => m.status === 'mastered');
    }

    // 到期需要复习的怪兽（按到期时间排序，最急的在前）
    getDue(now = Date.now()) {
        return this.getActive()
            .filter(m => m.nextReviewTime <= now)
            .sort((a, b) => a.nextReviewTime - b.nextReviewTime);
    }

    // 已消灭的怪兽复活：满血重新挑战
    revive(id) {
        const m = this.getById(id);
        if (!m || m.status !== 'mastered') return null;
        m.status = 'active';
        m.defeatedAt = null;
        m.correctCount = 0;
        m.wrongCount = 0;
        m.nextReviewTime = Date.now();
        this.save();
        return m;
    }

    // ---------- 复习记录（核心） ----------
    // 返回 { mistake, defeated, hpLeft, starsEarned }
    recordReview(id, correct) {
        const m = this.getById(id);
        if (!m) return null;
        const now = Date.now();
        let starsEarned = 0;
        let defeated = false;

        m.reviewCount++;
        if (correct) {
            m.correctCount++;
            starsEarned += 2; // 答对 +2 星星
            // 答对 → 下次复习间隔变长（艾宾浩斯曲线）
            const idx = Math.min(m.correctCount, REVIEW_INTERVALS.length - 1);
            m.nextReviewTime = now + REVIEW_INTERVALS[idx];
            // 打满 6 下 → 怪兽被消灭！
            if (m.correctCount >= DEFEAT_TARGET) {
                m.status = 'mastered';
                m.defeatedAt = now;
                defeated = true;
                starsEarned += 10; // 消灭奖励 +10 星星
                // 累计消灭数（成就用，复活也不减少）
                this.data.totalDefeated = (this.data.totalDefeated || 0) + 1;
            }
        } else {
            m.wrongCount++;
            // 答错 → 回到更短的复习间隔，尽快再来
            const idx = Math.max(0, m.correctCount - 2);
            m.nextReviewTime = now + REVIEW_INTERVALS[idx];
        }

        m.history.push({ t: now, c: correct });
        this.data.reviewLog.push({ t: now, c: correct });
        this.data.stars += starsEarned;

        this.save();
        return {
            mistake: m,
            defeated,
            hpLeft: Math.max(0, DEFEAT_TARGET - m.correctCount),
            starsEarned
        };
    }

    // ---------- 统计 ----------
    getStats() {
        const all = this.data.mistakes;
        const active = all.filter(m => m.status === 'active');
        const mastered = all.filter(m => m.status === 'mastered');
        const due = active.filter(m => m.nextReviewTime <= Date.now());

        // 各科目分布
        const bySubject = {};
        all.forEach(m => {
            if (!bySubject[m.subject]) bySubject[m.subject] = { total: 0, mastered: 0 };
            bySubject[m.subject].total++;
            if (m.status === 'mastered') bySubject[m.subject].mastered++;
        });

        // 错误原因分布
        const byReason = {};
        all.forEach(m => {
            const r = m.reason || '未分类';
            byReason[r] = (byReason[r] || 0) + 1;
        });

        const log = this.data.reviewLog;
        const reviews = log.length;
        const correctReviews = log.filter(r => r.c).length;

        return {
            total: all.length,
            active: active.length,
            mastered: mastered.length,
            due: due.length,
            defeatedLifetime: this.data.totalDefeated || 0,
            bySubject,
            byReason,
            reviews,
            correctReviews,
            accuracy: reviews > 0 ? Math.round(correctReviews / reviews * 100) : 0,
            streak: calcStreak(log),
            stars: this.data.stars
        };
    }

    // ---------- 备份 ----------
    exportJSON() {
        return JSON.stringify(this.data, null, 2);
    }

    // 导入（整体替换），返回是否成功
    importJSON(text) {
        try {
            const obj = JSON.parse(text);
            if (!obj || obj.version !== DATA_VERSION || !Array.isArray(obj.mistakes)) {
                return false;
            }
            this.data = obj;
            this.data.reviewLog = obj.reviewLog || [];
            this.data.achievements = obj.achievements || {};
            this.data.settings = obj.settings || { sound: true };
            this.data.stars = obj.stars || 0;
            this.save();
            return true;
        } catch (e) {
            return false;
        }
    }

    clearAll() {
        this.data = this.defaultData();
        this.save();
    }
}
