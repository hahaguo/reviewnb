# 错题小怪兽 - 小学生趣味错题本

一个专为小学 1-6 年级设计的趣味错题本应用，纯前端、零依赖、开箱即用。
**把每道错题变成一只小怪兽**：答对一次就打它一下，连续打中 6 次怪兽就被消灭，变成小星星 ⭐。
改错从此变成打怪游戏！

## 🌟 核心玩法

### 👾 错题怪兽系统

- **捕获怪兽**：把错题录入（科目、题目、错误答案、正确答案、错因、笔记，还可以拍题目照片）
- **打怪升级**：每只怪兽有 6 点血，复习答对一次打中一下（💥），打中 6 次即消灭（🌟）
- **怪兽复活**：消灭的怪兽如果又忘了，可以「再挑战」让它满血复活重新打
- **星星奖励**：答对 +2⭐，消灭一只怪兽额外 +10⭐
- **自定义名字**：点击顶部的「我的打怪之旅」可以填上孩子的名字，问候语会自动带上（不填也完全没问题）

### 🧠 艾宾浩斯记忆曲线复习

科学的复习时间安排：

- 答对后复习间隔逐渐拉长：**5分钟 → 1天 → 2天 → 7天 → 15天 → 30天**
- 答错则回到更短的间隔，尽快再练
- 首页自动汇总「今日待复习」的怪兽，一键开打
- 每次复习最多 20 只，保护小朋友的注意力
- 没有到期怪兽时可以「自由练习」随便打 10 只

### 💾 浏览器本地缓存进度（自动保存）

所有学习进度**自动缓存在本设备的浏览器 localStorage 中**，无需注册登录，关闭浏览器、断网都不会丢失：

- 错题记录、复习历史、星星、成就、连续天数、设置（含自定义名字）全部实时自动保存
- 首页底部有「💾 学习进度已自动缓存在本设备浏览器」提示，并提供「📤 备份 / 📥 恢复」快捷入口
- 统计页会显示当前缓存用量（几只怪兽、几条记录、占用多少空间）
- 存储空间不足时会自动弹出提醒（照片最占空间，可删除旧的带图错题）

> ⚠️ 注意：localStorage 数据绑定在**本设备的这个浏览器**里。清理浏览器数据、卸载浏览器或换新设备前，请务必先导出备份！

### 📤 导入导出（数据备份）

- **导出备份**：一键下载 JSON 备份文件（含全部错题、复习记录、星星、成就和设置），首页和统计页都有入口
- **导入恢复**：选择备份文件即可完整恢复（导入前会二次确认，避免误覆盖）
- 建议每周导出一次，或每次大量录入错题后导出，文件很小（纯文本 JSON）

### 📊 统计与激励

- **学习仪表盘**：怪兽总数 / 挑战中 / 已消灭 / 复习正确率 / 连续天数
- **各科分布**：语文、数学、英语、科学、其他，一眼看出哪科错题最多
- **错因分析**：粗心大意 / 概念不清 / 审题错误 / 方法不会，帮助对症下药
- **14 天复习日历**：每天复习了几题一目了然
- **10 枚成就徽章**：初次捕获、首胜、怪兽克星、七日勇士、复习达人……

### 其他贴心功能

- 📷 **拍照记录**：拍下错题原题，照片自动压缩存储，复习时看大图
- 🔍 **搜索与筛选**：按科目、状态（挑战中/已消灭）、关键词快速找错题
- 🔊 **游戏音效**：Web Audio API 程序化合成（打中、消灭、成就音效），可一键静音
- 🎁 **示例数据**：第一次使用可加载 3 只示例怪兽试试手感

## 如何使用

### 方式一：直接打开（本地使用推荐）

所有文件零依赖，直接用浏览器打开 `index.html` 即可开始。

### 方式二：本地服务器（推荐，可体验 PWA 离线能力）

```bash
cd reviewnb
python3 -m http.server 8080
# 浏览器访问 http://localhost:8080
```

> 注意：Service Worker（应用离线缓存）只在 http/https 环境下生效，直接双击打开时自动跳过，不影响其他功能。

### 方式三：Docker 部署（推荐用于服务器 / 长期使用）

```bash
# 直接使用已发布的镜像
docker run -d --name reviewnb -p 8080:80 --restart unless-stopped hahaguo/reviewnb:latest

# 或使用 docker compose
docker compose up -d
```

浏览器访问 `http://服务器IP:8080` 即可。镜像支持 amd64 和 arm64 双架构（NAS、树莓派、ARM 云服务器都能跑）。

## 🐳 自动构建与镜像发布（GitHub Actions）

推送到 `main` 分支或打 `v*` 标签时，GitHub Actions 会自动构建 Docker 镜像并发布：

| 触发 | 生成的镜像标签 |
|------|---------------|
| 推送到 main 分支 | `main`、`latest` |
| 打 `v1.2` 标签 | `v1.2` |

镜像发布到两个仓库：

- **Docker Hub**：`hahaguo/reviewnb`（需要配置 secrets，见下）
- **GHCR**：`ghcr.io/hahaguo/reviewnb`（无需任何配置，自动推送；首次发布后默认为私有，可在 GitHub 仓库右侧 Packages 设置改为 public）

### 首次启用 Docker Hub 发布（一次性配置）

1. 打开 [hub.docker.com](https://hub.docker.com) → 右上角头像 → **Account Settings** → **Security** → **New Access Token**，创建一个 Read/Write 权限的令牌并复制
2. 打开仓库 **Settings → Secrets and variables → Actions → New repository secret**，添加两个 secret：
   - `DOCKER_HUB_USERNAME` = Docker Hub 用户名（如 `hahaguo`）
   - `DOCKER_HUB_TOKEN` = 刚才创建的访问令牌
3. 到仓库 **Actions** 页面，选择「Build and Push Docker Image」工作流，点击 **Run workflow** 手动触发一次即可发布

> 未配置 secrets 时工作流不会失败，会自动降级为仅推送 GHCR，并在运行日志中给出提醒。

### 数据安全小结

| 场景 | 说明 |
|------|------|
| 日常使用 | 全部进度自动缓存在本设备浏览器，无需任何操作 |
| 换设备 / 换浏览器 | 先「📤 备份」导出 JSON，新设备上「📥 恢复」导入 |
| 清理浏览器数据前 | 先导出备份，清完再恢复 |
| 存储空间不足 | 自动弹窗提醒，导出备份或删除带照片的旧错题 |

## 项目结构

```
reviewnb/
├── index.html          # 页面结构（首页/错题册/添加/复习/统计五个视图）
├── css/
│   └── style.css       # 童话渐变风格样式 + 动画 + iPad/手机适配
├── js/
│   ├── sound.js        # Web Audio 音效合成器
│   ├── review.js       # 艾宾浩斯复习调度 + 成就系统 + 连续天数统计
│   ├── storage.js      # 数据层（localStorage 持久化 + 统计聚合 + 备份导入导出）
│   └── app.js          # 主逻辑（视图路由 / 渲染 / 复习流程 / 名字设置 / 弹窗提示）
├── icons/              # PWA 图标（SVG）
├── manifest.json       # PWA 清单（可安装到桌面）
├── service-worker.js   # 离线缓存
├── Dockerfile          # nginx:alpine 静态站镜像（含健康检查）
├── nginx.conf          # nginx 配置（gzip / 缓存策略 / 安全响应头）
├── docker-compose.yml  # Docker Compose 本地运行配置
├── .github/workflows/
│   └── docker-image.yml # CI：自动构建并推送 Docker Hub / GHCR 镜像
└── test/               # 测试
    ├── logic.test.js   # 核心逻辑单元测试
    └── e2e.sh          # 端到端 UI 测试（headless 浏览器）
```

## 运行测试

```bash
# 核心逻辑测试（需要 bun）
cat js/review.js js/storage.js test/logic.test.js > test/_combined.js && bun test/_combined.js

# 端到端 UI 测试（需要 gstack browse 守护进程 + 本地服务器）
python3 -m http.server 8971 &
bash test/e2e.sh
```

## 技术栈

- HTML5 / CSS3 / 原生 JavaScript（**零外部依赖**，无框架、无构建、无后端）
- Web Audio API（程序化音效，无音频文件）
- localStorage（学习进度本地缓存与自动保存）
- Canvas（照片压缩）
- PWA（manifest + service worker，可安装、可离线）

## 浏览器兼容性

支持所有现代浏览器：Chrome、Firefox、Safari、Edge。全面适配 iPad 与手机（触控友好大按钮）。

## 适用年龄

小学 1-6 年级（6-12 岁），由家长或小朋友自己录入错题均可。

## 后续可扩展的方向

- 多孩子档案（多用户切换）
- 错题导出成 PDF 打印
- 语音朗读题目（低年级识字量不足时）
- 家长周报（每周错题趋势汇总）
- 云端同步（可选接入 GitHub Gist 等免费方案）
