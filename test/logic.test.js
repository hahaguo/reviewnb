// 核心逻辑测试（bun 运行）：存储 / 复习调度 / 成就 / 连续天数
// 模拟 localStorage 环境

const storageMap = {};
globalThis.localStorage = {
    getItem: k => (k in storageMap ? storageMap[k] : null),
    setItem: (k, v) => { storageMap[k] = String(v); },
    removeItem: k => { delete storageMap[k]; }
};

// 运行方式（shell 拼接后由 bun 执行，模拟浏览器 <script> 全局作用域）：
//   cat js/review.js js/storage.js test/logic.test.js > test/_combined.js && bun test/_combined.js

let passed = 0, failed = 0;
function assert(name, cond) {
    if (cond) { passed++; console.log('  ✅', name); }
    else { failed++; console.log('  ❌', name); }
}

console.log('--- 数据层测试 ---');
const store = new MistakeStore();
assert('初始数据为空', store.getAll().length === 0);

const m1 = store.add({ subject: '数学', question: '1+1=?', correctAnswer: '2', reason: '粗心大意', note: '' });
assert('添加后总数 1', store.getAll().length === 1);
assert('新怪兽马上可复习', store.getDue().length === 1);
assert('新怪兽有表情', typeof m1.monster === 'string' && m1.monster.length > 0);
assert('有唯一 id', m1.id && store.getById(m1.id) === m1);

// 编辑
store.update(m1.id, { question: '1+2=?', correctAnswer: '3' });
assert('编辑生效', store.getById(m1.id).question === '1+2=?');

// 复习流程
console.log('--- 复习调度测试（艾宾浩斯） ---');
let r = store.recordReview(m1.id, true);
assert('第一次答对 +2 星', r.starsEarned === 2 && store.data.stars === 2);
assert('答对后不在到期队列', store.getDue().length === 0);
const gap1 = store.getById(m1.id).nextReviewTime - Date.now();
assert('第一次答对 → 1 天后复习（约86400s±60s）', Math.abs(gap1 - 86400000) < 60000);

// 连续答对直到消灭
for (let i = 0; i < 4; i++) store.recordReview(m1.id, true);
r = store.recordReview(m1.id, true);
assert('打中 6 次后怪兽被消灭', r.defeated === true && m1.status === 'mastered');
assert('消灭奖励 10 星（共 12 星/次）', r.starsEarned === 12);
assert('消灭后从 active 移除', store.getActive().length === 0);
assert('消灭的怪兽不出现在到期队列', store.getDue().length === 0);

// 复活
store.revive(m1.id);
assert('复活后满血', m1.correctCount === 0 && m1.status === 'active');

// 答错回退
store.recordReview(m1.id, true);
store.recordReview(m1.id, true);
store.recordReview(m1.id, false);
const gap2 = m1.nextReviewTime - Date.now();
assert('答错后 5 分钟内再复习', gap2 <= 5 * 60 * 1000 + 1000 && gap2 > 0);
assert('答错记录在 history', m1.history.some(h => h.c === false));

console.log('--- 统计测试 ---');
const stats = store.getStats();
assert('统计-总数 1', stats.total === 1);
assert('统计-复习次数 9', stats.reviews === 9);
assert('统计-正确率 89%（8/9）', stats.accuracy === 89);
assert('统计-连续天数 1', stats.streak === 1);
assert('统计-科目分布', stats.bySubject['数学'].total === 1);
assert('统计-原因分布', stats.byReason['粗心大意'] === 1);

console.log('--- 成就测试 ---');
const newly1 = checkAchievements(store);
const ids1 = newly1.map(a => a.id);
assert('解锁 初次捕获', ids1.includes('first_catch'));
assert('解锁 初战告捷', ids1.includes('first_hit'));
assert('解锁 首胜', ids1.includes('first_defeat'));
assert('未解锁 百发百中（最后有答错）', !ids1.includes('perfect_5'));

const newly2 = checkAchievements(store);
assert('成就不重复解锁', newly2.length === 0);

console.log('--- 连续天数测试 ---');
// 构造：昨天和今天都复习
const now = Date.now();
const yest = now - 24 * 3600 * 1000;
assert('昨天+今天 → 2 天', calcStreak([{ t: yest, c: true }, { t: now, c: true }]) === 2);
assert('只有前天 → 0 天（断了）', calcStreak([{ t: now - 48 * 3600 * 1000, c: true }]) === 0);
assert('空记录 → 0 天', calcStreak([]) === 0);

console.log('--- 活跃日历测试 ---');
const act = calcActivityDays([{ t: now, c: true }, { t: now, c: false }], 14);
assert('14 天格子', act.length === 14);
assert('今天有 2 次复习', act[13].count === 2 && act[13].isToday);
assert('今天答对 1 次', act[13].correct === 1);

console.log('--- 备份导入导出 ---');
const exported = store.exportJSON();
const store2 = new MistakeStore();
assert('导出的 JSON 可被新 store 导入', store2.importJSON(exported));
assert('导入后数据一致', store2.getAll().length === 1 && store2.data.stars === store.data.stars);
assert('无效 JSON 拒绝导入', store2.importJSON('{bad json') === false);

console.log('--- 特殊字符存储测试 ---');
const m2 = store.add({ subject: '语文', question: '<script>alert(1)</script>', correctAnswer: '答案 & "引号"' });
assert('特殊字符完整保存', store.getById(m2.id).question === '<script>alert(1)</script>');
store.remove(m2.id);
assert('删除生效', store.getAll().length === 1);

console.log('\n==========');
console.log('通过: ' + passed + ' / 失败: ' + failed);
if (failed > 0) process.exit(1);
