/* 闁诲繐绻愮换妯荤附閺冨牆绾ч柕澶堝€楅崯?閻?Service Worker
 *
 * 闂佺儵鏅╅崰妤呮偉閿濆鏅慨姗嗗亞缁犱粙鎮?PWA 闂佸憡鐟崹浼存偩閵娧勫晳?+ 缂備礁鍊藉畷鐢稿吹鎼淬劌绀傛繝濠傚暟娣囨椽鏌ㄥ☉妯垮闁诡喗鎹囧?*缂傚倷鐒︾换鈧紒妤€顦甸幊?*闁荤姳璁查弲婵嬪极閵堝绠ｇ€瑰嫭婢橀獮銏ゆ煕閿斿搫濡芥俊顐亰閹囧醇濠靛棭鏋€缂備焦妫忛崹顒勫焵? *
 * 婵炴垶鏌ㄩ鍛櫠閻樼粯鍎嶉柛鏇ㄥ亝缂嶆垿鏌? *   app.js 闂佹椿娼块崝鎴濐焽閵堝绠?import 闂佸憡姊绘慨鎯归崶顒€绀傞柕濞炬櫅閸斻儵鎮峰▎蹇旑棞婵炲瓨锚铻ｉ柍銉ㄦ珪閸嬨儵鏌ㄥ☉妯垮鐟滄妸鍛暫濞达綀顫夌粻鎺戔槈閹绢垰浜炬繛鎴炴惄娴滄繆鍟梺绉嗗嫷娈曟俊鍙夋倐瀵喛顦存繛鍫熷灴閺? *   闂佽桨鑳剁换婵嬫煂?SPA 闁诲繐绻愯ぐ澶屾娴兼潙绠伴柛灞剧☉缁旀挳鏌熺€涙澧虫い銏″灦缁嬪宕崟顓狅紳闁汇埄鍨跺鑽ゆ濞嗘垶鍋橀柕濞у啰鐤€婵炴垶鎸绘禍浠嬪焵椤掆偓閺堫剛鈧灚绮撻弻锕傤敊閻ｅ本鈷曢梺鍛婄懃缁夊鑺遍弻銉ノョ€广儱鍟犻崑鎾崇暆閸愵亞顔庨梺鍝勫閸ㄧ敻鍩€椤戣儻鍏岄柡鍜佸亰濡啴锝為钘変壕鐎广儱绻掔粈鍡涙煥? *   闂佸吋婢樻總鏃傜箔閺嶎厼绀勯柣妯夸含椤斿懏绻涚仦绋垮⒉婵犫偓娴ｅ湱顩烽悹浣哥－缁夊潡鏌熼煬鎻掑姦闁轰礁锕獮鎾诲箛椤旇桨绮甸梺? *
 * 闂佺粯绮嶅妯猴耿椤忓牊鍎嶉柛鏇ㄥ幘閹芥粓鏌ｉ敐鍐ㄥ姷缂? *   1. 闂佺粯顨呴悧濠傦耿娴兼潙鐭楅柧姘€婚悷婵嬫煕閹邦剛效婵炵⒈鍓氱粋宥夊传閸曨亞鐭楅梺琛″亾闁荤喐澹嗛崺妤呮⒑閹绘帡鐛滅紒杈ㄧ箞閹虫挾浠﹂悙顑?*闂傚倸鍋嗛崰妤€锕㈤崶顒€绀夐柨娑樺娴?* /api/version 闂?build
 *      闂佹寧绋戝瀵€ild = static 闂佺儵鏅╅崰鏍礊瀹ュ棛鈻?js/css 闂佹眹鍔岀€氼厼銆掗崼鏇炴?mtime闂? *   2. 濠殿噯绲界换鎴︻敃閼测斁鍋撴担鍐棈闁糕晛鎳樺顕€鎳滈悽鍨ラ柣?build闂佹寧绋掔粙鎰博閹绢喖绫嶉柨鏇楀亾鐟滄澘顦靛畷鐘诲冀瑜庨惃鎴炵箾閹捐櫕鍣介柍瑙勭墵楠炲秹鍩€椤掑嫬瀚夊璺侯槺閻熷綊鏌涢弮鎾剁？缂佹唻濡囬埀顒佺⊕閿曨偆妲? *      濡ょ姷鍋涢悥濂稿焵椤掍焦鐨戦柣鎿勭節楠炲秹鍩€椤掑嫬瀚夊璺侯儏閳數鈧鍠掗崑鎾绘煟閵娿儱顏柕鍡楊樀濡啴濮€閻樿尙鍘遍梺鍝勫€块。锔剧博閺夋垟鏋? *   3. 闂傚倸鐗婇悷锕傚焵椤戞寧绁扮紒渚囧亜閳瑰啴骞囬鍓х紓鍌欑劍缁牏妲愰銏犵闁割偒鍓涚粣妤呮煕閿斿搫濡块柛銈呴叄瀵噣鎳滈崹顐敵闁哄鏅滅划宥団偓锝勭窔瀵敻鍩€椤掑嫬妫橀柟娈垮枟閻ｉ亶鏌ㄥ☉妯绘拱闁哄苯娲ㄧ槐鏃堝箣閻愬樊鏋€闂佹悶鍎抽崑銈夊焵椤戣棄浜剧紓鍌氬€归幐鎼佹偤? *   4. SW 闂佺厧顨庢禍锝夋閳哄懏鍋?updateViaCache:'none' 濠电偛顦崝宀勫船娴犲鏅悘鐐靛亾閺嗩參鎮楅悷鎵伇闁绘繃鐩畷姘舵嚒閵堝棙娅㈤梺? */

const VERSION = 'xyll-v239';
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
/* 闁诲海鎳撻ˇ鎶剿?/ 濠电姷顣介崑鎾寸箾?                                                        */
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
      // 濠电偞鎸搁幊蹇曟暜閳ь剟鏌熺喊妯轰壕闂佸搫鐗嗛ˇ鏉课涢锔藉亱闁割偆鍠愰幏閬嶆煟閵娿儱顏紒鎲嬪閳ь剚绋掗敃顐ゆ濞嗘劗鈹嶆繝闈涚墛濞堝瞼鎲搁悧鍫熷碍濠⒀呭█閹囧醇閻斿憡瀚?+ 闂佺绻愰崯鈺傜┍婵犲洤绠掓い鏍ュ€楃粈?      const keys = await caches.keys();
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
/* 闂佺粯顨呴悧濠傦耿閺夎娑㈠焵椤掆偓闇夐悗锝呭缁愭uild 闂佸憡鐟︾湁缂侇煉绱曟禍鍛婃綇閵娧屼紩缂傚倸鍊归幐鎼佹偤閵娾晝宓侀柛顐ｆ磵閸嬫挸顫濇潏鈺佸绩婵＄偑鍊楅弫璇差焽娴兼潙绀嗛梺鍨儐閻撯偓                            */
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

      // 闂佺粯顨呴悧濠傦耿娴兼潙鐭楁俊顖氭贡閸熷﹪鏌ㄥ☉娆戭暡缂佹柨顭烽獮鎺撳緞婢跺瞼鎳濋梺鍛婃缁辨洜妲愰敂閿亾濞戞瑱鍏紒杈ㄧ箞瀹曪綁顢旈崱妯荤暚婵炴垶鎸搁鍡椼€掗崼鏇炴?build 闂佸搫绉村ú鈺咁敊?      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== META_CACHE).map((k) => caches.delete(k)),
      );
      const meta2 = await caches.open(META_CACHE);
      await meta2.put(BUILD_KEY, new Response(build));

      // 闂備緡鍋呭銊╂偂閿熺姴绠ラ柍褜鍓熷鍨緞鐎ｎ亖鍙洪悗娈垮枓閸嬫捇鏌ｉ妸銉ヮ伃闁靛棗顦靛Λ鍐閻樿尙鍘遍梺鍝勫€块。锔剧博閺夋垟鏋?      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clientsList.forEach((c) => {
        try {
          c.postMessage({ type: 'build-changed', build });
        } catch (e) {
          /* ignore */
        }
      });
    } catch (e) {
      /* 缂備礁鍊藉畷鐢稿吹鎼淬劌绠ｉ柡宥冨妼婢跺秹鏌涘▎娆戝埌缂佽鲸鎸鹃弫顕€妫冮埡鍐崶闁荤姴鎼悿鍥╂崲閸愵喗鍋嬮柛顐ゅ枑閹疯鲸淇婇鐔蜂壕濠电偞娼欓鎴犳濠靛洨鈻旂€广儱鎳庨〃娑㈡煕濠靛棛校妞ゆ帗绮庨弫顕€宕ㄦ繝鍕╁仸闁?*/
    } finally {
      checking = null;
    }
  })();
  return checking;
}

/* ------------------------------------------------------------------ */
/* 闁荤姴娲弨閬嶆儑娴兼潙绠柨鏃囨閻?                                                           */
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

  // API闂侀潧妫斿鎺旂箔閸屾稑顕遍柣妯挎珪閻庮喖霉閻樿櫣鍫柍褜鍏涚拋顤?闂佺厧顨庢禍锝夋閳哄懏鏅慨姗嗗亞椤忚京鈧灚婢橀鍕箔婢跺瞼纾介柟鎯х－閹界娀鏌ㄥ☉妯绘拱婵℃鐗婂璇差煥閸℃碍宸㈢紓鍌氬暞閸ㄥ湱鍒?  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/files/') ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  // 闁诲簼绲绘竟鍫ュ春閸涱垱瀚氶梺鍨儑濠€鎾煥濞戞瑦鐨戠紓宥咁槺缁辨帒顭ㄩ埀顒傛椤撱垹绀傞柛顐墰缁€鍕偨椤栥倗鐣崇紒澶嬫尦瀵喚鎷嬮崷顓狀槴闂佹寧绋戦懟顖炲Φ閹寸姵瀚婚柕澶堝劜缁€鈧梻渚囧亐閸嬫挾绱撻崒娑欏碍闁宦板妽閿涘啴寮介婧惧亾?  if (req.mode === 'navigate') {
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
    // 婵＄偑鍊涘銊х矚鐠轰綍娑㈠焵椤掑嫬钃熼柕澹喚鏆梺鍝勭墱閸撱劎妲愬▎鎰枖鐎广儱顦伴埢搴♀攽婢跺苯浠滈柟濂告敱閹棃寮幘鍓侇槴
    event.waitUntil(ensureFresh());
    return;
  }

  // 闂傚倸鐗婇悷锕傚焵椤戞寧绁扮紒渚囧亜閳瑰啴骞囬崜浣虹崶缂傚倸鍟崹鍦垝閼搁潧顕辨俊顖氭惈鐢?+ 闂佸憡鍔栭悷褏妲愰敂閿亾?+ 闂佸搫鍋嗛崢鍓х礊婢舵劕绀傛繝濠傚暟娣?  if (url.pathname.startsWith('/static/')) {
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
/* 濠电偞鍨甸悧濠冨閸涘瓨鏅慨妯诲墯閸炪劎绱掑☉姗嗘Ц缂佸墎鍠愮粙澶愵敇閻樺磭鏆犻梺?SW 缂備焦鏌ㄩ鍛暤閸℃稑绠抽柕澹苯鎮?                                       */
/* ------------------------------------------------------------------ */

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'skip-waiting') self.skipWaiting();
});
