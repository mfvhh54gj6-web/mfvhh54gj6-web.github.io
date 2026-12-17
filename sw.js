/* 돈버는 1분꿀팁 — 서비스 워커 (오프라인 셸 + 기본 아이콘만 가볍게 캐싱)
 * · Google AdSense(googlesyndication.com, googleads, ads.txt)와 외부 요청은 절대 가로채지 않는다.
 * · 동일 출처라도 광고·추적 관련 요청은 그대로 네트워크로 통과시킨다.
 */
const CACHE_NAME = '1min-tools-shell-v3';

const SHELL_URLS = [
  '/',
  '/grade-calc/',
  '/school-meme-test/',
  '/yearend-money-check/',
  '/love-type-test/',
  '/receipt-a4-organizer/',
  '/reaction-speed-test/',
  '/compound-interest-calc/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/pwa.css',
  '/pwa.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // GET 요청만 다룬다. 나머지는 브라우저 기본 처리.
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }

  // 외부 요청(광고 포함)은 전혀 가로채지 않고 네트워크로 통과.
  if (url.origin !== self.location.origin) return;

  // AdSense 관련 경로/파일은 절대 가로채지 않는다.
  const full = url.hostname + url.pathname;
  if (
    url.pathname === '/ads.txt' ||
    /ads\.txt$/i.test(url.pathname) ||
    /googleads|googlesyndication|adsbygoogle/i.test(full) ||
    /(^|[\/._-])(ads?|adserver|adservice)([\/._-]|$)/i.test(url.pathname)
  ) {
    return;
  }

  // 페이지 이동: 네트워크 우선 → 오프라인이면 캐시된 셸로 대체.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // 리다이렉트된 응답은 내비게이션에 그대로 쓸 수 없으므로 일반 응답으로 감싼다.
          const out = res.redirected
            ? new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers })
            : res;
          if (res.ok && res.type === 'basic' && !res.redirected) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return out;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true })
            .then((hit) => hit || caches.match('/'))
        )
    );
    return;
  }

  // 아이콘·매니페스트·공용 PWA 자산만 캐시 우선으로 제공.
  if (/^\/(icons\/|manifest\.webmanifest$|pwa\.(css|js)$)/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // 그 밖의 동일 출처 요청은 가로채지 않고 기본 네트워크 처리.
});
