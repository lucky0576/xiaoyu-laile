/* 灏忛奔鏉ヤ簡 路 Service Worker
 *
 * 鐩爣锛氫繚璇?PWA 鍙畨瑁?+ 绂荤嚎鍏滃簳锛屽悓鏃?*缁濅笉鑳?*璁╃敤鎴峰崱鍦ㄦ棫鐗堝墠绔€? *
 * 涔嬪墠鐨勫潙锛? *   app.js 鐢ㄩ潤鎬?import 鍔犺浇鍏ㄩ儴瑙嗗浘妯″潡锛屽彧瑕佹湁涓€涓ā鍧楁槸鏃х殑锛? *   鏁翠釜 SPA 灏变細鎸傛帀鎴栬涓哄紓甯革紙琛ㄧ幇涓恒€屾寜閽病鍙嶅簲銆嶃€岃繕鏄€佺晫闈€嶏級锛? *   鑰屼笖鍑犱箮娌℃湁浠讳綍鎶ラ敊鎻愮ず銆? *
 * 鐜板湪鐨勭瓥鐣ワ細
 *   1. 鐗堟湰鍙蜂笉鍐嶉潬浜哄伐鏀瑰父閲忥紝鑰屾槸**闂湇鍔＄** /api/version 鎷?build
 *      锛坆uild = static 鐩綍涓?js/css 鐨勬渶鏂?mtime锛? *   2. 姣忔瀵艰埅鏃舵瘮瀵?build锛涗竴鏃﹀彉鍖栧氨娓呯┖鎵€鏈変笟鍔＄紦瀛橈紝
 *      骞堕€氱煡鎵€鏈夋墦寮€鐨勯〉闈㈠埛鏂颁竴娆? *   3. 闈欐€佽祫婧愮綉缁滀紭鍏堬細鍦ㄧ嚎鏃舵案杩滄嬁鏈€鏂扮殑锛屾柇缃戞墠鍥為€€缂撳瓨
 *   4. SW 鑷韩鐢?updateViaCache:'none' 娉ㄥ唽锛屾敼瀹岀珛鍒荤敓鏁? */

const VERSION = 'xyll-v243';
const STATIC_CACHE = VERSION + '-static';
const META_CACHE = 'xyll-meta';
const BUILD_KEY = '/__xyll_build';
const CACHE_PREFIX = 'xyll-';

const NET_TIMEOUT = 4500;

const PRECACHE = [
  '/static/manifest.webmanifest',
  '/static/icon-192.png',
  '/static/icon-512.png',
  '/static/icon-180.png',
];

/* ------------------------------------------------------------------ */
/* 瀹夎 / 婵€娲?                                                        */
/* ------------------------------------------------------------------ */

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE).catch(() => {}))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // 娓呮帀鎵€鏈夋棫鐗堟湰鐨勭紦瀛橈紙淇濈暀褰撳墠鐗堟湰 + 鍏冧俊鎭級
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== STATIC_CACHE && k !== META_CACHE)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

/* ------------------------------------------------------------------ */
/* 鐗堟湰妫€娴嬶細build 鍙樹簡灏辨竻缂撳瓨骞堕€氱煡椤甸潰鍒锋柊                            */
/* ------------------------------------------------------------------ */

let checking = null;

async function ensureFresh() {
  if (checking) return checking;
  checking = (async () => {
    try {
      const res = await fetch('/api/version', { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      const build = (json && json.data && json.data.build) || '';
      if (!build) return;

      const meta = await caches.open(META_CACHE);
      const old = await meta.match(BUILD_KEY);
      const oldBuild = old ? await old.text() : '';

      if (!oldBuild) {
        await meta.put(BUILD_KEY, new Response(build));
        return;
      }
      if (oldBuild === build) return;

      // 鐗堟湰鍙樹簡锛氭竻鎺変笟鍔＄紦瀛橈紝鍙暀涓嬫渶鏂?build 鏍囪
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== META_CACHE).map((k) => caches.delete(k)),
      );
      const meta2 = await caches.open(META_CACHE);
      await meta2.put(BUILD_KEY, new Response(build));

      // 閫氱煡鎵€鏈夋墦寮€鐨勯〉闈㈠埛鏂颁竴娆?      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clientsList.forEach((c) => {
        try {
          c.postMessage({ type: 'build-changed', build });
        } catch (e) {
          /* ignore */
        }
      });
    } catch (e) {
      /* 绂荤嚎鎴栨帴鍙ｅ紓甯革細璺宠繃鐗堟湰妫€娴嬶紝涓嶅奖鍝嶆甯告祻瑙?*/
    } finally {
      checking = null;
    }
  })();
  return checking;
}

/* ------------------------------------------------------------------ */
/* 璇锋眰鎷︽埅                                                            */
/* ------------------------------------------------------------------ */

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  // API銆佷笂浼犳枃浠躲€丼W 鑷韩锛氫竴寰嬩笉缂撳瓨锛屾案杩滆蛋缃戠粶
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/files/') ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  // 瀵艰埅璇锋眰锛氱綉缁滀紭鍏堬紙甯﹁秴鏃讹級锛屽け璐ュ洖閫€缂撳瓨棣栭〉
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await withTimeout(fetch(req), NET_TIMEOUT);
          return fresh;
        } catch (e) {
          const cached = await caches.match('/');
          return cached || Response.error();
        }
      })(),
    );
    // 椤轰究妫€鏌ョ増鏈紙涓嶉樆濉炲搷搴旓級
    event.waitUntil(ensureFresh());
    return;
  }

  // 闈欐€佽祫婧愶細缃戠粶浼樺厛 + 鍐欑紦瀛?+ 鏂綉鍏滃簳
  if (url.pathname.startsWith('/static/')) {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.status === 200 && fresh.type === 'basic') {
            const copy = fresh.clone();
            caches.open(STATIC_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return fresh;
        } catch (e) {
          const cached = await caches.match(req);
          if (cached) return cached;
          return new Response('', { status: 504, statusText: 'offline' });
        }
      })(),
    );
  }
});

/* ------------------------------------------------------------------ */
/* 娑堟伅锛氳绛夊緟涓殑鏂?SW 绔嬪嵆鎺ョ                                        */
/* ------------------------------------------------------------------ */

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'skip-waiting') self.skipWaiting();
});
