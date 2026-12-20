/* 鐏忓繘濂旈弶銉ょ啊 璺?Service Worker
 *
 * 閻╊喗鐖ｉ敍姘箽鐠?PWA 閸欘垰鐣ㄧ憗?+ 缁傝崵鍤庨崗婊冪俺閿涘苯鎮撻弮?*缂佹繀绗夐懗?*鐠佲晝鏁ら幋宄板幢閸︺劍妫悧鍫濆缁旑垬鈧? *
 * 娑斿澧犻惃鍕綑閿? *   app.js 閻劑娼ら幀?import 閸旂姾娴囬崗銊╁劥鐟欏棗娴樺Ο鈥虫健閿涘苯褰х憰浣规箒娑撯偓娑擃亝膩閸ф妲搁弮褏娈戦敍? *   閺佺繝閲?SPA 鐏忓彉绱伴幐鍌涘竴閹存牞顢戞稉鍝勭磽鐢潻绱欑悰銊у箛娑撴亽鈧本瀵滈柦顔界梾閸欏秴绨查妴宥冣偓宀冪箷閺勵垵鈧胶鏅棃顫偓宥忕礆閿? *   閼板奔绗栭崙鐘辩濞屸剝婀佹禒璁崇秿閹躲儵鏁婇幓鎰仛閵? *
 * 閻滄澘婀惃鍕摜閻ｃ儻绱? *   1. 閻楀牊婀伴崣铚傜瑝閸愬秹娼禍鍝勪紣閺€鐟扮埗闁插骏绱濋懓灞炬Ц**闂傤喗婀囬崝锛勵伂** /api/version 閹?build
 *      閿涘潌uild = static 閻╊喖缍嶆稉?js/css 閻ㄥ嫭娓堕弬?mtime閿? *   2. 濮ｅ繑顐肩€佃壈鍩呴弮鑸电槷鐎?build閿涙稐绔撮弮锕€褰夐崠鏍ф皑濞撳懐鈹栭幍鈧張澶夌瑹閸旓紕绱︾€涙﹫绱? *      楠炲爼鈧氨鐓￠幍鈧張澶嬪ⅵ瀵偓閻ㄥ嫰銆夐棃銏犲煕閺傞绔村▎? *   3. 闂堟瑦鈧浇绁┃鎰秹缂佹粈绱崗鍫窗閸︺劎鍤庨弮鑸垫鏉╂粍瀣侀張鈧弬鎵畱閿涘本鏌囩純鎴炲閸ョ偤鈧偓缂傛挸鐡? *   4. SW 閼奉亣闊╅悽?updateViaCache:'none' 濞夈劌鍞介敍灞炬暭鐎瑰瞼鐝涢崚鑽ゆ晸閺? */

const VERSION = 'xyll-v214';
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
/* 鐎瑰顥?/ 濠碘偓濞?                                                        */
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
      // 濞撳懏甯€閹碘偓閺堝妫悧鍫熸拱閻ㄥ嫮绱︾€涙﹫绱欐穱婵堟殌瑜版挸澧犻悧鍫熸拱 + 閸忓啩淇婇幁顖ょ礆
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
/* 閻楀牊婀板Λ鈧ù瀣剁窗build 閸欐ü绨＄亸杈ㄧ缂傛挸鐡ㄩ獮鍫曗偓姘辩叀妞ょ敻娼伴崚閿嬫煀                            */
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

      // 閻楀牊婀伴崣妯圭啊閿涙碍绔婚幒澶夌瑹閸旓紕绱︾€涙﹫绱濋崣顏嗘殌娑撳娓堕弬?build 閺嶅洩顔?      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== META_CACHE).map((k) => caches.delete(k)),
      );
      const meta2 = await caches.open(META_CACHE);
      await meta2.put(BUILD_KEY, new Response(build));

      // 闁氨鐓￠幍鈧張澶嬪ⅵ瀵偓閻ㄥ嫰銆夐棃銏犲煕閺傞绔村▎?      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clientsList.forEach((c) => {
        try {
          c.postMessage({ type: 'build-changed', build });
        } catch (e) {
          /* ignore */
        }
      });
    } catch (e) {
      /* 缁傝崵鍤庨幋鏍ㄥ复閸欙絽绱撶敮闈╃窗鐠哄疇绻冮悧鍫熸拱濡偓濞村绱濇稉宥呭閸濆秵顒滅敮鍛婄セ鐟?*/
    } finally {
      checking = null;
    }
  })();
  return checking;
}

/* ------------------------------------------------------------------ */
/* 鐠囬攱鐪伴幏锔藉焻                                                            */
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

  // API閵嗕椒绗傛导鐘虫瀮娴犺翰鈧讣W 閼奉亣闊╅敍姘瀵板绗夌紓鎾崇摠閿涘本妗堟潻婊嗚泲缂冩垹绮?  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/files/') ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  // 鐎佃壈鍩呯拠閿嬬湴閿涙氨缍夌紒婊€绱崗鍫礄鐢箒绉撮弮璁圭礆閿涘苯銇戠拹銉ユ礀闁偓缂傛挸鐡ㄦ＃鏍€?  if (req.mode === 'navigate') {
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
    // 妞よ桨绌跺Λ鈧弻銉у閺堫剨绱欐稉宥夋▎婵夌偛鎼锋惔鏃撶礆
    event.waitUntil(ensureFresh());
    return;
  }

  // 闂堟瑦鈧浇绁┃鎰剁窗缂冩垹绮舵导妯哄帥 + 閸愭瑧绱︾€?+ 閺傤厾缍夐崗婊冪俺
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
/* 濞戝牊浼呴敍姘愁唨缁涘绶熸稉顓犳畱閺?SW 缁斿宓嗛幒銉ь吀                                        */
/* ------------------------------------------------------------------ */

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'skip-waiting') self.skipWaiting();
});
