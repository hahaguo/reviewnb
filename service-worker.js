// ============================================================
// Service Worker - 离线缓存
// ============================================================
const CACHE_NAME = 'mistake-monsters-v1';
const ASSETS = [
    './',
    './index.html',
    './css/style.css',
    './js/sound.js',
    './js/review.js',
    './js/storage.js',
    './js/app.js',
    './manifest.json',
    './icons/icon.svg',
    './icons/icon-maskable.svg'
];

// 安装：预缓存核心文件
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(ASSETS))
            .then(() => self.skipWaiting())
    );
});

// 激活：清理旧缓存
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
            ))
            .then(() => self.clients.claim())
    );
});

// 请求：缓存优先，网络兜底
self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    event.respondWith(
        caches.match(event.request).then(cached => {
            if (cached) return cached;
            return fetch(event.request)
                .then(response => {
                    // 成功的响应缓存一份，方便下次离线使用
                    if (response && response.status === 200 && event.request.url.startsWith(self.location.origin)) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
                    }
                    return response;
                })
                .catch(() => caches.match('./index.html'));
        })
    );
});
