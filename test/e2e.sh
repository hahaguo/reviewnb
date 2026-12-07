#!/bin/bash
# 端到端 UI 测试 v3：修复 jsclick 引号问题 + 输出降噪 + PASS/FAIL 断言
B="/Users/guoxirong/.agents/skills/gstack/browse/dist/browse"
export PATH="$HOME/.bun/bin:$PATH"

PASS=0; FAIL=0
check() { # check "描述" "期望值" "实际值"
    if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "  ✅ $1";
    else FAIL=$((FAIL+1)); echo "  ❌ $1  (期望: $2 | 实际: $3)"; fi
}

# 守护进程每次调用会回放历史日志，用 tail 只取本次命令的输出
bj() { $B "$@" 2>&1 | grep -v "Starting server\|BEGIN UNTRUSTED\|END UNTRUSTED\|(no console errors)" | tail -n 4; }
# js 点击：选择器放进 JS 双引号字符串，避免内部单引号冲突
jsc() { $B js "document.querySelector(\"$1\").click()" 2>&1 | grep -v "Starting server" | tail -n 2; }
jsq() { $B js "$1" 2>&1 | grep -v "Starting server" | tail -n 2; }

echo "===== 0. 重启守护进程 ====="
$B restart >/dev/null 2>&1; sleep 1

echo "===== 1. 打开页面（无控制台错误） ====="
ERRS=$(bj goto http://localhost:8971/index.html)
CONSOLE=$(bj console --errors)
check "无控制台错误" "" "$CONSOLE"

echo "===== 2. 添加错题 ====="
jsc "button[data-view='add']"
$B fill "#qInput" "小明有 24 颗糖，平均分给 6 个小朋友，每人分到几颗？" >/dev/null 2>&1
$B fill "#wrongInput" "18 颗" >/dev/null 2>&1
$B fill "#correctInput" "4 颗（24 ÷ 6 = 4）" >/dev/null 2>&1
$B fill "#noteInput" "看到平均分就要用除法！" >/dev/null 2>&1
jsc "#formSubmit"
sleep 0.5
R=$(jsq "document.querySelectorAll('.m-card').length + ',' + document.querySelector('.view.current').id")
check "提交后跳转错题册且有卡片" "1,viewList" "$R"

echo "===== 3. 展开卡片 ====="
jsc ".m-head"; sleep 0.3
R=$(jsq "document.querySelector('.m-card').classList.contains('expanded') + ',' + document.querySelectorAll('.m-detail .m-field').length")
check "卡片展开且字段完整" "true,5" "$R"

echo "===== 4. 回首页开始复习 ====="
jsc "button[data-view='home']"
R=$(jsq "document.getElementById('dueCount').textContent + ',' + document.getElementById('reviewCtaSub').textContent")
check "待复习数为 1" "1,今日待复习 1 只怪兽！" "$R"
jsc "#reviewCta"; sleep 0.3
R=$(jsq "document.querySelector('.view.current').id + ',' + document.getElementById('reviewProgressText').textContent")
check "进入复习视图第 1/1 题" "viewReview,第 1 / 1 题" "$R"

echo "===== 5. 翻看答案 ====="
jsc "[data-action='reveal']"; sleep 0.3
R=$(jsq "(document.body.textContent.indexOf('4 颗（24 ÷ 6 = 4）')>=0) + ',' + document.querySelectorAll('.assess-btns button').length")
check "答案与判断按钮显示" "true,2" "$R"

echo "===== 6. 答对 → 结算 ====="
jsc ".btn-correct"; sleep 1.8
R=$(jsq "!document.getElementById('reviewEnd').hidden + ',' + document.getElementById('starCount').textContent + ',' + document.getElementById('dueCount').textContent")
check "结算页显示/星星+2/待复习清零" "true,2,0" "$R"

echo "===== 7. 自由练习（答错路径） ====="
jsc "[data-action='go-home']"; sleep 0.3
jsc "#freeCta"; sleep 0.3
jsc "[data-action='reveal']"; sleep 0.2
jsc ".btn-wrong"; sleep 1.8
R=$(jsq "document.getElementById('starCount').textContent + ',' + !document.getElementById('reviewEnd').hidden")
check "答错不加星/结算页显示" "2,true" "$R"

echo "===== 8. 统计页 ====="
jsc "[data-action='go-home']"; sleep 0.2
jsc "button[data-view='stats']"; sleep 0.3
R=$(jsq "document.getElementById('statReviews').textContent + ',' + document.getElementById('statAccuracy').textContent + ',' + document.getElementById('statStreak').textContent + ',' + document.querySelectorAll('#subjectChart .bar-row').length + ',' + document.querySelectorAll('#activityChart .day-cell').length + ',' + document.querySelectorAll('#achievementsGrid .ach-card:not(.locked)').length")
check "复习2次/正确率50%/连续1天/科目条1/日历14格/成就2枚" "2,50%,1,1,14,2" "$R"

echo "===== 9. localStorage 持久化 ====="
R=$(jsq "var d=JSON.parse(localStorage.getItem('mistakeMonsterData')); d.mistakes.length + ',' + d.stars + ',' + d.reviewLog.length + ',' + Object.keys(d.achievements).sort().join('+')")
check "数据持久化(1只/2星/2记录/2成就)" "1,2,2,first_catch+first_hit" "$R"

echo "===== 10. 声音开关 ====="
jsc "#soundToggle"; sleep 0.2
R=$(jsq "document.getElementById('soundToggle').textContent + ',' + JSON.parse(localStorage.getItem('mistakeMonsterData')).settings.sound")
check "音效关闭并持久化" "🔇,false" "$R"
jsc "#soundToggle"

echo "===== 11. 删除流程（确认弹窗） ====="
jsc "button[data-view='list']"; sleep 0.3
jsc ".m-head"; sleep 0.2
jsc "[data-action='del']"; sleep 0.3
R=$(jsq "!document.getElementById('modalOverlay').hidden + ',' + document.getElementById('modalTitle').textContent")
check "删除确认弹窗" "true,🗑️ 放走这只怪兽？" "$R"
jsc "#modalOk"; sleep 0.5
R=$(jsq "JSON.parse(localStorage.getItem('mistakeMonsterData')).mistakes.length + ',' + (document.querySelector('#mistakeList .empty-state') ? 'YES' : 'NO')")
check "确认后删除且显示空状态" "0,YES" "$R"

echo "===== 12. 示例数据 + 搜索 ====="
jsc "#emptySampleBtn"; sleep 0.5
R=$(jsq "document.querySelectorAll('.m-card').length + ',' + document.getElementById('dueCount').textContent")
check "载入 3 只示例怪兽且立即可复习" "3,3" "$R"
$B fill "#searchInput" "辨" >/dev/null 2>&1; sleep 0.3
R=$(jsq "document.querySelectorAll('.m-card').length")
check "搜索'辨'过滤出 1 只" "1" "$R"
$B fill "#searchInput" "" >/dev/null 2>&1

echo "===== 12.5 自定义名字（替代硬编码名字） ====="
jsc "button[data-view='home']"; sleep 0.2
R=$(jsq "!!document.getElementById('homeExportBtn') + ',' + !!document.getElementById('homeImportBtn') + ',' + (document.querySelector('.autosave-bar') ? 'BAR' : 'NO')")
check "首页有自动保存提示条和备份/恢复按钮" "true,true,BAR" "$R"
jsc "#headerName"; sleep 0.3
R=$(jsq "!document.getElementById('nameModalOverlay').hidden")
check "点击问候语打开名字弹窗" "true" "$R"
$B fill "#nameInput" "小明" >/dev/null 2>&1
jsc "#nameOk"; sleep 0.4
R=$(jsq "document.getElementById('headerName').textContent === '👧 小明的打怪之旅' && document.getElementById('homeGreeting').textContent.indexOf('🌈 小明，') === 0 && JSON.parse(localStorage.getItem('mistakeMonsterData')).settings.childName === '小明'")
check "保存名字后问候语与持久化生效" "true" "$R"
jsc "#headerName"; sleep 0.3
jsc "#nameCancel"; sleep 0.2
R=$(jsq "document.getElementById('nameModalOverlay').hidden")
check "取消关闭名字弹窗" "true" "$R"

echo "===== 12.7 录入效率：连续录入 / 记住科目 / 照片代替抄题 ====="
jsc "button[data-view='add']"; sleep 0.3
# 空表单（无题目无照片）应被拦截
jsc "#formSubmit"; sleep 0.3
R=$(jsq "JSON.parse(localStorage.getItem('mistakeMonsterData')).mistakes.length")
check "空表单被拦截不新增" "3" "$R"
# 填题目后「保存并继续」：留在本页、已入库、字段清空
$B fill "#qInput" "连续录入第1题：3×4=?" >/dev/null 2>&1
$B fill "#correctInput" "12" >/dev/null 2>&1
jsc "#formSubmitAndNext"; sleep 0.5
R=$(jsq "document.querySelector('.view.current').id + ',' + JSON.parse(localStorage.getItem('mistakeMonsterData')).mistakes.length + ',' + document.getElementById('qInput').value + ',' + document.getElementById('correctInput').value")
check "保存并继续：留在本页/入库/清空字段" "viewAdd,4,," "$R"
# 切换科目后「保存完成」：入库并记住科目
jsc "#subjectPicker button[data-subject='英语']"
$B fill "#qInput" "连续录入第2题" >/dev/null 2>&1
$B fill "#correctInput" "答案2" >/dev/null 2>&1
jsc "#formSubmit"; sleep 0.5
R=$(jsq "JSON.parse(localStorage.getItem('mistakeMonsterData')).mistakes.length + ',' + JSON.parse(localStorage.getItem('mistakeMonsterData')).settings.lastSubject + ',' + document.querySelector('.view.current').id")
check "保存完成入库并记住科目英语" "5,英语,viewList" "$R"
# 再次进入录入页：科目带出 + 语音按钮可见性与浏览器支持一致
jsc "button[data-view='add']"; sleep 0.3
R=$(jsq "document.querySelector('#subjectPicker button.active').dataset.subject + ',' + document.querySelector('#reasonPicker button.active').dataset.reason + ',' + (document.querySelectorAll('.mic-btn:not([hidden])').length === ((window.SpeechRecognition||window.webkitSpeechRecognition) ? 3 : 0))")
check "带出上次科目(英语)/错因，语音按钮按支持显示" "英语,粗心大意,true" "$R"
# 照片代替抄题：仅照片 + 正确答案即可入库
python3 -c "import base64; open('/tmp/test-q.png','wb').write(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='))"
$B upload "#photoInput" /tmp/test-q.png >/dev/null 2>&1
sleep 0.8
R=$(jsq "!document.getElementById('photoPreview').hidden")
check "照片上传后显示预览" "true" "$R"
$B fill "#correctInput" "看图作答" >/dev/null 2>&1
jsc "#formSubmit"; sleep 0.5
R=$(jsq "var d=JSON.parse(localStorage.getItem('mistakeMonsterData')); d.mistakes.length + ',' + (d.mistakes[0].photo ? 'HAS_PHOTO' : 'NO') + ',' + d.mistakes[0].subject")
check "仅照片+答案成功入库（英语）" "6,HAS_PHOTO,英语" "$R"

echo "===== 13. 连续打怪直到消灭（核心玩法） ====="
jsc "button[data-view='home']"
jsc "#reviewCta"; sleep 0.3
# 「立即复习」永远从列表第一只（语文示例）开始，连续答对 6 次将其消灭
for i in 1 2 3 4 5 6; do
    jsc "button[data-view='list']" >/dev/null; sleep 0.2
    jsc ".m-card .m-head" >/dev/null; sleep 0.2
    jsc "[data-action='review']" >/dev/null; sleep 0.3
    jsc "[data-action='reveal']" >/dev/null; sleep 0.2
    jsc ".btn-correct" >/dev/null; sleep 1.6
done
R=$(jsq "JSON.parse(localStorage.getItem('mistakeMonsterData')).mistakes.filter(m=>m.status==='mastered').length + ',' + document.getElementById('starCount').textContent + ',' + document.getElementById('defeatedCount').textContent")
# 星星: 之前2 + 5次普通答对x2 + 第6次答对(2+10消灭奖励) = 24
check "6连击消灭怪兽(1只消灭/24星/消灭数1)" "1,24,1" "$R"

echo "===== 14. 最终控制台错误检查 ====="
CONSOLE=$(bj console --errors)
check "全程无 JS 错误" "" "$CONSOLE"

echo ""
echo "========== 结果: 通过 $PASS / 失败 $FAIL =========="
[ $FAIL -eq 0 ] && echo "ALL PASS ✅" || echo "HAS FAILURES ❌"
