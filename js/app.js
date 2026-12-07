// ============================================================
// 错题小怪兽 - 主应用逻辑
// 视图路由 / 渲染 / 复习流程 / 成就提示 / 数据管理
// ============================================================

// ---------- 全局实例 ----------
const sound = new SoundManager();
const store = new MistakeStore();

// ---------- 常量 ----------
const SUBJECT_META = {
    '语文': { icon: '📖', color: '#ff7675' },
    '数学': { icon: '🔢', color: '#74b9ff' },
    '英语': { icon: '🔤', color: '#55efc4' },
    '科学': { icon: '🔬', color: '#a29bfe' },
    '其他': { icon: '🎒', color: '#fdcb6e' }
};

const REASON_META = {
    '粗心大意': { icon: '😵' },
    '概念不清': { icon: '🤔' },
    '审题错误': { icon: '👀' },
    '方法不会': { icon: '🧗' },
    '其他': { icon: '🎲' }
};

const TIPS = [
    '每消灭一只怪兽，你就变得更聪明一点！',
    '错题是最好的老师，它知道你还要练什么～',
    '先在心里想一想，再翻看答案，效果翻倍！',
    '连续打中 6 次，怪兽就会变成小星星 ⭐',
    '打败怪兽的秘诀：理解 > 死记硬背',
    '数学题可以在纸上写一写再翻答案哦！',
    '消灭怪兽可以获得星星，攒起来当小博士吧！'
];

const MAX_SESSION = 20;   // 每次复习最多打 20 只（保护注意力）
const MAX_FREE = 10;      // 自由练习最多 10 只

// ---------- 应用状态 ----------
let currentView = 'home';
let listFilters = { subject: '全部', status: 'active', q: '' };
let formState = { subject: '数学', reason: '粗心大意', photo: null };
let editingId = null;
let session = null;
let entryCount = 0; // 本次连续录入已捕获的怪兽数

// ---------- 小工具 ----------
const $ = (sel) => document.querySelector(sel);

// HTML 转义，防止题目内容破坏页面
function esc(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// 转义 + 换行转 <br>
function escBr(s) {
    return esc(s).replace(/\n/g, '<br>');
}

function startOfDay(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}

// 下次复习时间的友好描述
function fmtDue(ts) {
    const now = Date.now();
    if (ts <= now) return '现在就可以打';
    const mins = Math.floor((ts - now) / 60000);
    if (mins < 60) return '马上';
    const days = Math.floor((startOfDay(ts) - startOfDay(now)) / 86400000);
    if (days === 0) return '今天';
    if (days === 1) return '明天';
    if (days < 30) return days + ' 天后';
    return '一个月后';
}

// 时间距今的友好描述
function fmtAgo(ts) {
    if (!ts) return '';
    const days = Math.floor((startOfDay(Date.now()) - startOfDay(ts)) / 86400000);
    if (days <= 0) return '今天';
    if (days === 1) return '昨天';
    if (days < 30) return days + ' 天前';
    return '很久以前';
}

// 命中点数（打怪兽进度）
function hpDotsHTML(correctCount, defeated) {
    if (defeated) return '<span style="color:#00b894">🌟 已消灭</span>';
    const hits = Math.min(correctCount, DEFEAT_TARGET);
    let html = '';
    for (let i = 0; i < DEFEAT_TARGET; i++) {
        html += '<span class="hp-dot' + (i < hits ? ' on' : '') + '">●</span>';
    }
    return html + ' <span class="hp-text">命中 ' + hits + '/' + DEFEAT_TARGET + '</span>';
}

function subjectBadgeHTML(subject) {
    const meta = SUBJECT_META[subject] || SUBJECT_META['其他'];
    return '<span class="m-subject-badge" style="background:' + meta.color + '">' +
        esc(meta.icon + ' ' + subject) + '</span>';
}

// ============================================================
// 视图路由
// ============================================================
function showView(name) {
    currentView = name;
    document.querySelectorAll('.view').forEach(v => {
        v.classList.remove('current');
        v.hidden = true;
    });
    const target = document.getElementById('view' + name.charAt(0).toUpperCase() + name.slice(1));
    if (target) {
        target.hidden = false;
        target.classList.add('current');
    }

    // 复习模式隐藏底部导航
    $('#tabBar').classList.toggle('hidden', name === 'review');

    // 同步 tab 高亮
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.view === name);
    });

    // 各视图默认渲染
    if (name === 'home') renderHome();
    if (name === 'list') renderList();
    if (name === 'stats') renderStats();

    // 离开录入页时停止语音听写
    if (name !== 'add') stopVoice();

    // 回到顶部
    window.scrollTo({ top: 0 });
}

// ============================================================
// 顶部信息栏
// ============================================================
let prevScores = { stars: -1, due: -1, defeated: -1 };

function renderHeader() {
    const stats = store.getStats();
    const map = {
        stars: { el: $('#starCount'), val: stats.stars },
        due: { el: $('#dueCount'), val: stats.due },
        defeated: { el: $('#defeatedCount'), val: stats.mastered }
    };
    Object.keys(map).forEach(k => {
        const item = map[k];
        if (item.el.textContent !== String(item.val)) {
            item.el.textContent = item.val;
            if (prevScores[k] !== -1 && prevScores[k] !== item.val) {
                const scoreItem = item.el.closest('.score-item');
                scoreItem.classList.remove('bump');
                void scoreItem.offsetWidth; // 重启动画
                scoreItem.classList.add('bump');
            }
        }
        prevScores[k] = item.val;
    });
    updateNameUI();
}

// ============================================================
// 自定义名字（点击顶部问候语设置）
// ============================================================
function getChildName() {
    return (store.data.settings.childName || '').trim();
}

function updateNameUI() {
    const name = getChildName();
    $('#headerName').textContent = name ? ('👧 ' + name + '的打怪之旅') : '👧 我的打怪之旅';
}

function openNameModal() {
    $('#nameInput').value = getChildName();
    $('#nameModalOverlay').hidden = false;
    setTimeout(() => $('#nameInput').focus(), 50);
}

function closeNameModal() {
    $('#nameModalOverlay').hidden = true;
}

function saveChildName() {
    const name = $('#nameInput').value.trim().slice(0, 12);
    store.data.settings.childName = name;
    store.save();
    closeNameModal();
    updateNameUI();
    renderHome();
    sound.playPop();
    showToast(name ? ('🎉 好的，' + name + '！一起去打怪兽吧！') : '名字已清空，神秘小勇士出发！');
}

// ============================================================
// 首页
// ============================================================
function renderHome() {
    const h = new Date().getHours();
    let hello = '晚上好';
    if (h < 6) hello = '夜深啦';
    else if (h < 12) hello = '早上好';
    else if (h < 14) hello = '中午好';
    else if (h < 18) hello = '下午好';
    const name = getChildName();
    $('#homeGreeting').textContent = name ? ('🌈 ' + name + '，' + hello + '！') : ('🌈 ' + hello + '！');
    $('#homeTip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];

    const stats = store.getStats();
    $('#dashTotal').textContent = stats.total;
    $('#dashActive').textContent = stats.active;
    $('#dashMastered').textContent = stats.mastered;

    $('#reviewCtaSub').textContent = stats.due > 0
        ? '今日待复习 ' + stats.due + ' 只怪兽！'
        : (stats.active > 0 ? '怪兽们还在恢复体力，晚点再来～' : '还没有怪兽，先去捕获一只吧！');

    $('#streakBanner').textContent = stats.streak >= 1
        ? '🔥 连续复习 ' + stats.streak + ' 天，继续保持！'
        : '🔥 今天复习一次，开启连胜吧！';

    renderHeader();
}

// ============================================================
// 错题册（列表）
// ============================================================
function filteredMistakes() {
    let list = store.getAll();
    if (listFilters.subject !== '全部') {
        list = list.filter(m => m.subject === listFilters.subject);
    }
    if (listFilters.status !== 'all') {
        list = list.filter(m => m.status === listFilters.status);
    }
    if (listFilters.q) {
        const q = listFilters.q.toLowerCase();
        list = list.filter(m =>
            (m.question || '').toLowerCase().includes(q) ||
            (m.correctAnswer || '').toLowerCase().includes(q) ||
            (m.note || '').toLowerCase().includes(q)
        );
    }
    return list;
}

function mistakeCardHTML(m) {
    const isMastered = m.status === 'mastered';
    const meta = SUBJECT_META[m.subject] || SUBJECT_META['其他'];

    let actions = '';
    if (isMastered) {
        actions =
            '<button class="m-action-btn btn-revive" data-action="revive">🔁 再挑战</button>' +
            '<button class="m-action-btn btn-edit" data-action="edit">✏️ 编辑</button>' +
            '<button class="m-action-btn btn-del" data-action="del">🗑️ 放走</button>';
    } else {
        actions =
            '<button class="m-action-btn btn-review" data-action="review">⚔️ 立即复习</button>' +
            '<button class="m-action-btn btn-edit" data-action="edit">✏️ 编辑</button>' +
            '<button class="m-action-btn btn-del" data-action="del">🗑️ 放走</button>';
    }

    let detail = '';
    detail += '<div class="m-field"><span class="label lb-question">题目</span><div class="value">' + escBr(m.question) + '</div></div>';
    if (m.photo) {
        detail += '<img class="m-photo-thumb" data-action="photo" src="' + esc(m.photo) + '" alt="题目照片">';
    }
    if (m.wrongAnswer) {
        detail += '<div class="m-field"><span class="label lb-wrong">我当时的错误</span><div class="value">' + escBr(m.wrongAnswer) + '</div></div>';
    }
    detail += '<div class="m-field"><span class="label lb-correct">正确答案</span><div class="value">' + escBr(m.correctAnswer) + '</div></div>';
    if (m.reason) {
        const rMeta = REASON_META[m.reason] || REASON_META['其他'];
        detail += '<div class="m-field"><span class="label lb-reason">错误原因</span><div class="value">' + esc(rMeta.icon + ' ' + m.reason) + '</div></div>';
    }
    if (m.note) {
        detail += '<div class="m-field"><span class="label lb-note">我的小笔记</span><div class="value">' + escBr(m.note) + '</div></div>';
    }
    detail += '<div class="m-actions">' + actions + '</div>';

    const metaLine = isMastered
        ? '🌟 消灭于 ' + fmtAgo(m.defeatedAt)
        : '⏰ 下次复习：' + fmtDue(m.nextReviewTime);

    return (
        '<div class="m-card' + (isMastered ? ' mastered' : '') + '" data-id="' + esc(m.id) + '" style="border-left-color:' + meta.color + '">' +
            '<div class="m-head" data-action="expand">' +
                '<span class="m-monster">' + (isMastered ? '🌟' : esc(m.monster)) + '</span>' +
                subjectBadgeHTML(m.subject) +
                '<div class="m-hp">' + hpDotsHTML(m.correctCount, isMastered) + '</div>' +
            '</div>' +
            '<div class="m-question" data-action="expand">' + escBr(m.question || '📷 看照片回答') + '</div>' +
            '<div class="m-meta" data-action="expand">' +
                '<span>' + metaLine + '</span>' +
                '<span>📅 ' + fmtAgo(m.createdAt) + '捕获</span>' +
                '<span class="m-expand-indicator">▼</span>' +
            '</div>' +
            '<div class="m-detail">' + detail + '</div>' +
        '</div>'
    );
}

function renderList() {
    const box = $('#mistakeList');
    const list = filteredMistakes();

    if (list.length === 0) {
        if (store.getAll().length === 0) {
            box.innerHTML =
                '<div class="empty-state">' +
                    '<span class="empty-icon">👾</span>' +
                    '<div class="empty-title">还没有怪兽！</div>' +
                    '<p class="empty-text">做错题不可怕，把错题抓进来，<br>打败它就变强啦！</p>' +
                    '<button class="empty-btn" id="emptyAddBtn">➕ 捕获第一只</button>' +
                    '<button class="empty-btn ghost" id="emptySampleBtn">🎁 看看示例</button>' +
                '</div>';
            $('#emptyAddBtn').addEventListener('click', () => { resetForm(); showView('add'); });
            $('#emptySampleBtn').addEventListener('click', loadSampleData);
        } else {
            box.innerHTML =
                '<div class="empty-state">' +
                    '<span class="empty-icon">🔍</span>' +
                    '<div class="empty-title">没有找到符合条件的怪兽</div>' +
                    '<p class="empty-text">换个科目或状态看看吧～</p>' +
                '</div>';
        }
        return;
    }

    box.innerHTML = list.map(mistakeCardHTML).join('');
}

function toggleCard(card) {
    card.classList.toggle('expanded');
    sound.playClick();
}

// ---------- 增删改操作 ----------
function doDelete(m) {
    askConfirm({
        title: '🗑️ 放走这只怪兽？',
        text: '放走后这只怪兽的记录就消失了，确定吗？',
        okText: '放走'
    }).then(ok => {
        if (!ok) return;
        store.remove(m.id);
        sound.playPop();
        showToast('怪兽放走了，江湖再见～');
        renderList();
        renderHeader();
    });
}

function doRevive(m) {
    store.revive(m.id);
    sound.playPop();
    showToast('怪兽复活了！满血挑战！');
    renderList();
    renderHeader();
}

// ============================================================
// 添加 / 编辑表单
// ============================================================
// 桌面端自动聚焦第一个输入框（移动端不自动弹键盘，避免遮挡）
function focusFirstInput() {
    if (window.innerWidth < 768) return;
    setTimeout(() => { try { $('#qInput').focus(); } catch (e) { /* 忽略 */ } }, 120);
}

function resetForm() {
    editingId = null;
    entryCount = 0;
    // 带出上次录入使用的科目和错因，减少重复点击
    const lastSubject = store.data.settings.lastSubject;
    const lastReason = store.data.settings.lastReason;
    formState = {
        subject: SUBJECT_META[lastSubject] ? lastSubject : '数学',
        reason: REASON_META[lastReason] ? lastReason : '粗心大意',
        photo: null
    };
    $('#editId').value = '';
    $('#formTitle').textContent = '➕ 捕获一只错题怪兽';
    $('#formSub').textContent = '把错题记录下来，就是抓住了小怪兽！';
    $('#formSubmit').textContent = '✅ 保存完成';
    $('#formSubmitAndNext').hidden = false;
    $('#qInput').value = '';
    $('#wrongInput').value = '';
    $('#correctInput').value = '';
    $('#noteInput').value = '';
    syncPickerUI();
    updatePhotoPreview();
    focusFirstInput();
}

// 连续录入：只清空题目内容，保留科目/错因，留在本页继续录下一题
function softResetForm() {
    $('#qInput').value = '';
    $('#wrongInput').value = '';
    $('#correctInput').value = '';
    $('#noteInput').value = '';
    formState.photo = null;
    updatePhotoPreview();
    focusFirstInput();
}

function startEdit(m) {
    resetForm();
    editingId = m.id;
    $('#editId').value = m.id;
    formState.subject = m.subject;
    formState.reason = m.reason || '';
    formState.photo = m.photo || null;
    $('#qInput').value = m.question || '';
    $('#wrongInput').value = m.wrongAnswer || '';
    $('#correctInput').value = m.correctAnswer || '';
    $('#noteInput').value = m.note || '';
    $('#formTitle').textContent = '✏️ 修改怪兽档案';
    $('#formSub').textContent = '把这只怪兽的资料改得更清楚～';
    $('#formSubmit').textContent = '💾 保存修改';
    $('#formSubmitAndNext').hidden = true; // 编辑模式不需要连续录入
    syncPickerUI();
    updatePhotoPreview();
    showView('add');
}

function syncPickerUI() {
    document.querySelectorAll('#subjectPicker button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.subject === formState.subject);
    });
    document.querySelectorAll('#reasonPicker button').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.reason === formState.reason);
    });
}

function shakeInput(el) {
    el.classList.remove('error-shake');
    void el.offsetWidth;
    el.classList.add('error-shake');
}

function submitForm(next = false) {
    const question = $('#qInput').value.trim();
    const correctAnswer = $('#correctInput').value.trim();
    const wrongAnswer = $('#wrongInput').value.trim();
    const note = $('#noteInput').value.trim();

    // 题目和照片至少有一个（拍照可代替抄题）
    if (!question && !formState.photo) {
        shakeInput($('#qInput'));
        showToast('📝 抄下题目，或者先拍张照片！');
        $('#qInput').focus();
        return;
    }
    if (!correctAnswer) {
        shakeInput($('#correctInput'));
        showToast('✅ 正确答案还没写呢！');
        $('#correctInput').focus();
        return;
    }

    const payload = {
        subject: formState.subject,
        question,
        wrongAnswer,
        correctAnswer,
        reason: formState.reason,
        note,
        photo: formState.photo
    };

    // 编辑模式：保存后回到错题册
    if (editingId) {
        store.update(editingId, payload);
        showToast('💾 修改保存啦！');
        resetForm();
        showView('list');
        return;
    }

    // 记住本次科目/错因，下次录入自动带出
    store.data.settings.lastSubject = formState.subject;
    store.data.settings.lastReason = formState.reason;

    store.add(payload);
    entryCount++;
    sound.playPop();
    const newly = checkAchievements(store);
    newly.forEach(showAchToast);
    if (newly.length > 0) sound.playAchievement();
    renderHeader();

    if (next) {
        // 连续录入：清空内容、保留科目/错因，留在本页
        softResetForm();
        showToast('🎉 第 ' + entryCount + ' 只怪兽捕获成功！继续录下一题～');
    } else {
        showToast(entryCount > 1
            ? '🎉 本次共捕获 ' + entryCount + ' 只怪兽！'
            : '🎉 怪兽捕获成功！它现在归你管啦');
        resetForm();
        showView('list');
    }
}

// ---------- 照片处理 ----------
function updatePhotoPreview() {
    const img = $('#photoPreview');
    const removeBtn = $('#photoRemove');
    if (formState.photo) {
        img.src = formState.photo;
        img.hidden = false;
        removeBtn.hidden = false;
    } else {
        img.hidden = true;
        removeBtn.hidden = true;
    }
}

// 压缩图片：最长边 maxDim，JPEG 输出，控制 localStorage 体积
function resizeImage(file, maxDim = 1000, quality = 0.72) {
    return new Promise((resolve, reject) => {
        if (!file.type.startsWith('image/')) {
            reject(new Error('不是图片文件'));
            return;
        }
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                let w = img.width, h = img.height;
                const scale = Math.min(1, maxDim / Math.max(w, h));
                w = Math.max(1, Math.round(w * scale));
                h = Math.max(1, Math.round(h * scale));
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff'; // PNG 透明背景转白，避免 JPEG 变黑
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                URL.revokeObjectURL(url);
                resolve(canvas.toDataURL('image/jpeg', quality));
            } catch (e) {
                URL.revokeObjectURL(url);
                reject(e);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('图片读取失败，换一张试试？'));
        };
        img.src = url;
    });
}

function handlePhotoSelect(file) {
    if (!file) return;
    showToast('📷 照片处理中...');
    resizeImage(file).then(dataUrl => {
        formState.photo = dataUrl;
        updatePhotoPreview();
        sound.playPop();
    }).catch(err => {
        showToast(err.message || '照片处理失败了');
    });
}

// ============================================================
// 语音输入（Web Speech API）
// 浏览器不支持时按钮自动隐藏；识别结果追加到对应输入框
// 注意：部分浏览器要求 https 或 localhost 环境才会授权麦克风
// ============================================================
const SpeechRecognitionCls = window.SpeechRecognition || window.webkitSpeechRecognition;
let activeRec = null;
let activeMicBtn = null;

function setMicIdle() {
    document.querySelectorAll('.mic-btn').forEach(b => {
        b.classList.remove('recording');
        b.textContent = '🎤 语音';
    });
}

function stopVoice() {
    if (!activeRec) return;
    try { activeRec.stop(); } catch (e) { /* 忽略 */ }
    setMicIdle();
    activeRec = null;
    activeMicBtn = null;
}

function toggleVoice(btn, targetId) {
    // 正在录音时再点一次 = 停止
    if (activeRec) {
        const wasSelf = (btn === activeMicBtn);
        stopVoice();
        if (wasSelf) return;
    }
    if (!SpeechRecognitionCls) {
        showToast('当前浏览器不支持语音输入');
        return;
    }

    const el = document.getElementById(targetId);
    const rec = new SpeechRecognitionCls();
    rec.lang = 'zh-CN';
    rec.continuous = true;
    rec.interimResults = false;

    // 只追加本次新增的识别结果（resultIndex 起步，避免连续模式重复拼接）
    rec.onresult = (e) => {
        let text = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
            if (e.results[i].isFinal) text += e.results[i][0].transcript;
        }
        if (text) {
            el.value = el.value ? el.value + text : text;
            el.focus();
        }
    };
    rec.onerror = (e) => {
        const code = e.error || '';
        showToast(code === 'not-allowed'
            ? '🎤 麦克风权限被拒绝（需要 https 或 localhost 环境）'
            : (code === 'no-speech' ? '🎤 没听到声音，再试一次？' : '🎤 语音识别失败：' + code));
    };
    rec.onend = () => {
        setMicIdle();
        if (activeRec === rec) { activeRec = null; activeMicBtn = null; }
    };

    try {
        rec.start();
        activeRec = rec;
        activeMicBtn = btn;
        btn.classList.add('recording');
        btn.textContent = '⏹ 停止';
        showToast('🎤 正在听…说完点「停止」');
    } catch (err) {
        showToast('🎤 语音启动失败');
    }
}

// ============================================================
// 复习模式
// ============================================================
function startReview(queueOverride, freeMode = false) {
    let queue;
    if (queueOverride) {
        queue = queueOverride.slice();
    } else {
        queue = store.getDue().slice(0, MAX_SESSION);
    }
    if (queue.length === 0) {
        showToast('这里没有可以打的怪兽～');
        return;
    }

    session = {
        queue,
        idx: 0,
        total: queue.length,
        correct: 0,
        starsEarned: 0,
        defeatedCount: 0,
        revealed: false,
        locked: false,
        freeMode
    };

    $('#reviewEnd').hidden = true;
    $('#reviewPlay').hidden = false;
    showView('review');
    renderReviewCard();
}

function startFreePractice() {
    const active = store.getActive()
        .slice()
        .sort((a, b) => a.nextReviewTime - b.nextReviewTime)
        .slice(0, MAX_FREE);
    if (active.length === 0) {
        showToast(store.getAll().length === 0
            ? '还没有怪兽，先去添加错题吧！'
            : '所有怪兽都被消灭啦，太厉害了！🏆');
        return;
    }
    startReview(active, true);
}

function renderReviewCard() {
    const s = session;
    const m = s.queue[s.idx];
    if (!m) { endReviewSession(); return; }

    s.revealed = false;
    s.locked = false;

    $('#reviewProgressText').textContent =
        '第 ' + (s.idx + 1) + ' / ' + s.total + ' 题' + (s.freeMode ? ' 🎮' : '');
    $('#reviewProgressFill').style.width = (s.idx / s.total * 100) + '%';

    const isMastered = m.status === 'mastered'; // 复活重打中的卡片不可能是 mastered
    let html =
        '<div class="review-card">' +
            '<div class="rc-top">' +
                '<span class="rc-monster">' + esc(m.monster) + '</span>' +
                subjectBadgeHTML(m.subject) +
                '<div class="rc-hp">' + hpDotsHTML(m.correctCount, isMastered) + '<span class="rc-hp-dots"></span></div>' +
            '</div>';
    if (m.photo) {
        html += '<img class="rc-photo" data-action="photo" src="' + esc(m.photo) + '" alt="题目照片">';
    }
    html += '<div class="rc-question">' + escBr(m.question || '📷 看照片回答这道题') + '</div>';
    html += '<div class="rc-hint">💡 先在心里（或纸上）想一想，再翻看答案！</div>';
    html += '<button class="reveal-btn" data-action="reveal">👀 看答案</button>';
    html += '</div>';

    $('#reviewCardBox').innerHTML = html;
}

function revealAnswer() {
    const s = session;
    const m = s.queue[s.idx];
    if (!m || s.revealed) return;
    s.revealed = true;
    sound.playClick();

    let block = '<div class="rc-answer-block">';
    block += '<div class="rc-field"><span class="rc-tag tag-correct">✅ 正确答案</span><div class="rc-text">' + escBr(m.correctAnswer) + '</div></div>';
    if (m.wrongAnswer) {
        block += '<div class="rc-field"><span class="rc-tag tag-wrong">❌ 我当时的错误</span><div class="rc-text">' + escBr(m.wrongAnswer) + '</div></div>';
    }
    if (m.reason) {
        const rMeta = REASON_META[m.reason] || REASON_META['其他'];
        block += '<div class="rc-field"><span class="rc-tag tag-reason">🏷️ 错误原因</span><div class="rc-text">' + esc(rMeta.icon + ' ' + m.reason) + '</div></div>';
    }
    if (m.note) {
        block += '<div class="rc-field"><span class="rc-tag tag-note">💡 我的小笔记</span><div class="rc-text">' + escBr(m.note) + '</div></div>';
    }
    block += '</div>';
    block +=
        '<div class="assess-btns">' +
            '<button class="btn-correct" data-action="correct">✅ 答对了</button>' +
            '<button class="btn-wrong" data-action="wrong">❌ 还是错了</button>' +
        '</div>';

    const card = $('#reviewCardBox .review-card');
    card.insertAdjacentHTML('beforeend', block);
    const hint = card.querySelector('.rc-hint');
    if (hint) hint.remove();
    const revealBtn = card.querySelector('.reveal-btn');
    if (revealBtn) revealBtn.remove();
    card.querySelector('.rc-answer-block').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function answerReview(correct) {
    const s = session;
    if (!s || s.locked) return;
    const m = s.queue[s.idx];
    if (!m) return;
    s.locked = true;

    const result = store.recordReview(m.id, correct);
    renderHeader();

    if (correct) {
        s.correct++;
        s.starsEarned += result.starsEarned;
        if (result.defeated) {
            s.defeatedCount++;
            resultFlash('rf-defeat', '🌟', '怪兽被消灭啦！ +' + result.starsEarned + '⭐');
            sound.playDefeat();
            confetti(40);
        } else {
            resultFlash('rf-good', '💥', '打中啦！ +' + result.starsEarned + '⭐');
            sound.playCorrect();
        }
    } else {
        resultFlash('rf-bad', '😵', '没打中，下次再来！');
        sound.playWrong();
    }

    // 成就检查
    const newly = checkAchievements(store);
    newly.forEach(showAchToast);
    if (newly.length > 0) sound.playAchievement();

    // 稍作停留展示反馈，再进入下一题
    const delay = correct && result.defeated ? 1500 : 1000;
    setTimeout(() => {
        s.idx++;
        if (s.idx >= s.total) {
            endReviewSession();
        } else {
            renderReviewCard();
        }
    }, delay);
}

function resultFlash(cls, emoji, text) {
    const el = document.createElement('div');
    el.className = 'result-flash ' + cls;
    el.innerHTML = '<span class="rf-emoji">' + emoji + '</span><span class="rf-text">' + esc(text) + '</span>';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1000);
}

function endReviewSession() {
    const s = session;
    if (!s) return;

    $('#reviewPlay').hidden = true;
    const endBox = $('#reviewEnd');
    endBox.hidden = false;

    const perfect = s.total > 0 && s.correct === s.total;
    const remaining = store.getDue().length;

    const emoji = perfect ? '🏆' : (s.correct > 0 ? '🎉' : '💪');
    const title = perfect ? '太厉害了，全部答对！'
        : (s.correct > 0 ? '复习完成！' : '没关系，明天继续加油！');

    let msg;
    if (remaining > 0) {
        msg = '还有 ' + remaining + ' 只怪兽在排队等你，休息一下再来吧！';
    } else {
        msg = '所有到期的怪兽都打完啦，你真是太棒了！🌟';
    }

    let html =
        '<div class="re-emoji">' + emoji + '</div>' +
        '<h2 class="re-title">' + title + '</h2>' +
        '<div class="re-stats">' +
            '<div class="re-stat"><span class="re-stat-num">' + s.total + '</span><span class="re-stat-label">复习题数</span></div>' +
            '<div class="re-stat"><span class="re-stat-num">' + s.correct + '</span><span class="re-stat-label">答对</span></div>' +
            '<div class="re-stat"><span class="re-stat-num">+' + s.starsEarned + '</span><span class="re-stat-label">获得星星</span></div>' +
            '<div class="re-stat"><span class="re-stat-num">' + s.defeatedCount + '</span><span class="re-stat-label">消灭怪兽</span></div>' +
        '</div>' +
        '<p class="re-msg">' + esc(msg) + '</p>' +
        '<div class="re-btns">' +
            '<button class="btn-cancel" data-action="go-home">🏠 回到首页</button>' +
            (remaining > 0
                ? '<button class="btn-primary" data-action="again">⚔️ 再来一轮</button>'
                : '<button class="btn-primary" data-action="go-review-list">📖 看看错题册</button>') +
        '</div>';

    endBox.innerHTML = html;

    if (s.correct > 0) sound.playFinish();
    if (perfect || s.defeatedCount > 0) confetti(60);

    session = null;
}

function exitReview() {
    if (session && session.idx < session.total) {
        askConfirm({
            title: '确定退出复习吗？',
            text: '已经完成的复习都会保存，剩下的怪兽下次再来打！',
            okText: '退出'
        }).then(ok => {
            if (!ok) return;
            session = null;
            showView('home');
        });
    } else {
        session = null;
        showView('home');
    }
}

// ---------- 五彩纸屑 ----------
const CONFETTI_COLORS = ['#ff7675', '#fdcb6e', '#00b894', '#74b9ff', '#a29bfe', '#fd79a8', '#ffeaa7'];

function confetti(n = 30) {
    for (let i = 0; i < n; i++) {
        const piece = document.createElement('div');
        piece.className = 'confetti-piece';
        const size = 6 + Math.random() * 8;
        piece.style.left = Math.random() * 100 + 'vw';
        piece.style.width = size + 'px';
        piece.style.height = size * (Math.random() > 0.5 ? 1 : 0.5) + 'px';
        piece.style.background = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
        piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
        piece.style.animationDuration = (1.4 + Math.random() * 1.2) + 's';
        piece.style.animationDelay = (Math.random() * 0.35) + 's';
        document.body.appendChild(piece);
        setTimeout(() => piece.remove(), 3200);
    }
}

// ============================================================
// 统计
// ============================================================
function renderStats() {
    const stats = store.getStats();

    $('#statTotal').textContent = stats.total;
    $('#statActive').textContent = stats.active;
    $('#statMastered').textContent = stats.mastered;
    $('#statReviews').textContent = stats.reviews;
    $('#statAccuracy').textContent = stats.accuracy + '%';
    $('#statStreak').textContent = stats.streak;

    // 各科目分布
    const subjectOrder = ['语文', '数学', '英语', '科学', '其他'];
    const subjectEntries = subjectOrder
        .filter(s => stats.bySubject[s])
        .map(s => [s, stats.bySubject[s]]);
    const maxSubject = Math.max(1, ...subjectEntries.map(([, v]) => v.total));

    $('#subjectChart').innerHTML = subjectEntries.length === 0
        ? '<div class="chart-empty">还没有数据，先去捕获几只怪兽吧～</div>'
        : subjectEntries.map(([name, v]) => {
            const meta = SUBJECT_META[name] || SUBJECT_META['其他'];
            return (
                '<div class="bar-row">' +
                    '<span class="bar-label">' + esc(meta.icon + ' ' + name) + '</span>' +
                    '<div class="bar-track"><div class="bar-fill" style="width:' + (v.total / maxSubject * 100) + '%;background:linear-gradient(90deg,' + meta.color + ',' + meta.color + 'cc)"></div></div>' +
                    '<span class="bar-num">' + v.total + '只·灭' + v.mastered + '</span>' +
                '</div>'
            );
        }).join('');

    // 错误原因分布
    const reasonEntries = Object.entries(stats.byReason).sort((a, b) => b[1] - a[1]);
    const maxReason = Math.max(1, ...reasonEntries.map(([, v]) => v));

    $('#reasonChart').innerHTML = reasonEntries.length === 0
        ? '<div class="chart-empty">还没有数据～</div>'
        : reasonEntries.map(([name, count]) => {
            const rMeta = REASON_META[name];
            const label = rMeta ? (rMeta.icon + ' ' + name) : '❓ ' + esc(name);
            return (
                '<div class="bar-row">' +
                    '<span class="bar-label">' + esc(label) + '</span>' +
                    '<div class="bar-track"><div class="bar-fill" style="width:' + (count / maxReason * 100) + '%"></div></div>' +
                    '<span class="bar-num">' + count + ' 次</span>' +
                '</div>'
            );
        }).join('');

    // 最近 14 天活动
    const activity = calcActivityDays(store.data.reviewLog, 14);
    $('#activityChart').innerHTML = activity.map(d =>
        '<div class="day-cell' + (d.count > 0 ? ' has-activity' : '') + (d.isToday ? ' dc-today' : '') +
        '" title="' + esc(d.key + ' 复习 ' + d.count + ' 次') + '">' +
            '<span class="dc-date">' + d.date + '日</span>' +
            '<span class="dc-count">' + (d.count > 0 ? d.count : '·') + '</span>' +
        '</div>'
    ).join('');

    // 成就
    $('#achievementsGrid').innerHTML = ACHIEVEMENTS.map(a => {
        const unlocked = !!store.data.achievements[a.id];
        return (
            '<div class="ach-card' + (unlocked ? '' : ' locked') + '" title="' + esc(a.desc) + '">' +
                '<span class="ach-icon">' + (unlocked ? a.icon : '🔒') + '</span>' +
                '<span class="ach-name">' + esc(a.name) + '</span>' +
                '<span class="ach-desc">' + esc(a.desc) + '</span>' +
            '</div>'
        );
    }).join('');

    // 本地缓存用量
    let sizeKB = 0;
    try {
        sizeKB = Math.round(new Blob([store.exportJSON()]).size / 1024);
    } catch (e) { /* 忽略 */ }
    $('#storageInfo').textContent =
        '💾 已自动缓存：' + stats.total + ' 只怪兽 · ' + stats.reviews + ' 条复习记录 · 约 ' +
        (sizeKB < 1024 ? sizeKB + ' KB' : (sizeKB / 1024).toFixed(1) + ' MB') +
        '（关闭浏览器也不会丢失）';
}

// ============================================================
// 数据管理
// ============================================================
function exportData() {
    try {
        const blob = new Blob([store.exportJSON()], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = '错题小怪兽备份-' + dayKey(Date.now()) + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        showToast('📤 备份已导出，请妥善保存～');
    } catch (e) {
        showToast('导出失败了，再试一次？');
    }
}

function importData(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        askConfirm({
            title: '📥 导入备份？',
            text: '导入会替换现在的所有数据（包括星星和成就），确定吗？',
            okText: '替换'
        }).then(ok => {
            if (!ok) return;
            if (store.importJSON(reader.result)) {
                sound.enabled = store.data.settings.sound !== false;
                updateSoundIcon();
                showToast('🎉 备份导入成功！');
                renderHeader();
                showView('home');
            } else {
                showToast('这个文件好像不是有效的备份文件');
            }
        });
    };
    reader.onerror = () => showToast('文件读取失败了');
    reader.readAsText(file);
}

function clearAllData() {
    askConfirm({
        title: '🗑️ 清空所有数据？',
        text: '所有怪兽、星星、成就都会消失，且无法恢复！建议先导出备份。',
        okText: '全部清空'
    }).then(ok => {
        if (!ok) return;
        store.clearAll();
        sound.enabled = true;
        updateSoundIcon();
        showToast('数据已清空，重新开始冒险吧！');
        renderHeader();
        showView('home');
    });
}

// ============================================================
// 弹窗 / 提示 / 大图
// ============================================================
let modalResolve = null;

function askConfirm({ title, text, okText = '确定' }) {
    return new Promise(resolve => {
        modalResolve = resolve;
        $('#modalTitle').textContent = title;
        $('#modalText').textContent = text;
        const okBtn = $('#modalOk');
        okBtn.textContent = okText;
        $('#modalOverlay').hidden = false;
    });
}

function closeModal(result) {
    $('#modalOverlay').hidden = true;
    if (modalResolve) {
        modalResolve(result);
        modalResolve = null;
    }
}

// ---------- Toast 队列 ----------
const toastQueue = [];
let toastBusy = false;

function showToast(msg, dur = 2200) {
    toastQueue.push({ msg, dur });
    if (!toastBusy) processToastQueue();
}

function processToastQueue() {
    const item = toastQueue.shift();
    if (!item) { toastBusy = false; return; }
    toastBusy = true;
    const el = $('#toast');
    el.textContent = item.msg;
    el.classList.add('show');
    setTimeout(() => {
        el.classList.remove('show');
        setTimeout(processToastQueue, 400);
    }, item.dur);
}

// ---------- 成就弹窗队列 ----------
const achQueue = [];
let achBusy = false;

function showAchToast(ach) {
    achQueue.push(ach);
    if (!achBusy) processAchQueue();
}

function processAchQueue() {
    const ach = achQueue.shift();
    if (!ach) { achBusy = false; return; }
    achBusy = true;
    const el = $('#achToast');
    $('#achToastIcon').textContent = ach.icon;
    $('#achToastName').textContent = ach.name + ' · ' + ach.desc;
    el.hidden = false;
    // 重启 CSS 动画
    el.style.animation = 'none';
    void el.offsetHeight;
    el.style.animation = '';
    setTimeout(() => {
        el.hidden = true;
        setTimeout(processAchQueue, 300);
    }, 3100);
}

// ---------- 照片大图 ----------
function showPhoto(src) {
    if (!src) return;
    $('#lightboxImg').src = src;
    $('#photoOverlay').hidden = false;
}

// ============================================================
// 声音开关
// ============================================================
function updateSoundIcon() {
    $('#soundToggle').textContent = sound.enabled ? '🔊' : '🔇';
}

function toggleSound() {
    sound.enabled = !sound.enabled;
    store.data.settings.sound = sound.enabled;
    store.save();
    updateSoundIcon();
    if (sound.enabled) sound.playClick();
    showToast(sound.enabled ? '🔊 音效已开启' : '🔇 音效已关闭');
}

// ============================================================
// 示例数据
// ============================================================
function loadSampleData() {
    const samples = [
        {
            subject: '数学',
            question: '小明有 24 颗糖，平均分给 6 个小朋友，每人分到几颗？',
            wrongAnswer: '18 颗（用加法算了）',
            correctAnswer: '4 颗。24 ÷ 6 = 4（颗）\n答：每人分到 4 颗。',
            reason: '概念不清',
            note: '看到"平均分"就要用除法！'
        },
        {
            subject: '英语',
            question: '选择正确的一项：I ___ a student.\nA. am   B. is   C. are',
            wrongAnswer: 'B（选了 is）',
            correctAnswer: 'A. am\n口诀：我用 am，你用 are，is 跟着他她它。',
            reason: '概念不清',
            note: 'I 后面永远跟 am！'
        },
        {
            subject: '语文',
            question: '比一比，再组词：辨、辩',
            wrongAnswer: '辨 → 辨论（写错了）',
            correctAnswer: '辨 → 分辨（中间有点，用眼睛分辨）\n辩 → 辩论（中间有言字，用嘴辩论）',
            reason: '粗心大意',
            note: '有点用眼"辨"，有言用嘴"辩"。'
        }
    ];
    samples.forEach(s => store.add(s));
    const newly = checkAchievements(store);
    newly.forEach(showAchToast);
    sound.playPop();
    showToast('🎁 已放入 3 只示例怪兽，去打打看！');
    renderHeader();
    renderList();
}

// ============================================================
// 初始化
// ============================================================
function init() {
    sound.enabled = store.data.settings.sound !== false;
    updateSoundIcon();

    // ---- 底部导航 ----
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            sound.playClick();
            if (btn.dataset.view === 'add') resetForm();
            showView(btn.dataset.view);
        });
    });

    // ---- 首页 ----
    $('#reviewCta').addEventListener('click', () => {
        sound.playClick();
        const stats = store.getStats();
        if (stats.due > 0) {
            startReview();
        } else if (stats.total === 0) {
            showToast('还没有怪兽，先去捕获一只吧！');
            resetForm();
            showView('add');
        } else {
            showToast('怪兽们还在恢复体力，可以试试自由练习 🎮');
        }
    });
    $('#addCta').addEventListener('click', () => {
        sound.playClick();
        resetForm();
        showView('add');
    });
    $('#freeCta').addEventListener('click', () => {
        sound.playClick();
        startFreePractice();
    });
    $('#soundToggle').addEventListener('click', toggleSound);

    // ---- 错题册 ----
    $('#searchInput').addEventListener('input', (e) => {
        listFilters.q = e.target.value.trim();
        renderList();
    });
    $('#subjectChips').addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        sound.playClick();
        listFilters.subject = chip.dataset.subject;
        document.querySelectorAll('#subjectChips .chip').forEach(c => {
            c.classList.toggle('active', c === chip);
        });
        renderList();
    });
    $('#statusSeg').addEventListener('click', (e) => {
        const seg = e.target.closest('.seg-btn');
        if (!seg) return;
        sound.playClick();
        listFilters.status = seg.dataset.status;
        document.querySelectorAll('#statusSeg .seg-btn').forEach(b => {
            b.classList.toggle('active', b === seg);
        });
        renderList();
    });
    $('#mistakeList').addEventListener('click', (e) => {
        const card = e.target.closest('.m-card');
        if (!card) return;
        const m = store.getById(card.dataset.id);
        if (!m) return;

        const actionEl = e.target.closest('[data-action]');
        if (actionEl) {
            const action = actionEl.dataset.action;
            if (action === 'photo') { showPhoto(m.photo); return; }
            if (action === 'review') { sound.playClick(); startReview([m]); return; }
            if (action === 'revive') { doRevive(m); return; }
            if (action === 'edit') { sound.playClick(); startEdit(m); return; }
            if (action === 'del') { doDelete(m); return; }
            if (action === 'expand') { toggleCard(card); return; }
        }
        // 点击头部/题目区域也展开
        if (e.target.closest('.m-head') || e.target.closest('.m-question') || e.target.closest('.m-meta')) {
            toggleCard(card);
        }
    });

    // ---- 添加 / 编辑表单 ----
    $('#subjectPicker').addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        formState.subject = btn.dataset.subject;
        syncPickerUI();
        sound.playClick();
    });
    $('#reasonPicker').addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        formState.reason = btn.dataset.reason;
        syncPickerUI();
        sound.playClick();
    });
    $('#photoBtn').addEventListener('click', () => $('#photoInput').click());
    $('#photoRemove').addEventListener('click', () => {
        formState.photo = null;
        updatePhotoPreview();
        sound.playClick();
    });
    $('#photoInput').addEventListener('change', (e) => {
        handlePhotoSelect(e.target.files[0]);
        e.target.value = ''; // 允许重复选择同一张
    });
    $('#formCancel').addEventListener('click', () => {
        sound.playClick();
        stopVoice();
        resetForm();
        showView('list');
    });
    $('#formSubmit').addEventListener('click', () => submitForm(false));
    $('#formSubmitAndNext').addEventListener('click', () => submitForm(true));

    // ---- 语音输入按钮（不支持的环境保持隐藏） ----
    if (SpeechRecognitionCls) {
        document.querySelectorAll('.mic-btn').forEach(b => { b.hidden = false; });
    }
    $('.form-card').addEventListener('click', (e) => {
        const mic = e.target.closest('.mic-btn');
        if (!mic) return;
        sound.playClick();
        toggleVoice(mic, mic.dataset.target);
    });

    // ---- 复习模式 ----
    $('#reviewBack').addEventListener('click', () => {
        sound.playClick();
        exitReview();
    });
    $('#reviewCardBox').addEventListener('click', (e) => {
        const actionEl = e.target.closest('[data-action]');
        if (!actionEl || !session) return;
        const action = actionEl.dataset.action;
        if (action === 'reveal') revealAnswer();
        else if (action === 'correct') answerReview(true);
        else if (action === 'wrong') answerReview(false);
        else if (action === 'photo') {
            const m = session.queue[session.idx];
            if (m) showPhoto(m.photo);
        }
    });
    $('#reviewEnd').addEventListener('click', (e) => {
        const actionEl = e.target.closest('[data-action]');
        if (!actionEl) return;
        sound.playClick();
        const action = actionEl.dataset.action;
        if (action === 'go-home') showView('home');
        else if (action === 'again') startReview();
        else if (action === 'go-review-list') showView('list');
    });

    // ---- 统计 / 数据管理 ----
    $('#exportBtn').addEventListener('click', exportData);
    $('#importBtn').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', (e) => {
        importData(e.target.files[0]);
        e.target.value = '';
    });
    $('#clearBtn').addEventListener('click', clearAllData);

    // ---- 弹窗 ----
    $('#modalOk').addEventListener('click', () => { sound.playClick(); closeModal(true); });
    $('#modalCancel').addEventListener('click', () => { sound.playClick(); closeModal(false); });
    $('#modalOverlay').addEventListener('click', (e) => {
        if (e.target === $('#modalOverlay')) closeModal(false);
    });

    // ---- 名字设置 ----
    $('#headerName').addEventListener('click', () => { sound.playClick(); openNameModal(); });
    $('#nameOk').addEventListener('click', saveChildName);
    $('#nameCancel').addEventListener('click', () => { sound.playClick(); closeNameModal(); });
    $('#nameModalOverlay').addEventListener('click', (e) => {
        if (e.target === $('#nameModalOverlay')) closeNameModal();
    });
    $('#nameInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') saveChildName();
    });

    // ---- 首页备份/恢复快捷入口 ----
    $('#homeExportBtn').addEventListener('click', exportData);
    $('#homeImportBtn').addEventListener('click', () => $('#importFile').click());

    // ---- 本地存储空间不足提醒（节流，避免刷屏） ----
    let lastQuotaWarn = 0;
    store.onSaveError = () => {
        const now = Date.now();
        if (now - lastQuotaWarn > 30000) {
            lastQuotaWarn = now;
            showToast('⚠️ 本地存储空间不足，进度可能没有保存！建议先导出备份，或删除带照片的旧错题', 4500);
        }
    };

    // ---- 照片大图 ----
    $('#photoOverlay').addEventListener('click', () => {
        $('#photoOverlay').hidden = true;
    });

    // ---- 首次交互解锁音频 ----
    document.addEventListener('pointerdown', () => sound.ensure(), { passive: true });

    // ---- 首屏渲染 ----
    renderHeader();
    renderHome();

    // ---- Service Worker（仅 http/https 环境）----
    if ('serviceWorker' in navigator &&
        (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
        try {
            navigator.serviceWorker.register('service-worker.js').catch(() => {});
        } catch (e) { /* 忽略 */ }
    }
}

document.addEventListener('DOMContentLoaded', init);
