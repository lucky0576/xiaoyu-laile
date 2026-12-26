/* 闂佽绻愮换鎰崲濡崵闄勯柡鍐ㄧ墕缁狙囨煏婢跺牆鈧宕?闁?Service Worker
 *
 * 闂備胶鍎甸弲鈺呭窗濡ゅ懏鍋夐柨婵嗩槹閺咁剚鎱ㄥ鍡椾簽缂佺姳绮欓幃?PWA 闂備礁鎲￠悷顖炲垂娴煎瓨鍋╅柕濞у嫬鏅?+ 缂傚倷绀侀崐钘夌暦閻㈢鍚归幖娣妼缁€鍌涚節婵犲倸鏆熷ǎ鍥ㄦそ閺屻劌鈽夊Ο鍨伃闂佽鍠楅幑鍥ь嚕?*缂傚倸鍊烽悞锔炬崲閳ь剛绱掑Δ鈧ˇ鐢稿箠?*闂佽崵濮崇拋鏌ュ疾濠靛鏋侀柕鍫濐槸缁狅絿鈧懓瀚姗€鐛姀銈嗙厱闁挎柨鎼俊鑺ヤ繆椤愵偄浜伴柟顔ㄥ洤閱囨繝闈涙－閺嬧偓缂傚倷鐒﹀Λ蹇涘垂椤掑嫬鐒? *
 * 濠电偞鍨堕弻銊╊敄閸涱喗娅犻柣妯肩帛閸庡秹鏌涢弴銊ヤ簼缂傚秵鍨块弻? *   app.js 闂備焦妞垮鍧楀礉閹存繍鐒介柕鍫濐槸缁?import 闂備礁鎲″缁樻叏閹灐褰掑炊椤掆偓缁€鍌炴煏婵炵偓娅呴柛鏂诲劦閹嘲鈻庤箛鏃戞濠电偛鐡ㄩ敋閾伙綁鏌嶉妷銊︾彧闁稿鍎甸弻銊モ槈濡灝顏悷婊勫Ω閸涱喖鏆繛杈剧秬椤绮婚幒鎴旀闁圭虎鍨版禍鐐箾閹寸偞鎯勫ù婊勭箚閸燁垶姊虹粔鍡楀濞堟洘淇婇崣澶嬪€愮€殿噮鍠涢ˇ瀛樼箾閸喎鐏撮柡? *   闂備浇妗ㄩ懗鍓佹崲濠靛鐓?SPA 闂佽绻愮换鎰亹婢跺本顫曞ù鍏兼綑缁犱即鏌涚仦鍓р槈缂佹梹鎸抽弻鐔衡偓娑欘焽婢ц櫕銇勯姀鈥崇仸缂佸顦靛畷顐﹀礋椤撶媴绱抽梺姹囧焺閸ㄨ泛顭囬懡銈嗩潟婵炲棙鍨堕崑姗€鏌曟繛褍鍟伴悿鈧┑鐐村灦閹哥粯绂嶆禒瀣劦妞ゆ巻鍋撻柡鍫墰閳ь剙鐏氱划鎾诲蓟閿曞偆鏁婇柣锝呮湰閳锋洟姊洪崨濠勬噧缂佸顕懞閬嶅蓟閵夈儙銉р偓骞垮劚閸熺娀宕戦幘宕囨殕闁告劦浜為搴ㄦ⒑閸濆嫬顏撮柛銊ф暬閸┾偓妞ゆ垼鍎婚崗宀勬煛閸滀礁浜版俊顐㈠暣閿濈偤顢栭挊澶夊閻庡箍鍎辩换鎺旂矆閸℃稒鐓? *   闂備礁鍚嬪妯荤附閺冨倻绠旈柡宥庡幖缁€鍕煟濡じ鍚い鏂挎噺缁绘稓浠︾粙鍨拤濠电姭鍋撳ù锝呮贡椤╃兘鎮规担鍝ワ紞缂佸娼￠弻鐔肩叕閹绘帒濮﹂梺杞扮閿曨亪鐛幘璇茬疀妞ゆ棁妗ㄧ划鐢告⒑? *
 * 闂備胶绮划宥咁熆濡尨鑰挎い蹇撶墛閸庡秹鏌涢弴銊ュ箻闁硅姤绮撻弻锝夋晲閸愩劌濮风紓? *   1. 闂備胶绮〃鍛存偋婵犲偊鑰垮ù鍏兼綑閻鏌у顒€鈧鎮峰┑瀣厱闁归偊鍓涙晥濠电偟鈷堥崜姘辩矉瀹ュ浼犻柛鏇ㄤ簽閻姊虹悰鈥充壕闂佽崵鍠愭竟鍡涘春濡ゅ懏鈷戦柟缁樺浮閻涙粎绱掓潏銊х疄闁硅櫕鎸炬禒锕傛倷椤?*闂傚倸鍊搁崑鍡涘窗濡も偓閿曘垽宕堕鈧粈澶愭煥濞戞ê顏村ù?* /api/version 闂?build
 *      闂備焦瀵х粙鎴濐焽鐎碘偓ild = static 闂備胶鍎甸弲鈺呭窗閺嶎偆绀婄€广儱妫涢埢?js/css 闂備焦鐪归崝宀€鈧凹鍘奸妴鎺楀醇閺囩偞顥?mtime闂? *   2. 婵犳鍣徊鐣屾崲閹达富鏁冮柤娴嬫杹閸嬫挻鎷呴崘顭戞闂佺硶鏅涢幊妯侯嚕椤曗偓閹虫粓鎮介崹顐嶃儵鏌?build闂備焦瀵х粙鎺旂矙閹邦喚鍗氶柟缁㈠枛缁秹鏌ㄩ弴妤€浜鹃悷婊勬緲椤﹂潧鐣烽悩璇插唨鐟滃酣鎯冮幋鐐电闁规崘娅曢崳浠嬫煃鐟欏嫮澧垫鐐茬Ч閸┾偓妞ゆ帒瀚€氬顭跨捄渚Ш闁荤喎缍婇弻娑㈠籍閹惧墎锛熺紓浣瑰敾婵″洭鍩€椤掍胶鈯曢柨鏇ㄥ亞濡? *      婵°倗濮烽崑娑㈡偉婵傜鐒垫い鎺嶇劍閻ㄦ垿鏌ｉ幙鍕瘈妤犵偛绉归崺鈧い鎺戝鐎氬顭跨捄渚剰闁愁亞鏁搁埀顒侇問閸犳帡宕戦幘缁樼厽闁靛鍎遍顓㈡煏閸℃妯€婵☆偄鍟存慨鈧柣妯垮皺閸橀亶姊洪崫鍕偓鍧椼€傞敂鍓у崥闁哄鍨熼弸? *   3. 闂傚倸鍊搁悧濠囨偡閿曞倸鐒垫い鎴炲缁佹壆绱掓笟鍥т簻闁崇懓鍟撮獮鍥敊閸擃灝褏绱撻崒娆戝妽缂侇喖鐗忓Σ鎰邦敇閵忕姷顦ч梺鍓插亽閸撴稓绮ｅΔ鍛厱闁挎柨鎼俊鍧楁煕閵堝懘鍙勭€殿噮鍣ｉ幊婊堝垂椤愵偅鏁甸梺鍝勵槴閺呮粎鍒掑鍥ｅ亾閿濆嫮绐旂€殿喚鏁婚崺鈧い鎺戝濡﹢鏌熷▓鍨灍闁伙綁浜堕弻銊モ槈濡粯鎷遍梺鍝勮嫰濞层劎妲愰弮鍫濈闁绘劕妯婇弸鈧梻浣规偠閸庢娊宕戦妶澶婄劦妞ゆ垼妫勬禍鍓х磽閸屾艾鈧綊骞愰幖浣瑰仱? *   4. SW 闂備胶鍘ч〃搴㈢閿濆顥婇柍鍝勬噺閸?updateViaCache:'none' 婵犵數鍋涢ˇ顓㈠礉瀹€鍕埞濞寸姴顑嗛弲顒勬倶閻愰潧浜鹃柡鍡╁弮閹鎮烽幍顔句紘闂佺粯绻冮惄顖氱暦濮樿埖鍤掗柕鍫濇濞呫垽姊? */

const VERSION = 'xyll-v240';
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
/* 闂佽娴烽幊鎾凰囬幎鍓?/ 婵犵數濮烽。浠嬪磻閹惧绠?                                                        */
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
      // 婵犵數鍋為幐鎼佸箠韫囨洘鏆滈柍褜鍓熼弻鐔哄枈濡桨澹曢梻浣告惈閻楀棝藝閺夎娑㈩敃閿旇棄浜遍梺鍓插亞閸犳劙骞忛柆宥嗙厽闁靛鍎遍顐ょ磼閹插顩柍褜鍓氱粙鎺楁晝椤愩倖顫曟繛鍡樺姉閳瑰秵绻濋棃娑氬婵炲牆鐬奸幉鎼佹偋閸喎纰嶆繝鈷€鍛枅闁诡啫鍥ч唶闁绘柨鎲＄€?+ 闂備胶顭堢换鎰板疮閳哄倻鈹嶅┑鐘叉搐缁犳帗銇勯弽銉モ偓妤冪矆?      const keys = await caches.keys();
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
/* 闂備胶绮〃鍛存偋婵犲偊鑰块柡澶庮嚦濞戙垹鐒垫い鎺嗗亾闂囧鎮楅敐鍛暢缂佹劖顣秛ild 闂備礁鎲￠悷锔炬箒缂備緡鐓夌槐鏇熺閸涘﹥缍囬柕濞у奔绱╃紓鍌氬€搁崐褰掑箰閹间焦鍋ら柕濞炬櫇瀹撲線鏌涢锝嗙５闁稿鎸搁～婵囨綇閳轰礁缁╁┑锛勫亼閸婃寮拠宸劷濞村吋娼欑粈鍡涙⒑閸噮鍎愰柣鎾亾                            */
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

      // 闂備胶绮〃鍛存偋婵犲偊鑰垮ù鍏兼綑閻淇婇姘础闁哥喎锕弻銊モ槈濞嗘埈鏆＄紓浣规煥椤兘鐛幒鎾崇窞濠㈣泛鐬奸幊婵嬫⒑閸涘﹥顥栫紒杈ㄦ礈濡叉劙鏁傞柨顖氫壕婵炴垶鐟遍崗顒傜磼鏉堛劎绠炵€规洩缍侀、鏃堝幢濡崵鏆氬┑鐐村灦閹告悂顢栭崱妞尖偓鎺楀醇閺囩偞顥?build 闂備礁鎼粔鏉懨洪埡鍜佹晩?      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== META_CACHE).map((k) => caches.delete(k)),
      );
      const meta2 = await caches.open(META_CACHE);
      await meta2.put(BUILD_KEY, new Response(build));

      // 闂傚倷绶￠崑鍛潩閵娾晜鍋傞柨鐔哄Т缁犮儵鏌嶈閸撶喎顕ｉ崹顐㈢窞閻庯綆浜栭崣娲倵濞堝灝鏋撻柛瀣崌閺岋綁濡搁妷銉純闂侀潧妫楅ˇ闈浳涢崘顔碱潊闁绘灏欓崢閬嶆⒑閸濆嫬鈧潡銆傞敂鍓у崥闁哄鍨熼弸?      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      clientsList.forEach((c) => {
        try {
          c.postMessage({ type: 'build-changed', build });
        } catch (e) {
          /* ignore */
        }
      });
    } catch (e) {
      /* 缂傚倷绀侀崐钘夌暦閻㈢鍚归幖娣妼缁狅綁鏌″鍐ㄥ濠㈣泛绉归弻娑樷枎濞嗘垵鍩岀紓浣介哺閹搁箖寮鈧Λ鍐煛閸愵亞宕堕梺鑽ゅТ閹碱偊鎮块崶鈺傚床闁告劦鍠楅崑瀣煕椤愩倕鏋戦柟鐤哺娣囧﹪顢曢悢铚傚婵犵數鍋炲娆擃敄閹寸姵顫曟繝闈涙川閳绘梻鈧箍鍎遍幊搴ㄣ€冨☉銏＄厱婵犻潧妫涙牎濡炪倖甯楃划搴ㄥ极椤曗偓瀹曘劍绻濋崟鈺佷桓闂?*/
    } finally {
      checking = null;
    }
  })();
  return checking;
}

/* ------------------------------------------------------------------ */
/* 闂佽崵濮村ú顓㈠绩闁秵鍎戝ù鍏兼綑缁狀垶鏌ㄩ弮鍥棄闁?                                                           */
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

  // API闂備線娼уΛ鏂款渻閹烘梻绠旈柛灞剧☉椤曢亶鏌ｅΟ鎸庣彧闁诲寒鍠栭湁闁绘娅ｉ崼顏堟煃瑜滈崗娑氭媼椤?闂備胶鍘ч〃搴㈢閿濆顥婇柍鍝勬噺閺咁剚鎱ㄥ鍡椾簽妞ゅ繗浜埀顒€鐏氬姗€顢栭崟顓犵當濠㈣泛鐬肩壕浠嬫煙閹咃紞闁圭晫濞€閺屻劌鈽夊Ο缁樻嫳濠碘剝顨呴悧濠傤焽鐠囧樊鐓ラ柛鈩冪瀹搞垻绱撻崒姘殲闁搞劌婀遍崚?  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/files/') ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  // 闂佽绨肩徊缁樼珶閸儱鏄ラ柛娑卞灡鐎氭岸姊洪崹顕呭剳婵犫偓閹绢喗鐓ユ繛鎴炵懄閻ㄦ垹绱撳鍜佹Ш缂佽鲸甯掗…銊╁焵椤掑倹顫曟い鎾卞灩缁€鍌炴煕椤愵偄澧扮紒鈧崟顖涘仺妞ゆ牓鍊楅悾宕囩磼婢跺灏︾€殿噮鍠氶幏瀣捶椤撶媭妲撮梻浣瑰缁嬫垿鎳熼鐐参﹂柟瀵稿У鐎氬鏌曟径鍫濆姕缂佲偓閳ь剟姊绘笟鍥т簮闁稿鎸剧槐鎾诲磼濞戞瑥纰嶉梺瀹︽澘濡介柨娑樺暣瀵粙顢樺┃鎯т壕?  if (req.mode === 'navigate') {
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
    // 濠碉紕鍋戦崐娑橆浖閵娧呯煔閻犺桨缍嶅☉銏犵劦妞ゆ帒瀚拑鐔兼煏婢诡垰鍠氶弳顓㈡⒑閸濆嫮澧遍柛鎾卞妿濡叉劕鈻庨幇顔规灃閻庡箍鍎遍ˇ浼村煝鎼粹檧鏀藉璺鸿嫰娴犳粓鏌熸總鍛婃暠闁诡垱妫冨顕€骞橀崜渚囨Т
    event.waitUntil(ensureFresh());
    return;
  }

  // 闂傚倸鍊搁悧濠囨偡閿曞倸鐒垫い鎴炲缁佹壆绱掓笟鍥т簻闁崇懓鍟撮獮鍥礈娴ｈ櫣宕剁紓鍌氬€搁崯顖炲垂閸︻厼鍨濋柤鎼佹涧椤曡鲸淇婇姘儓閻?+ 闂備礁鎲￠崝鏍偡瑜忓Σ鎰版晜闁款垰浜?+ 闂備礁鎼崑鍡涘储閸撗呯濠㈣埖鍔曠粈鍌涚節婵犲倸鏆熷ǎ?  if (url.pathname.startsWith('/static/')) {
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
/* 婵犵數鍋為崹鐢告偋婵犲啫顕遍柛娑樼摠閺咁剚鎱ㄥΟ璇插闁哥偑鍔庣槐鎺戔槈濮楀棙笑缂備礁澧庨崰鎰矙婢舵劦鏁囬柣妯虹－閺嗙娀姊?SW 缂傚倷鐒﹂弻銊╊敄閸涱厾鏆ら柛鈩冪☉缁犳娊鏌曟竟顖氳嫰閹?                                       */
/* ------------------------------------------------------------------ */

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'skip-waiting') self.skipWaiting();
});
