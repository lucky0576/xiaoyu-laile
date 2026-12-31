/**
 * 小鱼来了 — 前端应用外壳（路由 + 布局 + 实时通道）
 */
import { service, store, isLoggedIn } from './api.js';
import * as ui from './ui.js';
import { installErrorReport } from './error-report.js';
import { withSlogan, setIcpNotice } from './slogan.js';
import * as i18n from './i18n.js';
import * as adsRuntime from './ads.js';
/*
 * 视图模块全部改成「按需加载」。
 *
 * 之前这里是 20 个静态 import，浏览器必须先下完所有视图才能启动 ——
 * 首页要看项目列表，却被迫连「发布页 128KB」「我的 93KB」一起下。
 * 实测首屏 55 个 JS 请求 / 244KB，跨境 1.6Mbps 下非常明显。
 *
 * 现在只静态加载首页（首屏必须），其余等你真的切到那个路由才去拉，
 * 用一个 Proxy 包成「看起来还是模块」的样子，调用处不用改。
 */
/*
 * 系统原生分享（navigator.share）统一追加宣传语。
 * 各页面直接调 navigator.share 的地方很多，这里集中兜底，
 * 避免以后新增页面又漏掉。
 */
function installNativeShareSlogan() {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    const nativeShare = navigator.share.bind(navigator);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: async (data = {}) => {
        const next = { ...data };
        // 只分享文件（例如海报）时不动；文字/链接分享统一加宣传语
        if (!(next.files && next.files.length)) {
          next.text = withSlogan(next.text || '');
        }
        return nativeShare(next);
      },
    });
  } catch { /* 浏览器不允许改写时忽略 */ }
}
installNativeShareSlogan();

/*
 * 全站项目卡片分享：一个 document 级处理器，避免每个页面各写一套。
 * 卡片只需用 components.js 的 cardShareHtml(l)，即可获得：
 *   1. 文字 + 图片（海报）
 *   2. 文字 + 链接
 */
function installCardShareHandler() {
  document.addEventListener('click', (e) => {
    const el = e.target?.closest?.('[data-card-share]');
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    const d = el.dataset || {};
    import('./share.js')
      .then((m) => m.openQuickShare({
        title: d.shareTitle || '',
        desc: d.shareDesc || '',
        url: d.shareUrl || location.href,
        image: d.shareImage || '',
        tag: d.shareTag || '小鱼来了',
        contactName: d.shareContact || '',
        contactCompany: d.shareCompany || '',
      }))
      .catch(() => ui.toast('分享内容生成失败', 'err'));
  });
}
installCardShareHandler();


const lazyView = (loader) =>
  new Proxy(
    {},
    {
      get(_t, prop) {
        if (typeof prop !== 'string') return undefined;
        return async (...args) => {
          const mod = await loader();
          const fn = mod[prop];
          if (typeof fn !== 'function') throw new Error(`视图方法不存在：${prop}`);
          return fn(...args);
        };
      },
    },
  );

import * as viewsHome from './views-home.js';
import { setSiteDomain } from './company.js';
const viewsZhejiang = lazyView(() => import('./views-zhejiang.js'));
const viewsZhejiangAdmin = lazyView(() => import('./views-zhejiang-admin.js'));
const viewsHangzhou = lazyView(() => import('./views-hangzhou.js'));
const viewsHangzhouAdmin = lazyView(() => import('./views-hangzhou-admin.js'));
const viewsHzPolicy = lazyView(() => import('./views-hz-policy.js'));
const viewsHzPolicyAdmin = lazyView(() => import('./views-hz-policy-admin.js'));
const viewsWechatIssue = lazyView(() => import('./views-wechat-issue.js'));
const viewsGeo = lazyView(() => import('./views-geo.js'));
const viewsTraining = lazyView(() => import('./views-training.js'));
const viewsTrainingOpc = lazyView(() => import('./views-training-opc.js'));
const viewsSuppliers = lazyView(() => import('./views-suppliers.js'));
const viewsAdminSuppliers = lazyView(() => import('./views-admin-suppliers.js'));
const viewsAdminTraining = lazyView(() => import('./views-admin-training.js'));
const viewsPublish = lazyView(() => import('./views-publish.js'));
const viewsAccount = lazyView(() => import('./views-account.js'));
const viewsShortVideoSettings = lazyView(() => import('./views-short-video-settings.js'));
const viewsChat = lazyView(() => import('./views-chat.js'));
const viewsMeeting = lazyView(() => import('./views-meeting.js'));
const viewsLive = lazyView(() => import('./views-live.js'));
const viewsShorts = lazyView(() => import('./views-shorts.js'));
const viewsMyVideos = lazyView(() => import('./views-my-videos.js'));
const viewsProvider = lazyView(() => import('./views-provider.js'));
const viewsAdminShorts = lazyView(() => import('./views-admin-shorts.js'));
const viewsAdminAigc = lazyView(() => import('./views-admin-aigc.js'));
const viewsAdminCovers = lazyView(() => import('./views-admin-covers.js'));
const viewsForum = lazyView(() => import('./views-forum.js'));
const viewsBindings = lazyView(() => import('./views-bindings.js'));
const viewsInvest = lazyView(() => import('./views-invest.js'));
const viewsAdminInvest = lazyView(() => import('./views-admin-invest.js'));
const viewsAdminMembers = lazyView(() => import('./views-admin-members.js'));
const viewsMpArticle = lazyView(() => import('./views-mp-article.js'));
const viewsAutoPublish = lazyView(() => import('./views-auto-publish.js'));
const viewsZhongjia = lazyView(() => import('./views-zhongjia.js'));
const viewsAdminHome = lazyView(() => import('./views-admin-home.js'));
const viewsAdminAds = lazyView(() => import('./views-admin-ads.js'));
const viewsAbout = lazyView(() => import('./views-about.js'));
const viewsTopic = lazyView(() => import('./views-topic.js'));
const viewsFunds = lazyView(() => import('./views-funds.js'));
const viewsBcastText = lazyView(() => import('./views-bcast-text.js'));
const viewsLegal = lazyView(() => import('./views-legal.js'));
const viewsServices = lazyView(() => import('./views-services.js'));
const viewsSteward = lazyView(() => import('./views-steward.js'));
const viewsAdminStewards = lazyView(() => import('./views-admin-stewards.js'));
const viewsApi = lazyView(() => import('./views-api.js'));
const viewsWelcome = lazyView(() => import('./views-welcome.js'));
const viewsLishui = lazyView(() => import('./views-lishui.js'));
const viewsAmbassador = lazyView(() => import('./views-ambassador.js'));
const viewsInquiry = lazyView(() => import('./views-inquiry.js'));
const viewsTags = lazyView(() => import('./views-tags.js'));
const viewsWechatSetup = lazyView(() => import('./views-wechat-setup.js'));
const viewsNews = lazyView(() => import('./views-news.js'));
const viewsReferral = lazyView(() => import('./views-referral.js'));
const viewsFeedback = lazyView(() => import('./views-feedback.js'));
const viewsLevelAdmin = lazyView(() => import('./views-level-admin.js'));
const viewsDrama = lazyView(() => import('./views-drama.js'));
const viewsPublishDrama = lazyView(() => import('./views-publish-drama.js'));
const viewsBrainco = lazyView(() => import('./views-brainco.js'));
const viewsBraincoCoop = lazyView(() => import('./views-brainco-coop.js'));
const viewsMetaverse = lazyView(() => import('./views-metaverse.js'));
const viewsOverseas = lazyView(() => import('./views-overseas.js'));
const viewsLatest = lazyView(() => import('./views-latest.js'));
const viewsEstate = lazyView(() => import('./views-estate.js'));
const viewsBidding = lazyView(() => import('./views-bidding.js'));
const viewsStartup = lazyView(() => import('./views-startup.js'));
const viewsBidAssistant = lazyView(() => import('./views-bid-assistant.js'));
const viewsCard = lazyView(() => import('./views-card.js'));
const viewsOpc = lazyView(() => import('./views-opc.js'));
const viewsTajian = lazyView(() => import('./views-tajian.js'));
const viewsFuzeyuan = lazyView(() => import('./views-fuzeyuan.js'));
const viewsAgency = lazyView(() => import('./views-agency.js'));
const viewsSuansuan = lazyView(() => import('./views-suansuan.js'));
const viewsRobotPatents = lazyView(() => import('./views-robot-patents.js'));
const viewsAdminSuansuan = lazyView(() => import('./views-admin-suansuan.js'));
const viewsSuansuanContract = lazyView(() => import('./views-suansuan-contract.js'));
const viewsAdminFuzeyuan = lazyView(() => import('./views-admin-fuzeyuan.js'));
const viewsTajianPartner = lazyView(() => import('./views-tajian-partner.js'));
const viewsAdminTajianPartners = lazyView(() => import('./views-admin-tajian-partners.js'));
const viewsAdminDrama = lazyView(() => import('./views-admin-drama.js'));

const appEl = document.getElementById('app');

// 先装错误上报，再初始化应用 —— 这样初始化过程中的报错也能被记下来
installErrorReport();

/* ------------------------------------------------------------------ */
/* 全局状态                                                            */
/* ------------------------------------------------------------------ */
export const state = {
  user: store.user,
  unread: 0,
  site: null,
  taxonomy: null,
  sse: null,
  online: false,
};

/*
 * 点击「当前页」对应的底部导航 / 首页按钮时：
 *   浏览器不会触发 hashchange（hash 没变），会让人以为「点了没反应」。
 *   这里统一处理：回到顶部并重新渲染当前页。
 */
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#/"]');
  if (!a) return;
  const href = a.getAttribute('href');
  if (!href || href !== location.hash) return;
  e.preventDefault();
  try {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch {
    window.scrollTo(0, 0);
  }
  render();
});

/*
 * 页内锚点（如 #bc-products / #tj-business）：只滚动到对应区块，
 * 不能交给 hash 路由 —— 否则会被当成未知页面，点了像「没反应」。
 */
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const href = a.getAttribute('href') || '';
  if (!href || href === '#' || href.startsWith('#/')) return;
  const target = document.getElementById(href.slice(1));
  if (!target) return;
  e.preventDefault();
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

const TABS = [
  { id: 'home', icon: '🏠', name: '首页', href: '#/home' },
  { id: 'project', icon: '📁', name: '项目', href: '#/list/project' },
  { id: 'publish', icon: '＋', name: '发布', href: '#/publish', center: true },
  { id: 'contacts', icon: '📇', name: '通讯录', href: '#/contacts' },
  { id: 'me', icon: '👤', name: '我的', href: '#/me' },
];

/* ------------------------------------------------------------------ */
/* 路由工具                                                            */
/* ------------------------------------------------------------------ */
function parseHash() {
  const raw = (location.hash || '').replace(/^#/, '') || '/home';
  const [pathPart, queryPart] = raw.split('?');
  const segs = pathPart.split('/').filter(Boolean).map((s) => {
    try { return decodeURIComponent(s); } catch { return s; }
  });
  let query = {};
  try {
    query = Object.fromEntries(new URLSearchParams(queryPart || ''));
  } catch { /* ignore */ }
  return { segs, query, raw };
}

export function nav(hash) {
  const next = hash.startsWith('#') ? hash : `#${hash}`;

  // 从分享短链 /s/:id、/v/:id 进来的页面，路径要一直保持原样，
  // 这样微信转发时的卡片信息才对得上（微信只抓 # 前面的地址）。
  // 用户在站内跳转到别的页面时，才把路径还原成 /。
  if (location.pathname && location.pathname !== '/') {
    try {
      history.replaceState(null, '', `/${next}`);
      return render();
    } catch {
      /* 失败就走下面常规流程 */
    }
  }

  if (location.hash === next) {
    render();
  } else {
    location.hash = next;
  }
}

export function back(fallback = '#/home') {
  if (history.length > 1) history.back();
  else nav(fallback);
}

/* ------------------------------------------------------------------ */
/* 页面外壳                                                            */
/* ------------------------------------------------------------------ */
/** 顶栏右侧：未登录显示「登录 / 注册」，已登录显示消息铃铛与头像 */
function topbarAuth() {
  if (!isLoggedIn() || !state.user) {
    return `<button class="icon-btn" id="topbar-share" type="button" aria-label="分享当前页面" title="分享当前页面">📤</button>
      <a class="btn btn-sm btn-primary" href="#/login" style="flex:none">登录 / 注册</a>`;
  }
  const unread = state.unread > 0
    ? `<span class="badge danger" style="position:absolute;transform:translate(12px,-12px)">${state.unread > 99 ? '99+' : state.unread}</span>`
    : '';
  return `<button class="icon-btn" id="topbar-share" type="button" aria-label="分享给微信好友" title="分享给微信好友">📤</button>
    <a class="icon-btn" href="#/notifications" aria-label="消息通知" title="消息通知" style="position:relative">🔔${unread}</a>
    <a href="#/me" aria-label="我的" style="flex:none">${ui.avatarHtml(state.user, 'sm')}</a>`;
}

/* ------------------------------------------------------------------ */
/* 横向栏：滑到最右时去掉渐隐提示                                        */
/* ------------------------------------------------------------------ */
export function bindHScroll(root = document) {
  const els = root.querySelectorAll('.hscroll, .home-scroll, .chips.scroll');
  els.forEach((el) => {
    const sync = () => {
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      el.classList.toggle('at-end', atEnd);
    };
    if (el.scrollWidth <= el.clientWidth + 4) {
      el.classList.add('at-end');
    }
    el.addEventListener('scroll', sync, { passive: true });
    // 内容异步渲染后再同步一次
    setTimeout(sync, 300);
  });
}

/* 底部导航项过多时改为可横向滑动 */
function syncTabbar() {
  const bar = document.querySelector('.tabbar');
  if (!bar) return;
  const links = bar.querySelectorAll('a');
  bar.style.gridTemplateColumns = '';
  if (links.length > 5) {
    bar.classList.add('scrollable');
  } else {
    bar.classList.remove('scrollable');
  }
}

export function shell({ title = '', content = '', activeTab = '', showBack = false, actions = '', noTab = false, fullscreen = false, cls = '' } = {}) {
  const isHome = activeTab === 'home';
  const titleText = title || state.site?.name || '小鱼来了';

  // 回首页入口，两种都给上：
  //   1) 标题本身可点（点「小鱼来了」回首页）
  //   2) 带返回箭头的页面在箭头旁再放一个明确的 🏠，
  //      以及没有底部导航的页面（noTab：登录/注册/通知/后台等）
  //      也要有，否则用户会卡在那些页面上出不来。
  const needHomeBtn = !isHome && (showBack || noTab);
  const homeBtn = needHomeBtn
    ? '<a class="icon-btn" href="#/home" id="nav-home" aria-label="回到首页" title="回到首页">🏠</a>'
    : '';

  /*
   * 标题做成回首页的链接：
   *   · 首页显示品牌 logo（横版）—— 用图片而不是 emoji，视觉统一
   *   · 其他页显示页面名，同样点得回首页
   *   · 没有底部导航的页面（noTab：登录/注册/通知/后台等）再额外给一个 🏠，
   *     那些页面没有 tabbar，不放按钮用户会卡住
   */
  const titleEl = `<a class="title title-link" href="#/home" aria-label="回到首页" title="回到首页">${
    isHome
      ? '<img class="brand-logo" src="/static/logo.png" srcset="/static/logo.png 1x, /static/logo@2x.png 2x" alt="小鱼来了" width="132" height="19">'
      : ui.esc(titleText)
  }</a>`;

  const topbar = fullscreen ? '' : `<div class="topbar">
    ${showBack ? '<button class="icon-btn" id="nav-back" aria-label="返回">←</button>' : ''}
    ${homeBtn}
    <div class="topbar-brand">
      ${titleEl}
      ${isHome ? '<a class="invest-pill" href="#/invest" title="小鱼来了 种子轮融资中">💰 融资</a>' : ''}
      <a class="contact-pill" href="#/contact-us" title="有问题？点这里给管理员留言">📮 联系我</a>
      ${isHome && isLoggedIn() ? '<a class="contact-pill" href="#/broadcast" title="勾选几条信息，一键生成群发文案">📣 群发</a>' : ''}
    </div>
    <span class="topbar-spacer"></span>
    <button class="icon-btn lang-toggle" id="lang-toggle" type="button" title="切换中英文 / Switch language">
      ${i18n.isEn() ? '中文' : 'EN'}
    </button>
    ${actions}${actions ? '' : topbarAuth()}
  </div>`;

  const tabbar = noTab || fullscreen ? '' : `<nav class="tabbar" style="grid-template-columns:repeat(${TABS.length},1fr)">
    ${TABS.map((t) => {
      const on = activeTab === t.id ? 'active' : '';
      if (t.center) {
        return `<a href="${t.href}" class="tab-center ${on}" aria-label="${t.name}">
          <span class="fab-inline">${t.icon}</span><span class="lbl">${t.name}</span>
        </a>`;
      }
      return `<a href="${t.href}" class="${on}">
        <span class="ico">${t.icon}</span><span>${t.name}</span>
        ${t.id === 'me' && state.unread > 0 ? '<span class="badge danger" style="position:absolute;transform:translate(14px,-14px)">' + (state.unread > 99 ? '99+' : state.unread) + '</span>' : ''}
      </a>`;
    }).join('')}
  </nav>`;

  // 发布入口已移到导航栏中间，不再需要右下角悬浮按钮
  const fab = '';

  return `<div class="shell ${cls}">${topbar}<div id="admin-alert-slot"></div>${i18n.noticeHtml()}${content}${fab}${tabbar}</div>`;
}

/* ------------------------------------------------------------------ */
/* 交互绑定                                                            */
/* ------------------------------------------------------------------ */
/**
 * 管理员强提醒：有未读的商务询价，就在页面顶部插一条红色横幅。
 *
 * 为什么要有：企业服务页的询价背后是「可能付钱的人」，
 * 沉在留言列表里几小时没人看，可能就流失了。
 * 这里不依赖邮件/短信，进站就能看到；邮件提醒等 SMTP 配好再加。
 */
async function checkBusinessAlerts(root) {
  const me = store.user;
  if (!me || !me.isAdmin) return;
  const slot = root.querySelector('#admin-alert-slot');
  if (!slot) return;
  try {
    const r = await service.adminAlerts();
    if (!r || !r.ok || !r.businessUnread) return;
    const n = r.businessUnread;
    slot.innerHTML = `<a class="admin-alert" href="#/admin-feedback">
      <span class="aa-ico">🔔</span>
      <span class="aa-text">有 <b>${n}</b> 条商务询价待回复（企业服务 / 合作）</span>
      <span class="aa-go">去处理 ›</span>
    </a>`;
  } catch {
    /* 提醒失败不影响页面 */
  }
}

function bindShell(root) {
  try { bindHScroll(root); syncTabbar(); } catch { /* ignore */ }
  checkBusinessAlerts(root);
  root.querySelector('#nav-back')?.addEventListener('click', () => back());

  /* 中英文切换：切完重新渲染当前页（英文在渲染后统一翻译界面文案） */
  root.querySelector('#lang-toggle')?.addEventListener('click', () => {
    const next = i18n.isEn() ? i18n.LANG_ZH : i18n.LANG_EN;
    i18n.setLang(next, { sync: (lang) => service.updateProfile({ settings: { lang } }) });
    render();
  });
  /* 英文模式横幅里那句「用中文浏览」 */
  root.querySelector('#lang-switch-zh')?.addEventListener('click', (e) => {
    e.preventDefault();
    i18n.setLang(i18n.LANG_ZH, { sync: (lang) => service.updateProfile({ settings: { lang } }) });
    render();
  });

  root.querySelector('#topbar-share')?.addEventListener('click', () => { shareCurrentPage(); });
}

export function requireLogin(message = '请先登录后再操作') {
  if (isLoggedIn() && state.user) return true;
  ui.toast(message, 'err');
  nav(`#/login?redirect=${encodeURIComponent(location.hash)}`);
  return false;
}

export async function refreshMe() {
  try {
    const res = await service.me();
    state.user = res.user;
    store.user = res.user;
    state.unread = res.unread || 0;
    // 后端在「靠 cookie 认出来」时会回一个新 token，写回 localStorage 做双保险
    if (res.token) store.token = res.token;
    updateBadge();
  } catch {
    state.user = null;
    store.clear();
  }
  return state.user;
}

/**
 * 自动登录：localStorage 里的 token 没了，但 cookie 可能还有效。
 *
 * 微信内置浏览器会不定期清 localStorage，cookie 却常常保留 ——
 * 老逻辑只看 localStorage，于是把有效会话当成「未登录」，
 * 用户每次进站都得重新登录一遍。
 *
 * 这里补一次「用 cookie 试探」：调 me，成功就恢复登录态
 * （后端会同时回一个新 token，我们写回 localStorage）。
 */
export async function tryRestoreSession() {
  try {
    const res = await service.me();
    if (!res || !res.user) return false;
    if (res.token) store.token = res.token;
    store.user = res.user;
    state.user = res.user;
    state.unread = res.unread || 0;
    return true;
  } catch {
    return false;
  }
}

function updateBadge() {
  const meTab = document.querySelector('.tabbar a[href="#/me"]');
  if (!meTab) return;
  let badge = meTab.querySelector('.badge');
  if (state.unread > 0) {
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'badge danger';
      badge.style.position = 'absolute';
      badge.style.transform = 'translate(14px,-14px)';
      meTab.appendChild(badge);
    }
    badge.textContent = state.unread > 99 ? '99+' : String(state.unread);
  } else if (badge) {
    badge.remove();
  }
}

/* ------------------------------------------------------------------ */
/* 实时通道                                                            */
/* ------------------------------------------------------------------ */
function connectSSE() {
  if (state.sse) {
    state.sse.close();
    state.sse = null;
  }
  if (!isLoggedIn()) return;
  try {
    const es = new EventSource(`/api/events/stream?token=${encodeURIComponent(store.token)}`);
    state.sse = es;
    es.addEventListener('notification', (e) => {
      try {
        const n = JSON.parse(e.data);
        state.unread++;
        updateBadge();
        ui.toast(n.title || '收到新通知', 'ok');
      } catch { /* ignore */ }
    });
    es.addEventListener('open', () => { state.online = true; });
    es.addEventListener('error', () => { state.online = false; });
  } catch { /* ignore */ }
}

/* ------------------------------------------------------------------ */
/* 视图分发                                                            */
/* ------------------------------------------------------------------ */
const ctx = {
  state,
  nav,
  back,
  shell,
  refreshMe,
  requireLogin,
  bindShell,
  toast: ui.toast,
};

async function resolveView({ segs, query }) {
  const [head, p1, p2] = segs;

  switch (head) {
    case undefined:
    case '':
    case 'home':
      return viewsHome.renderHome(ctx, query);
    case 'list':
      return viewsHome.renderList(ctx, { category: p1 || 'project', ...query });
    case 'about':
      return viewsAbout.renderAbout(ctx, query);
    case 'services':
      return viewsServices.renderServices(ctx, query);
    case 'admin-tajian-partners':
      return viewsAdminTajianPartners.renderAdminTajianPartners(ctx, query);
    case 'tajian-partner':
      return viewsTajianPartner.renderTajianPartner(ctx, query);
    case 'tajian':
      return viewsTajian.renderTajian(ctx, query);
    case 'fuzeyuan':
      return viewsFuzeyuan.renderFuzeyuan(ctx, query);
    case 'agency':
      return viewsAgency.renderAgency(ctx, query);
    case 'admin-fuzeyuan':
      return viewsAdminFuzeyuan.renderAdminFuzeyuan(ctx, query);
    case 'estate':
      return viewsEstate.renderEstate(ctx, query);
    case 'bidding':
      return viewsBidding.renderBidding(ctx, query);
    case 'startup':
      return viewsStartup.renderStartup(ctx, query);
    case 'bid-assistant':
      return viewsBidAssistant.renderBidAssistant(ctx, query);
    case 'card':
      return viewsCard.renderCard(ctx, query);
    case 'geo':
      return viewsGeo.renderGeo(ctx, query);
    case 'training':
      return viewsTraining.renderTraining(ctx, query);
    case 'suppliers':
      /* #/suppliers/:id 走详情页，其余走列表页 */
      return p1
        ? viewsSuppliers.renderSupplierDetail(ctx, p1)
        : viewsSuppliers.renderSuppliers(ctx, query);
    case 'admin-suppliers':
      return viewsAdminSuppliers.renderAdminSuppliers(ctx, query);
    case 'training-opc':
      return viewsTrainingOpc.renderTrainingOpc(ctx, query);
    case 'suppliers':
      /* #/suppliers/:id 走详情页，其余走列表页 */
      return p1
        ? viewsSuppliers.renderSupplierDetail(ctx, p1)
        : viewsSuppliers.renderSuppliers(ctx, query);
    case 'admin-suppliers':
      return viewsAdminSuppliers.renderAdminSuppliers(ctx, query);
    case 'admin-training':
      return viewsAdminTraining.renderAdminTraining(ctx, query);
    case 'admin-wechat-issue':
      return viewsWechatIssue.renderAdminWechatIssue(ctx, query);
    case 'admin-hz-policy':
      return viewsHzPolicyAdmin.renderAdminHzPolicy(ctx, query);
    case 'hz-policy':
      return viewsHzPolicy.renderHzPolicy(ctx, query);
    case 'admin-hangzhou':
      return viewsHangzhouAdmin.renderAdminHangzhou(ctx, query);
    case 'hangzhou':
      return viewsHangzhou.renderHangzhou(ctx, query);
    case 'admin-zhejiang':
      return viewsZhejiangAdmin.renderAdminZhejiang(ctx, query);
    case 'zhejiang':
      // #/zhejiang        列表
      // #/zhejiang/zj-01  单个政策详情
      if (p1) return viewsZhejiang.renderZhejiangDetail(ctx, { id: p1, ...query });
      return viewsZhejiang.renderZhejiang(ctx, query);
    case 'opc':
      if (p1 === 'p' && p2) return viewsOpc.renderOpcDetail(ctx, 'policy', p2);
      if (p1 === 's' && p2) return viewsOpc.renderOpcDetail(ctx, 'step', p2);
      return viewsOpc.renderOpc(ctx, query);
    case 'latest':
      return viewsLatest.renderLatest(ctx, query);
    case 'overseas':
      return viewsOverseas.renderOverseas(ctx, query);
    case 'metaverse':
      return viewsMetaverse.renderMetaverse(ctx, query);
    case 'brainco-coop':
      return viewsBraincoCoop.renderBraincoCoop(ctx, query);
    case 'brainco':
      return viewsBrainco.renderBrainco(ctx, query);
    case 'lishui':
      return viewsLishui.renderLishui(ctx, query);
    case 'ambassador':
      return viewsAmbassador.renderAmbassador(ctx, query);
    case 'inquiry':
      return viewsInquiry.renderInquiry(ctx, query);
    case 'publish-drama':
      return viewsPublishDrama.renderPublishDrama(ctx, query);
    case 'drama':
      return p1 ? viewsDrama.renderDrama(ctx, { id: p1 }) : viewsDrama.renderDramas(ctx, query);
    case 'admin-drama':
      return viewsAdminDrama.renderAdminDramas(ctx, query);
    case 'welcome':
      return viewsWelcome.renderWelcome(ctx, query);
    case 'api':
      return viewsApi.renderApiDoc(ctx, query);
    case 'steward':
      return viewsSteward.renderSteward(ctx, query);
    case 'privacy':
      return viewsLegal.renderPrivacy(ctx, query);
    case 'terms':
      return viewsLegal.renderTerms(ctx, query);
    case 'disclaimer':
      return viewsLegal.renderDisclaimer(ctx, query);
    case 'contest':
      return viewsTopic.renderContest(ctx, query);
    case 'funds':
      return viewsFunds.renderFunds(ctx, query);
    case 'bcast-text':
      return viewsBcastText.renderBcastText(ctx, query);
    case 'broadcast':
      return viewsHome.renderBroadcast(ctx, query);
    case 'search':
      return viewsHome.renderSearch(ctx, query);
    case 'detail':
      return viewsHome.renderDetail(ctx, { id: p1, ...query });
    case 'cases':
      return viewsHome.renderCases(ctx, query);
    case 'referral':
      return viewsReferral.renderReferral(ctx);
    case 'favorites':
      return viewsShorts.renderFavorites(ctx);
    case 'contact-us':
      return viewsFeedback.renderContactUs(ctx);
    case 'admin-feedback':
      return viewsFeedback.renderAdminFeedback(ctx);
    case 'admin-level-orders':
      return viewsLevelAdmin.renderAdminLevelOrders(ctx);
    case 'news':
      return p1
        ? viewsNews.renderNewsDetail(ctx, { id: p1 })
        : viewsNews.renderNews(ctx, query);
    case 'user':
      return viewsHome.renderUser(ctx, { id: p1 });
    case 'publish':
      return viewsPublish.renderPublish(ctx, { category: query.category || p1 || 'project', edit: query.edit, ...query });
    case 'login':
      return viewsAccount.renderLogin(ctx, query);
    case 'register':
      return viewsAccount.renderRegister(ctx, query);
    case 'verify':
      return viewsAccount.renderVerify(ctx, query);
    case 'bind-wechat':
      return viewsAccount.renderBindWechat(ctx, query);
    case 'me':
      return viewsAccount.renderMe(ctx, query);
    case 'my-listings':
      return viewsAccount.renderMyListings(ctx, query);
    case 'my-registrations':
      return viewsAccount.renderMyRegistrations(ctx, query);
    case 'onboarding':
      return viewsAccount.renderOnboarding(ctx, query);
    case 'onboarding-email':
      return viewsAccount.renderOnboardingEmail(ctx, query);
    case 'profile':
      return viewsAccount.renderProfile(ctx, query);
    case 'short-video-settings':
      return viewsShortVideoSettings.renderShortVideoSettings(ctx, query);
    case 'qualification':
      return viewsAccount.renderQualification(ctx, query);
    case 'bindings':
      return viewsBindings.renderBindings(ctx, query);
    case 'wechat-setup':
      return viewsWechatSetup.renderWechatSetup(ctx, query);
    case 'tags':
      return viewsTags.renderTags(ctx, query);
    case 'membership':
      return viewsTags.renderMembership(ctx, query);
    case 'invest':
      if (!p1) return viewsInvest.renderInvest(ctx, query);
      if (p1 === 'mine') return viewsInvest.renderMyInvest(ctx, query);
      if (p2 === 'agreement') return viewsInvest.renderAgreement(ctx, { id: p1 });
      if (p2 === 'cert') return viewsInvest.renderCertificate(ctx, { id: p1 });
      return viewsInvest.renderInvestDetail(ctx, { id: p1 });
    case 'contacts':
      return viewsAccount.renderContacts(ctx, query);
    case 'notifications':
      return viewsAccount.renderNotifications(ctx, query);
    case 'follows':
      return viewsAccount.renderFollows(ctx, query);
    case 'admin':
      return viewsAccount.renderAdmin(ctx, query);
    case 'admin-ai':
      return viewsAccount.renderAdminAi(ctx, query);
    case 'admin-home':
      return viewsAdminHome.renderAdminHome(ctx, query);
    case 'admin-ads':
      return viewsAdminAds.renderAdminAds(ctx, query);
    case 'zhongjia':
      return viewsZhongjia.renderZhongjia(ctx, query);
    case 'suansuan':
      return viewsSuansuan.renderSuansuan(ctx, query);
    case 'robot-patents':
      return viewsRobotPatents.renderRobotPatents(ctx, query);
    case 'admin-suansuan':
      return viewsAdminSuansuan.renderAdminSuansuan(ctx, query);
    case 'suansuan-contract':
      return viewsSuansuanContract.renderSuansuanContract(ctx, query);
    case 'my-contracts':
      return viewsSuansuanContract.renderMyContracts(ctx, query);
    case 'mp-article':
      return viewsMpArticle.renderMpArticle(ctx, query);
    case 'auto-publish':
      return viewsAutoPublish.renderAutoPublish(ctx, query);
    case 'admin-members':
      return viewsAdminMembers.renderAdminMembers(ctx, query);
    case 'admin-invest':
      return viewsAdminInvest.renderAdminInvest(ctx, query);
    case 'chat':
      return viewsChat.renderChat(ctx, { roomId: p1, ...query });
    case 'join':
      return viewsMeeting.renderJoin(ctx, { ...query, n: p1 || query.n });
    case 'meeting':
      return viewsMeeting.renderMeeting(ctx, { id: p1, ...query });
    case 'provider':
      // #/provider          入驻申请
      // #/provider?tab=list 服务商名录
      // #/provider/:id      服务商详情
      if (p1 && p1 !== 'list') return viewsProvider.renderProviderDetail(ctx, { id: p1 });
      return viewsProvider.renderProvider(ctx, { tab: p1 === 'list' ? 'list' : (query.tab || '') });
    case 'admin-shorts':
      return viewsAdminShorts.renderAdminShorts(ctx);
    case 'admin-aigc':
      return viewsAdminAigc.renderAdminAigc(ctx);
    case 'admin-covers':
      return viewsAdminCovers.renderAdminCovers(ctx);
    case 'admin-providers':
      return viewsProvider.renderAdminProviders(ctx, { status: query.status === undefined ? 'pending' : query.status });
    case 'admin-stewards':
      return viewsAdminStewards.renderAdminStewards(ctx, { tab: query.tab || '' });
    case 'shorts':
      return viewsShorts.renderShorts(ctx, { id: p1 || query.id || '' });
    case 'my-videos':
      return viewsMyVideos.renderMyVideos(ctx, query);
    case 'feeds':
      return viewsLive.renderFeeds(ctx, { type: query.type || '' });
    case 'live':
      return viewsLive.renderLive(ctx, { id: p1, ...query });
    case 'feed':
      return p1 === 'new'
        ? viewsLive.renderFeedNew(ctx, query)
        : viewsLive.renderLive(ctx, { id: p1, ...query });
    case 'forums':
      return viewsForum.renderForums(ctx, query);
    case 'forum':
      return viewsForum.renderForum(ctx, { slug: p1, page: query.page, sort: query.sort });
    case 'post':
      return p1 === 'new'
        ? viewsForum.renderPostNew(ctx, { forum: query.forum })
        : viewsForum.renderPost(ctx, { id: p1 });
    default:
      return {
        title: '页面不存在',
        content: ui.emptyState('🧭', '页面不存在或已下线', '<a class="btn btn-primary mt16" href="#/home">回到首页</a>'),
        noTab: false,
      };
  }
}

let rendering = false;

/* ------------------------------------------------------------------ */
/* 邀请引导：从 /r/CODE 进来，逛 10 秒后再问要不要注册                    */
/* ------------------------------------------------------------------ */

const INVITE_GATE_DELAY = 30000; // 扫码进主页后 30 秒再弹登录/注册

let inviteGateTimer = null;

function pendingRefCode() {
  try {
    return String(localStorage.getItem('xyl_pending_ref') || '').trim().toUpperCase();
  } catch {
    return '';
  }
}

function inviteGateSkippedRecently() {
  try {
    const at = Number(localStorage.getItem('xyl_pending_ref_skip') || 0);
    // 点过「再看看」之后 24 小时内不再打扰
    return Boolean(at) && Date.now() - at < 86400_000;
  } catch {
    return false;
  }
}

function markInviteGateSkipped() {
  try {
    localStorage.setItem('xyl_pending_ref_skip', String(Date.now()));
  } catch { /* ignore */ }
}

function clearPendingRef() {
  try {
    localStorage.removeItem('xyl_pending_ref');
    localStorage.removeItem('xyl_pending_ref_skip');
    localStorage.removeItem('xyl_pending_ref_skip_code');
  } catch { /* ignore */ }
}

/** 每次渲染后调用：只在首页、未登录、有待用推荐码时排一个 10 秒定时器 */
function scheduleInviteGate(route) {
  if (inviteGateTimer) {
    clearTimeout(inviteGateTimer);
    inviteGateTimer = null;
  }
  // parseHash 返回的是 segs，没有 name 字段；首页就是 segs 为空或 ['home']
  const routeName = (route && route.segs && route.segs[0]) || 'home';
  if (routeName !== 'home') return;
  if (isLoggedIn()) return;
  if (!pendingRefCode()) return;
  if (inviteGateSkippedRecently()) return;
  if (document.querySelector('.invite-gate')) return;

  inviteGateTimer = setTimeout(() => {
    inviteGateTimer = null;
    showInviteGate().catch(() => {});
  }, INVITE_GATE_DELAY);
}

async function showInviteGate() {
  const code = pendingRefCode();
  if (!code || isLoggedIn()) return;
  if (document.querySelector('.invite-gate')) return;
  // 期间用户可能已经跳到别的页面了
  const cur = parseHash();
  if (((cur.segs && cur.segs[0]) || 'home') !== 'home') return;

  let inviterName = '';
  try {
    const r = await service.referralCheck(code);
    inviterName = (r && r.inviter && r.inviter.nickname) || '';
  } catch { /* 拿不到就用通用文案 */ }

  const title = inviterName ? `${inviterName} 邀请你加入小鱼来了` : '你被邀请加入小鱼来了';

  const wrap = document.createElement('div');
  wrap.className = 'invite-gate';
  wrap.innerHTML = `<div class="invite-gate-card">
    <div class="invite-gate-ico">🎁</div>
    <div class="invite-gate-t">${ui.esc(title)}</div>
    <div class="invite-gate-d">免费发布项目需求、活动赛事、贸易采供、科技成果转化<br>AI 自动生成标题与解析，按行业和城市推给对口的人</div>
    <button class="btn btn-primary btn-block" id="ig-go" type="button">立即免费注册</button>
    <button class="btn btn-outline btn-block mt8" id="ig-login-btn" type="button">已有账号，直接登录</button>
    <button class="invite-gate-skip" id="ig-skip" type="button">先随便看看</button>
  </div>`;

  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));

  const close = () => {
    wrap.classList.remove('show');
    setTimeout(() => wrap.remove(), 220);
  };

  wrap.querySelector('#ig-go').addEventListener('click', () => {
    close();
    // 推荐码已经存在 localStorage，注册页会自动带上
    nav(`#/register?ref=${encodeURIComponent(code)}`);
  });
  wrap.querySelector('#ig-skip').addEventListener('click', () => {
    markInviteGateSkipped();
    close();
  });
  wrap.querySelector('#ig-login-btn')?.addEventListener('click', () => {
    close();
    nav(`#/login?redirect=${encodeURIComponent('#/home')}`);
  });
  wrap.addEventListener('click', (ev) => {
    if (ev.target === wrap) close();
  });
}

/* ------------------------------------------------------------------ */
/* 路由加载反馈                                                        */
/* ------------------------------------------------------------------ */
/*
 * 弱网下点一下要等好几秒，页面毫无变化 —— 用户会以为按钮坏了。
 * 这里给一条顶部进度条：点击链接立刻出现，页面渲染完消失。
 */
let routeProgTimer = null;
function routeProgEl() {
  let el = document.getElementById('route-progress');
  if (!el) {
    el = document.createElement('div');
    el.id = 'route-progress';
    document.body.appendChild(el);
  }
  return el;
}
function showRouteProgress() {
  try {
    const el = routeProgEl();
    el.classList.add('on');
    el.style.width = '12%';
    clearTimeout(routeProgTimer);
    routeProgTimer = setTimeout(() => {
      if (el.classList.contains('on')) el.style.width = '70%';
    }, 400);
    // 万一渲染卡住，也别让进度条永远挂在 70%
    setTimeout(() => {
      if (el.classList.contains('on')) el.style.width = '92%';
    }, 4000);
  } catch {
    /* ignore */
  }
}
function hideRouteProgress() {
  try {
    const el = document.getElementById('route-progress');
    if (!el) return;
    clearTimeout(routeProgTimer);
    el.style.width = '100%';
    setTimeout(() => {
      el.classList.remove('on');
      el.style.width = '0%';
    }, 220);
  } catch {
    /* ignore */
  }
}

/* 专题页统一分享入口：图片+文字 / 文字+链接（走 share.js 的 openQuickShare） */
const TOPIC_SHARE = {
  'robot-patents': { title: '机器人专利转让 · 500 项发明专利｜小鱼来了', desc: '500 项机器人领域发明专利，全部已下证：工业机械手、服务机器人、医疗康养、清洁、停车、巡检、特种机器人等，支持单项转让。', image: '/static/logo@2x.png' },
  hangzhou: { title: '场景供需 · 场景机会直接对上｜小鱼来了', desc: '百度场景公开询价 / 垂直招募任务 + 杭州 AI+X 场景需求与企业能力，直接对接。', image: '/static/logo@2x.png' },
  suansuan: { title: '算力服务器投资 · 中算控股 × 硅普科技', desc: '英伟达 Pro6000 推理芯片：合作投入 15 万元/卡，每月回报 7,500 元/卡，次月 20 号发放租金，3 年合同结束。', image: '/static/logo@2x.png' },
  agency: { title: '代理项目专题 · 小鱼来了', desc: '强脑科技 · 福泽园公墓 · 中甲AI · 360GEO · 算力服务器投资，一个入口看全。', image: '/static/logo@2x.png' },
  zhongjia: { title: '中甲AI · 产教合作专题', desc: 'AI 职业技能实训：AIGC 影视创作 × AI 大模型开发。', image: '/static/logo@2x.png' },
  fuzeyuan: { title: '河上镇大桥福泽园公墓 · 代理项目', desc: '萧山区河上镇 · 生态墓 / 精品墓 / 艺术设计墓。', image: '/static/logo@2x.png' },
  steward: { title: '主理人计划 · 小鱼来了', desc: '城市 / 行业 / 渠道主理人，项目佣金与专属权益。', image: '/static/logo@2x.png' },
  geo: { title: '360GEO · AI 搜索时代品牌推广', desc: '让 AI 读懂并推荐你的品牌。', image: '/static/logo@2x.png' },
  training: { title: 'AI 培训 · 小鱼来了', desc: '中甲AI 机构合作 · 浙大 OPC 研修班。', image: '/static/logo@2x.png' },
  tajian: { title: '塔建集团 · 工商业光伏与储能专题', desc: '70+ 整村光伏、9.36MW 微电网、2MW/4MWh 储能，看业务与合作。', image: '/static/tajian/company-cover.jpg' },
  'tajian-partner': { title: '小鱼来了 · 合伙人计划', desc: '城市/行业/渠道合伙人，项目对接、客户入驻、算力消纳三条收益路径。', image: '/static/logo@2x.png' },
  brainco: { title: '强脑科技 BrainCo · 脑机接口与具身智能专题', desc: '产品矩阵、高校解决方案、合作申请，进入专题看产品与报价。', image: '/static/brainco/brainco-logo.png' },
  'brainco-coop': { title: '强脑科技 · 产业合作', desc: '脑机接口 + 具身智能产业合作与项目对接。', image: '/static/brainco/brainco-logo.png' },
  metaverse: { title: '杭州上城区 · 产业元宇宙展厅', desc: '20 个真实项目展位、数字人讲解、3D 看项目。', image: '/static/logo@2x.png' },
  estate: { title: '小鱼来了 · 地产专题', desc: '出售 / 转让 / 融资 地产信息聚合。', image: '/static/logo@2x.png' },
  overseas: { title: '小鱼来了 · 出海专题', desc: '海外项目、跨境贸易、出海服务。', image: '/static/logo@2x.png' },
  bidding: { title: '浙江 · 江苏招投标 · 专题', desc: '浙江 + 江苏政府采购与各地市公告，每天更新，新闻播报短视频。', image: '/static/logo@2x.png' },
  startup: { title: '创业服务专区 · 补贴/辅导/赛事', desc: '创业补贴、创业辅导、创业赛事一站看全，按分类查找与发布。', image: '/static/logo@2x.png' },
  'bid-assistant': { title: 'AI自动化招投标助手 · 仅限杭州 · 10,000 元/年', desc: '仅限杭州、400 万以下小额交易：自动寻标、读标、做标、核查与 CA 投标操作。', image: '/static/logo@2x.png' },
  card: { title: '卢云 · 小鱼来了', desc: '小鱼来了创始人兼 CEO 卢云的电子名片。', image: '/static/logo@2x.png' },
  opc: { title: 'OPC 服务专区 · 需求广场与扶持', desc: '真实产业需求 + 合作社区政策、算力、订单资源，让 OPC 获得更多扶持和发展。', image: '/static/logo@2x.png' },
  funds: { title: '小鱼来了 · 融资项目', desc: '真实项目融资需求与投资机构。', image: '/static/logo@2x.png' },
  services: { title: '小鱼来了 · 企业服务', desc: 'AI 尽调报告、区域数据库、信息代运营、私有化部署，明码标价。', image: '/static/logo@2x.png' },
  latest: { title: '小鱼来了 · 需求广场', desc: '项目、贸易、活动、招投标最新需求。', image: '/static/logo@2x.png' },
  cases: { title: '小鱼来了 · 客户案例', desc: '塔建集团、强脑科技等产业方专题与项目案例。', image: '/static/logo@2x.png' },
};

/* 当前页面的分享信息：优先用 TOPIC_SHARE 精细文案；未配置的页面自动取页面标题 + 副标题（所有页面都能分享） */
function currentPageShareInfo() {
  const segs = String(location.hash || '').replace(/^#\/?/, '').split('?')[0].split('/');
  const key = segs[0] || 'home';
  if (TOPIC_SHARE[key]) return { key, ...TOPIC_SHARE[key] };
  const pick = (sels) => {
    for (const sel of sels) {
      const el = document.querySelector(sel);
      const t = el && el.innerText ? el.innerText.replace(/\s+/g, ' ').trim() : '';
      if (t) return t;
    }
    return '';
  };
  let title = pick(['.page h1', '.page .hero-t', '.topbar-title', 'h1']);
  if (!title) title = (document.title || '').replace(/[｜|·\-]\s*小鱼来了.*$/, '').trim();
  if (!title) title = '小鱼来了';
  if (!title.includes('小鱼来了')) title = `${title} · 小鱼来了`;
  const desc = pick(['.page .hero-d', '.page .hero-sub', '.page .sub-desc', '.page .page-desc', '.hz-hero-d', '.ss-hero-s']);
  return { key, title: title.slice(0, 60), desc: desc.slice(0, 120), image: '/static/logo@2x.png' };
}

/* 分享当前页面（走 share.js 的「文字 + 小程序」面板） */
async function shareCurrentPage() {
  try {
    const m = await import('./share.js');
    if (String(location.hash || '').startsWith('#/invest')) {
      const r = await service.investPlan().catch(() => null);
      m.openInvestShare(r?.plan || {}, r?.quota || {}).catch(() => ui.toast('生成分享内容失败', 'err'));
      return;
    }
    const info = currentPageShareInfo();
    m.openQuickShare({
      title: info.title,
      desc: info.desc || '',
      url: location.href.split('#')[0] + (location.hash || '#/home'),
      image: info.image || '/static/logo@2x.png',
      tag: '小鱼来了',
    });
  } catch (err) {
    ui.toast(err.message || '分享失败', 'err');
  }
}

/* 全站分享入口：所有页面右下角都有「↗ 分享」（管理后台 / 登录 / 私人页面除外） */
const SHARE_FAB_SKIP = new Set(['login', 'register', 'wechat-setup', 'notifications', 'chat', 'meeting', 'join', 'suansuan-contract', 'my-contracts']);
function injectTopicShare() {
  try {
    document.querySelectorAll('.topic-share-fab').forEach((el) => el.remove());
    const segs = String(location.hash || '').replace(/^#\/?/, '').split('?')[0].split('/');
    const key = segs[0] || 'home';
    if (SHARE_FAB_SKIP.has(key) || key.startsWith('admin')) return;
    // 已有自己显眼分享按钮的页面（招投标专题的「微信分享专题」）
    if (document.querySelector('#bz-share-topic')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'topic-share-fab';
    btn.innerHTML = '<span>↗</span> 分享';
    btn.title = '分享这个页面';
    btn.addEventListener('click', shareCurrentPage);
    document.body.appendChild(btn);
  } catch { /* 分享按钮失败不影响页面 */ }
}

async function render() {
  if (rendering) return;
  rendering = true;
  showRouteProgress();
  const route = parseHash();
  // 让顶部标题先出来，避免白屏
  if (!appEl.querySelector('.shell') || !document.querySelector('.topbar')) {
    appEl.innerHTML = shell({ title: state.site?.name || '小鱼来了', content: '<div class="page">' + ui.skeletonList(4) + '</div>' });
  }

  try {
    const view = await resolveView(route);
    const html = shell({
      title: view.title,
      content: view.content,
      activeTab: view.activeTab,
      showBack: view.showBack !== undefined ? view.showBack : route.segs.length > 1,
      actions: view.actions || '',
      noTab: view.noTab,
      fullscreen: view.fullscreen,
      cls: view.cls || '',
    });
    appEl.innerHTML = html;
    bindShell(appEl);
    if (view.mount) await view.mount(appEl, route);
    injectTopicShare();
    // 英文模式：渲染完成后统一翻译界面文案（内容数据仍是中文，见 i18n.js 说明）
    try {
      i18n.translateDom(appEl);
    } catch {
      /* 翻译失败不影响页面 */
    }
    scheduleInviteGate(route);
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  } catch (err) {
    const msg = (err && err.message) || '页面加载失败';
    // 别再把所有错误都说成「网络问题」——
    // 权限不足、未登录、内容不存在都各有各的原因
    const hint = (() => {
      const st = err && err.status;
      const code = (err && err.code) || '';
      if (code === 'network') return '网络连接失败，请检查网络后重试';
      if (code === 'timeout') return '请求超时，请稍后重试';
      if (st === 401) return '登录状态已失效，请重新登录';
      if (st === 403) return '当前账号没有访问权限';
      if (st === 404) return '内容不存在或已被删除';
      if (st >= 500) return '服务器开小差了，请稍后再试';
      return '如果反复出现，请联系平台管理员';
    })();
    document.querySelectorAll('.topic-share-fab').forEach((el) => el.remove());
    appEl.innerHTML = shell({
      title: '出错了',
      content: `<div class="page"><div class="card card-pad center">
        <div style="font-size:40px">😵</div>
        <div class="strong mt8">${ui.esc(msg)}</div>
        <div class="small muted mt8">\</div>
        <button class="btn btn-primary mt16" onclick="location.reload()">重新加载</button>
      </div></div>`,
      showBack: true,
    });
    bindShell(appEl);
  } finally {
    rendering = false;
    hideRouteProgress();
  }
}

/* ------------------------------------------------------------------ */
/* 全局事件                                                            */
/* ------------------------------------------------------------------ */
window.addEventListener('hashchange', render);

window.addEventListener('xyl:unauthorized', () => {
  state.user = null;
  state.unread = 0;
  connectSSE();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && isLoggedIn()) {
    service.unread().then((r) => {
      state.unread = r.unread || 0;
      updateBadge();
    }).catch(() => {});
  }
});

/* ------------------------------------------------------------------ */
/* 启动                                                                */
/* ------------------------------------------------------------------ */

/**
 * 全局错误上报。
 *
 * 之前出过「点发布没反应」但页面上没有任何提示的情况 ——
 * 错误只在控制台里，用户看不到，也就无法反馈具体原因。
 * 这里把未捕获的错误与 Promise 异常显式提示出来，方便定位。
 */
function setupErrorReporting() {
  const shown = new Set();
  const report = (label, detail) => {
    const msg = `${label}：${detail}`;
    if (shown.has(msg)) return;
    shown.add(msg);
    // 去重后最多提示 3 条，避免报错风暴刷屏
    if (shown.size > 3) return;
    console.error('[xiaoyu]', label, detail);
    try {
      ui.toast(`页面出错：${String(detail).slice(0, 120)}`, 'err');
    } catch {
      /* toast 本身异常时不再递归 */
    }
  };

  window.addEventListener('error', (e) => {
    // 资源加载失败（img/script）也会走这里，target 不是 window
    if (e.target && e.target !== window && e.target.tagName) {
      report('资源加载失败', `${e.target.tagName} ${e.target.src || e.target.href || ''}`);
      return;
    }
    report('脚本错误', e.message || '未知错误');
  });

  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    report('未处理的异常', (r && r.message) || String(r));
  });
}

async function boot() {
  setupErrorReporting();
  try {
    const [site, taxonomy] = await Promise.all([service.site(), service.taxonomy()]);
    // 分享文案里的 ICP 备案提示以服务端为准（备案完成后置空即可）
    try {
      if (site && typeof site.icpNotice === 'string') setIcpNotice(site.icpNotice);
    } catch { /* 不影响启动 */ }
    state.site = site;
    if (site?.siteDomain) setSiteDomain(site.siteDomain);
    state.taxonomy = taxonomy;
    // 把版本号记下来，排查「浏览器用的是不是旧版前端」时一眼可见
    service.version?.().then((v) => { state.build = v?.build || ''; }).catch(() => {});
  } catch (err) {
    appEl.innerHTML = `<div class="page"><div class="card card-pad center mt24">
      <div style="font-size:44px">🔌</div>
      <div class="strong mt12">无法连接服务器</div>
      <div class="small muted mt8">${ui.esc(err.message)}</div>
      <button class="btn btn-primary mt16" onclick="location.reload()">重试</button>
    </div></div>`;
    return;
  }

  /*
   * 恢复登录态，两条路都试：
   *   1. localStorage 里有 token（正常情况，直接问 me 校验）
   *   2. localStorage 没 token —— 微信内置浏览器会不定期清它，
   *      但 cookie 常常还在。补一次 cookie 试探，成功就自动登录，
   *      后端还会回一个新 token 让我们写回 localStorage。
   *
   * 老逻辑只走第 1 条，于是 cookie 明明有效，用户还是被要求重新登录。
   */
  let authed = isLoggedIn();
  if (authed) {
    await refreshMe();
    authed = Boolean(state.user);
  } else {
    authed = await tryRestoreSession();
  }

  if (authed) {
    // 账号里存过语言偏好就用账号的（换设备也能带走）
    try {
      const prefLang = state.user?.settings?.lang;
      if ((prefLang === 'en' || prefLang === 'zh') && i18n.getLang() !== prefLang) {
        i18n.setLang(prefLang);
      }
    } catch {
      /* ignore */
    }
    connectSSE();
  } else {
    store.clear();
    state.user = null;
  }

  // 从分享短链 /s/:id、/v/:id 进来时，路径保留不动（微信靠它抓卡片信息），
  // 这里只把内部 hash 路由对齐到对应页面。
  const shareMatch = /^\/(s|v)\/([A-Za-z0-9_-]{4,80})\/?$/.exec(location.pathname || '');
  if (shareMatch && !location.hash) {
    location.hash = shareMatch[1] === 's'
      ? `#/detail/${shareMatch[2]}`
      : `#/live/${shareMatch[2]}`;
  }

  /*
   * 邀请短链 /r/:code
   *
   * 不再直接甩进注册页 —— 一进来就要注册，转化率反而低。
   * 改成：先落主页看内容，把推荐码存下来，10 秒后再弹注册引导，
   * 用户可以选「立即注册」或「再看看」。
   */
  const refMatch = /^\/r\/([A-Za-z0-9_-]{4,40})\/?$/.exec(location.pathname || '');
  if (refMatch && !location.hash) {
    const code = refMatch[1].toUpperCase();
    try {
      localStorage.setItem('xyl_pending_ref', code);
      // 换了新邀请码就重置「已取消」标记，重新给一次机会
      if (localStorage.getItem('xyl_pending_ref_skip_code') !== code) {
        localStorage.removeItem('xyl_pending_ref_skip');
        localStorage.setItem('xyl_pending_ref_skip_code', code);
      }
    } catch { /* 隐私模式忽略 */ }
    location.hash = '#/home';
  }

  /*
   * 引导页展示规则（2026-11 调整）
   *
   * 旧逻辑用 sessionStorage「一个会话一次」，用户之前点过就再也看不到，
   * 看起来像「引导页没做」。现在：
   *   · 每小时最多出现一次（localStorage 记时间戳）
   *   · 入口是根路径 / #/ / #/home 都算（书签常带 #/home）
   *   · 分享短链 /s/:id、邀请链 /r/:code 不拦
   *   · URL 带 ?welcome=1 强制出现（验收用）
   */
  try {
    const WELCOME_GAP = 60 * 60 * 1000; // 每小时最多出现一次
    const seenAt = Number(localStorage.getItem('xyl_welcome_at') || 0);
    const fresh = Date.now() - seenAt > WELCOME_GAP;
    const h = location.hash || '';
    const isEntry = !h || h === '#/' || h === '#/home';
    const notShare = !shareMatch && !refMatch;
    const forced = /(?:^|[?&])welcome=1\b/.test(location.search || '');
    if ((forced || (fresh && isEntry)) && notShare && !h.startsWith('#/welcome')) {
      location.hash = '#/welcome';
    }
  } catch {
    /* 隐私模式下 localStorage 可能不可用，忽略 */
  }

  await render();

  /*
   * 首屏渲染完后，空闲时把最常用的几个页面模块预取下来。
   *
   * 为什么要这么做：手机在弱网下，点「发布」后要现下 50KB 的 views-publish.js，
   * 十几秒没反应，用户以为按钮坏了。空闲预取之后，点下去基本是瞬间打开。
   * 只预取「点了就要等」的三个：发布 / 我的 / 发布短视频所在页。
   */
  const prefetch = () => {
    const list = ['./views-publish.js', './views-account.js'];
    for (const p of list) {
      import(p).catch(() => {});
    }
  };
  if ('requestIdleCallback' in window) {
    // 给首屏渲染和第一屏数据留出时间，别和关键资源抢带宽
    setTimeout(() => {
      try {
        requestIdleCallback(prefetch, { timeout: 8000 });
      } catch {
        prefetch();
      }
    }, 3000);
  } else {
    setTimeout(prefetch, 5000);
  }
}

boot();
