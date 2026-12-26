/* 閻忓繐绻樻總鏃堝级閵夈倗鍟?鐠?Service Worker
 *
 * 闁烩晩鍠楅悥锝夋晬濮橆偆绠介悹?PWA 闁告瑯鍨伴悾銊ф啑?+ 缂佸倽宕甸崵搴ㄥ礂濠婂啰淇洪柨娑樿嫰閹捇寮?*缂備焦绻€缁楀鎳?*閻犱讲鏅濋弫銈夊箣瀹勬澘骞㈤柛锔哄妽濡偊鎮ч崼婵嗩枀缂佹棏鍨埀? *
 * 濞戞柨顑呮晶鐘绘儍閸曨偅缍戦柨? *   app.js 闁活潿鍔戝銈夊箑?import 闁告梻濮惧ù鍥礂閵娾晛鍔ラ悷娆忔濞存ê螣閳ヨ櫕鍋ラ柨娑樿嫰瑜把呮啺娴ｈ绠掑☉鎾亾濞戞搩浜濊啯闁秆勵殕濡叉悂寮濞堟垿鏁? *   闁轰胶绻濋柌?SPA 閻忓繐褰夌槐浼村箰閸屾稑绔撮柟瀛樼墳椤㈡垶绋夐崫鍕＝閻㈩垶娼荤槐娆戞偘閵娧冪疀濞戞挻浜介埀顒€鏈€垫粓鏌﹂鐣屾⒕闁告瑥绉寸花鏌ュΥ瀹ュ啠鍋撳畝鍐闁哄嫷鍨甸埀顑胯兌閺咁偊妫冮～顑藉亾瀹ュ繒绀嗛柨? *   闁兼澘濂旂粭鏍礄閻樿京顔呮繛灞稿墲濠€浣圭鐠佸磭绉块柟韬插劦閺佸﹪骞撻幇顔轰粵闁? *
 * 闁绘粍婢樺﹢顏堟儍閸曨厾鎽滈柣锝冨劵缁? *   1. 闁绘鐗婂﹢浼村矗閾氬倻鐟濋柛鎰Ч濞碱剚绂嶉崫鍕矗闁衡偓閻熸壆鍩楅梺鎻掗獜缁辨繈鎳撶仦鐐?*闂傚偆鍠楀﹢鍥礉閿涘嫷浼?* /api/version 闁?build
 *      闁挎稑娼寀ild = static 闁烩晩鍠栫紞宥嗙▔?js/css 闁汇劌瀚〒鍫曞棘?mtime闁? *   2. 婵絽绻戦鑲┾偓浣冨閸╁懘寮懜鐢垫Х閻?build闁挎稒绋愮粩鎾籍閿曗偓瑜板宕犻弽褎鐨戞繛鎾虫噽閳规牠骞嶉埀顒勫嫉婢跺鐟归柛鏃撶磿缁憋妇鈧稒锕槐? *      妤犵偛鐖奸埀顒佹皑閻擄繝骞嶉埀顒勫嫉婢跺鈪电€殿喒鍋撻柣銊ュ閵嗗妫冮姀鐘茬厱闁哄倿顣︾粩鏉戔枎? *   3. 闂傚牊鐟﹂埀顑挎祰缁侇偄鈹冮幇顔剧Ч缂備焦绮堢槐顓㈠礂閸剛绐楅柛锔哄妿閸ゅ酣寮懜鍨攳閺夆晜绮嶇€ｄ線寮甸埀顒勫棘閹殿喗鐣遍柨娑樻湰閺屽洨绱旈幋鐐差枀闁搞儳鍋ら埀顑藉亾缂傚倹鎸搁悺? *   4. SW 闁煎浜ｉ棅鈺呮偨?updateViaCache:'none' 婵炲鍔岄崬浠嬫晬鐏炵偓鏆悗鐟扮灱閻濇盯宕氶懡銈嗘櫢闁? */

const VERSION = 'xyll-v238';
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
/* 閻庣懓顦抽ˉ?/ 婵犵鍋撴繛?                                                        */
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
      // 婵炴挸鎳忕敮鈧柟纰樺亾闁哄牆顦板Λ顐︽偋閸喐鎷遍柣銊ュ缁憋妇鈧稒锕槐娆愮┍濠靛牊娈岀憸鐗堟尭婢х娀鎮ч崼鐔告嫳 + 闁稿繐鍟╂穱濠囧箒椤栥倗绀?      const keys = await caches.keys();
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
/* 闁绘鐗婂﹢鏉课涢埀顒€霉鐎ｅ墎绐梑uild 闁告瑦眉缁紕浜告潏銊ь伕缂傚倹鎸搁悺銊╃嵁閸洍鍋撳杈╁弨濡炪倗鏁诲浼村礆闁垮鐓€                            */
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

      // 闁绘鐗婂﹢浼村矗濡湱鍟婇柨娑欑缁斿骞掓径澶岀懝闁告棑绱曠槐锔锯偓娑欙公缁辨繈宕ｉ鍡樻畬濞戞挸顑嗗〒鍫曞棘?build 闁哄秴娲╅?      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== META_CACHE).map((k) => caches.delete(k)),
      );
      const meta2 = await caches.open(META_CACHE);
      await meta2.put(BUILD_KEY, new Response(build));

      // 闂侇偅姘ㄩ悡锟犲箥閳ь剟寮垫径瀣叺鐎殿喒鍋撻柣銊ュ閵嗗妫冮姀鐘茬厱闁哄倿顣︾粩鏉戔枎?      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clientsList.forEach((c) => {
        try {
          c.postMessage({ type: 'build-changed', build });
        } catch (e) {
          /* ignore */
        }
      });
    } catch (e) {
      /* 缂佸倽宕甸崵搴ㄥ箣閺嶃劌澶嶉柛娆欑到缁辨挾鏁棃鈺冪獥閻犲搫鐤囩换鍐偋閸喐鎷辨俊顐熷亾婵炴潙顑戠槐婵囩▔瀹ュ懎顨涢柛婵嗙У椤掓粎鏁崨濠勩偦閻?*/
    } finally {
      checking = null;
    }
  })();
  return checking;
}

/* ------------------------------------------------------------------ */
/* 閻犲洭鏀遍惇浼村箯閿旇棄鐒?                                                           */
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

  // API闁靛棔妞掔粭鍌涘閻樿櫕鐎ù鐘虹堪閳ь兛璁 闁煎浜ｉ棅鈺呮晬濮橆偆顏辩€垫澘顑勭粭澶岀磽閹惧磭鎽犻柨娑樻湰濡楀牊娼诲鍡氭巢缂傚啯鍨圭划?  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/files/') ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  // 閻庝絻澹堥崺鍛嫚闁垮婀撮柨娑欐皑缂嶅绱掑鈧槐顓㈠礂閸剛绀勯悽顖ょ畳缁夋挳寮拋鍦闁挎稑鑻妵鎴犳嫻閵夈儲绀€闂侇偀鍋撶紓鍌涙尭閻°劍锛冮弽顓溾偓?  if (req.mode === 'navigate') {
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
    // 濡炪倛妗ㄧ粚璺何涢埀顒勫蓟閵壯冾暭闁哄牜鍓ㄧ槐娆愮▔瀹ュ鈻庡┑澶屽仜閹奸攱鎯旈弮鎾剁
    event.waitUntil(ensureFresh());
    return;
  }

  // 闂傚牊鐟﹂埀顑挎祰缁侇偄鈹冮幇鍓佺獥缂傚啯鍨圭划鑸靛濡搫甯?+ 闁告劖鐟х槐锔锯偓?+ 闁哄偆鍘剧紞澶愬礂濠婂啰淇?  if (url.pathname.startsWith('/static/')) {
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
/* 婵炴垵鐗婃导鍛存晬濮樻剚鍞ㄧ紒娑橆槸缁剁喐绋夐鐘崇暠闁?SW 缂佹柨顑呭畵鍡涘箳閵壯屽悁                                        */
/* ------------------------------------------------------------------ */

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'skip-waiting') self.skipWaiting();
});
