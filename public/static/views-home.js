/**
 * 小鱼来了 — 首页 / 列表 / 详情 / 案例 / 用户主页
 */
import { api, service, isLoggedIn } from './api.js';
import * as ui from './ui.js';
import {
  itemHtml, aiCardHtml, filesHtml, fileCardHtml, pipelineHtml, commentHtml, userCardHtml,
  sortBarHtml, categoryIcon, categoryName, thumbUrl, cardShareHtml,
} from './components.js';
import { openShareSheet, setupWechatShare } from './share.js';
import { applyAutoCover, drawProjectCover } from './cover.js';

/* 广告位占位：内容由 ads.js 按后台配置渲染；未配置时隐藏 */
const adSlotHtml = (slot) => `<div class="ad-slot" data-ad-slot="${slot}"></div>`;

/**
 * 保密附件解锁令牌的本地存储。
 *
 * 令牌只放 sessionStorage：关掉标签页即失效，
 * 不落到 localStorage 长期留存 —— 保密内容不该被长期记着。
 */
const ListingFileTokens = {
  key: (listingId) => `xyll_ft_${listingId}`,
  get(listingId) {
    try {
      return sessionStorage.getItem(this.key(listingId)) || '';
    } catch {
      return '';
    }
  },
  set(listingId, token) {
    try {
      sessionStorage.setItem(this.key(listingId), token);
    } catch {
      /* 隐私模式下 sessionStorage 可能不可用，忽略即可 */
    }
  },
  clear(listingId) {
    try {
      sessionStorage.removeItem(this.key(listingId));
    } catch {
      /* 同上 */
    }
  },
};

/* ================================================================== */
/* 首页                                                                */
/* ================================================================== */
export async function renderHome(ctx, query) {
  void query;
  const [stats, latest, hotProjects, hotEvents, hotTrades, cases, feedsRes, newsRes, forumOv, providerRes] = await Promise.all([
    service.stats().catch(() => ({})),
    service.listings({ status: 'published', pageSize: 12, sort: 'latest' }).catch(() => ({ items: [] })),
    service.listings({ category: 'project', status: 'published', pageSize: 8, sort: 'hot' }).catch(() => ({ items: [] })),
    service.listings({ category: 'event', status: 'published', pageSize: 8, sort: 'hot' }).catch(() => ({ items: [] })),
    service.listings({ category: 'trade', status: 'published', pageSize: 8, sort: 'hot' }).catch(() => ({ items: [] })),
    service.cases().catch(() => []),
    service.feeds({ featured: true, limit: 6 }).catch(() => ({ items: [] })),
    service.newsList({ size: 5 }).catch(() => ({ items: [] })),
    service.forumOverview().catch(() => ({})),
    service.providers({ pageSize: 5 }).catch(() => ({ items: [] })),
  ]);

  // 电商区：单独拉 10 条，走交易模式展示
  const ecomRes = await service
    .listings({ category: 'ecommerce', status: 'published', pageSize: 10, sort: 'latest' })
    .catch(() => ({ items: [] }));
  const ecomItems = ecomRes.items || [];

  // 场景横栏「近 10 天项目内容」+ 招投标横栏下方的 20 条最新招投标（首页直接自动显示，无需点击）
  const [recentScenesRes, homeBiddingRes] = await Promise.all([
    service.hangzhouScenesRecent({ days: 10 }).catch(() => ({ items: [] })),
    service.listings({ category: 'bidding', status: 'published', pageSize: 20, sort: 'latest' }).catch(() => ({ items: [] })),
  ]);
  const homeRecentScenes = recentScenesRes.items || [];
  const homeBiddings = homeBiddingRes.items || [];

  // 「活动与赛事」下方的最新 5 条活动
  const latestEventsRes = await service
    .listings({ category: 'event', status: 'published', pageSize: 5, sort: 'latest' })
    .catch(() => ({ items: [] }));
  const latestEvents = latestEventsRes.items || [];

  // 短视频单独拉一组（首页「短视频」横滑区）
  const shortsRes = await service.feeds({ type: 'short', limit: 10 }).catch(() => ({ items: [] }));
  const shorts = shortsRes.items || [];

  const tax = ctx.state.taxonomy || {};
  const industries = (tax.industries || []).slice(0, 12);
  const logged = Boolean(ctx.state.user);
  const recent = latest.items || [];

  // 首页板块顺序（管理员可在后台上下移动）
  let homeLayoutOrder = [];
  try {
    const layout = await api.get('/api/home-layout');
    homeLayoutOrder = (layout && layout.order) || [];
  } catch {
    homeLayoutOrder = [];
  }

  const clip = (s, n) => {
    const t = String(s || '').trim();
    return t.length > n ? `${t.slice(0, n)}…` : t;
  };
  const GRAD = [
    'linear-gradient(135deg,#dbeafe,#bfdbfe)',
    'linear-gradient(135deg,#ffedd5,#fed7aa)',
    'linear-gradient(135deg,#dcfce7,#bbf7d0)',
    'linear-gradient(135deg,#ede9fe,#ddd6fe)',
    'linear-gradient(135deg,#cffafe,#a5f3fc)',
    'linear-gradient(135deg,#fce7f3,#fbcfe8)',
  ];
  const SOLID = ['#2f7bff', '#f08a2d', '#12a05a', '#7c5cf0', '#0ea5b7', '#e0518f'];

  /*
   * 圆形宫格配色：10 个入口各一色。
   * 深浅交错排列（深→浅→深→浅），既不会一片同色，
   * 也让下面「文字自动取反差色」真正有意义（深底白字 / 浅底深字）。
   */
  const CARD_COLORS = [
    '#2f7bff', // 1  活动赛事  蓝
    '#fde68a', // 2  贸易采供  浅琥珀
    '#12a05a', // 3  群聊      绿
    '#ddd6fe', // 4  会议      浅紫
    '#0ea5b7', // 5  科技成果  青
    '#fbcfe8', // 6  招投标    浅粉
    '#7c5cf0', // 7  元宇宙    紫
    '#bbf7d0', // 8  出海      浅绿
    '#e0518f', // 9  创业服务  玫红
    '#fed7aa', // 10 场景广场  浅橙
    '#c7d2fe', // 11 GEO 推广   靛蓝
  ];

  /**
   * 按背景色亮度自动选文字颜色（深底白字 / 浅底深字）。
   * 用 sRGB 加权亮度（人眼对绿色最敏感、蓝色最不敏感），
   * 阈值 0.62 是深浅两档的分界，实测这 10 个色都落在两端、没有中间灰。
   */
  const textOn = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return '#16202e';
    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.62 ? '#16202e' : '#ffffff';
  };

  /* ---------------- 顶部消息条 ---------------- */
  const notice = recent[0];
  const noticeHtml = `<a class="home-notice" href="${notice ? `#/detail/${ui.esc(notice.id)}` : '#/list/project'}">
    <div class="thumbs">
      ${recent.slice(0, 3).map((l, i) => `<i style="background:${SOLID[i % SOLID.length]}">${categoryIcon(l.category)}</i>`).join('')}
    </div>
    <div class="body">
      <div class="a">${ui.esc(notice ? clip(notice.title, 20) : '小鱼来了 · AI 信息发布平台')}</div>
      <div class="b">${ui.esc(notice ? clip(`${notice.owner?.nickname || '平台'}：${notice.subtitle || notice.summary || ''}`, 26) : '发布项目、活动、贸易信息，AI 自动生成标题与解析')}</div>
    </div>
    <span class="dim">›</span>
  </a>`;

  /* ---------------- 轮播：短视频 + 直播 ---------------- */
  const feedItems = (feedsRes.items || []).slice(0, 6);
  const SLIDE_BG = [
    'linear-gradient(135deg,#1e6bff 0%,#12c2b2 100%)',
    'linear-gradient(135deg,#2b3a9e 0%,#5b6ee1 55%,#8f6cf0 100%)',
    'linear-gradient(135deg,#e2351f 0%,#f0603a 55%,#ff9a3d 100%)',
    'linear-gradient(135deg,#0f766e 0%,#14b8a6 100%)',
  ];
  const feedSlide = (f, i) => {
    const isLive = f.type === 'live' && f.liveStatus === 'live';
    const bg = SLIDE_BG[i % SLIDE_BG.length];
    const media = f.videoUrl && !isLive
      ? `<video src="${ui.esc(ui.safeUrl(f.videoUrl))}" muted loop playsinline preload="metadata"
           ${f.coverUrl ? `poster="${ui.esc(ui.safeUrl(f.coverUrl))}"` : ''}></video>`
      : f.coverUrl
        ? `<img src="${ui.esc(ui.safeUrl(f.coverUrl))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">`
        : '';
    return `<div class="slide video ${i === 0 ? 'on' : ''}" data-href="#/live/${ui.esc(f.id)}"
        ${media ? '' : `style="background:${bg}"`}>
      ${media}
      <div class="veil"></div>
      ${isLive
        ? '<span class="live-tag">● LIVE 直播中</span>'
        : '<span class="short-tag">🎬 短视频</span>'}
      <div class="cap">
        <div class="t">${ui.esc(clip(f.title, 22))}</div>
        <div class="s">${ui.esc(f.owner?.nickname || '')}${isLive ? ' 正在直播' : ''} · 👁 ${f.stats.views} · ❤ ${f.stats.likes}</div>
      </div>
      ${f.videoUrl && !isLive ? '<button class="mute-btn" data-mute type="button" aria-label="声音">🔇</button>' : ''}
    </div>`;
  };

  const promoSlide = (i) => `<div class="slide ${i === 0 ? 'on' : ''}" data-href="#/feeds"
      style="background:linear-gradient(135deg,#1e6bff 0%,#12c2b2 100%)">
    <div class="txt">
      <span class="tag">${ui.esc(ctx.state.site?.name || '小鱼来了')} · 短视频与直播</span>
      <h2>让每一条好项目<br>都被对的人看见</h2>
      <p>项目 · 活动 · 贸易　AI 生成标题 · 智能解析 · 精准分发</p>
      <span class="pill">已收录 ${stats.published || 0} 条在线信息</span>
    </div>
    <div class="art">🐟</div>
  </div>`;

  const slidesHtml = feedItems.map(feedSlide).join('') + promoSlide(feedItems.length);
  const slideCount = feedItems.length + 1;
  // ↓ 已停用：模板里不再渲染 ${'bannerHtml'}，短视频区取代了它的位置。
  //   保留这段代码是为了以后想恢复顶部轮播时不用重写。
  const bannerHtml = `<div class="home-banner" id="home-banner">
    ${slidesHtml}
    <div class="dots">${Array.from({ length: slideCount }, (_, i) => `<i class="${i === 0 ? 'on' : ''}" data-dot="${i}"></i>`).join('')}</div>
  </div>`;

  /*
   * 活动赛事下面的类型快捷入口。
   * 活动的类型有十几个，用户想找「本周有什么沙龙」不该先点进列表再翻筛选项。
   * 直播不是活动类型（是独立板块），单独指到 #/live。
   */
  const EVENT_QUICK = [
    { t: '沙龙', type: 'salon', ico: '☕' },
    { t: '饭局', type: 'dinner', ico: '🍽️' },
    { t: '展会', type: 'exhibition', ico: '🏢' },
    { t: '参展', type: 'exhibition', ico: '🎫' },
    { t: '招商会', type: 'investment-promotion', ico: '📢' },
    { t: '论坛', type: 'forum', ico: '💬' },
    { t: '比赛', type: 'competition', ico: '🏆' },
    { t: '课程', type: 'course', ico: '📚' },
    { t: '直播', live: true, ico: '📡' },
  ];
  const eventQuickHtml = `<div class="ev-quick">
    <div class="ev-quick-h">
      <span class="ev-quick-t">🎪 活动与赛事</span>
      <a class="ev-quick-all" href="#/list/event">查看全部 ›</a>
    </div>
    <div class="ev-quick-row">
      ${EVENT_QUICK.map(
        (x) => `<a class="ev-q" href="${x.live ? '#/live' : `#/list/event?type=${x.type}`}">
          <span class="ev-q-ico">${x.ico}</span><span class="ev-q-t">${x.t}</span>
        </a>`,
      ).join('')}
    </div>
    ${
      (latestEvents || []).length
        ? (() => {
            /*
             * 排序：有活动时间的排前面（按时间正序，最近要办的先看到），
             * 没填时间的排后面 —— 老数据不少没有时间，直接丢会显得列表空。
             */
            const now = Date.now();
            const withTime = latestEvents
              .filter((e) => e.event?.startAt)
              .sort((a, b) => String(a.event.startAt).localeCompare(String(b.event.startAt)));
            const noTime = latestEvents.filter((e) => !e.event?.startAt);
            const list = [...withTime, ...noTime].slice(0, 5);
            return `<div class="ev-latest">
              ${list
                .map((e) => {
                  const ev = e.event || {};
                  const raw = ev.startAt ? String(ev.startAt).replace('T', ' ').slice(5, 16) : '';
                  let when = '';
                  if (raw) {
                    const t = Date.parse(ev.startAt);
                    const prefix = Number.isFinite(t) && t < now ? '已举办 ' : '';
                    when = prefix + raw;
                  } else if (ev.registerDeadline) {
                    when = '报名截止 ' + String(ev.registerDeadline).replace('T', ' ').slice(5, 16);
                  } else {
                    when = '时间待定';
                  }
                  const city =
                    (e.cities || []).map((c) => (typeof c === 'string' ? c : c?.name)).filter(Boolean)[0] || '';
                  const meta = [when, city].filter(Boolean).join(' · ');
                  return `<a class="ev-item" href="#/detail/${ui.esc(e.id)}">
                    <span class="ev-item-body">
                      <span class="ev-item-title">${ui.esc(
                        String(e.title || '').length > 30 ? String(e.title).slice(0, 30) + '…' : String(e.title || ''),
                      )}</span>
                      <span class="ev-item-meta">${ui.esc(meta)}</span>
                    </span>
                    <span class="ev-item-go">›</span>
                  </a>`;
                })
                .join('')}
            </div>`;
          })()
        : ''
    }
  </div>`;

  /* ---------------- 主入口宫格（手机 2 列 × 5 行，桌面 3 列） ---------------- */
  const entries = [
    { t: '活动赛事', d: '报名 · 赛事 · 课程', art: '🎪', href: '#/list/event', i: 1 },
    { t: '电商贸易', d: '采购 · 供应 · 店铺 · 商品卡', art: '🤝', href: '#/list/trade', i: 2 },
    /*
     * 群聊 / 会议 合并成一个入口：
     * #/chat 页面本身就是「群聊与线上会议」，进来后在同一个页面里
     * 发起会议、输入会议号入会、看我的会议，所以拆两个入口是重复的。
     */
    { t: '群聊会议', d: '项目群 · 讨论群 · 视频会议', art: '💬', href: '#/chat', i: 3, auth: true },
    { t: '科技成果转化', d: '专利 · 技术 · 产学研', art: '🔬', href: '#/list/tech', i: 5 },
    { t: '招投标', d: '招标公告 · 中标结果 · 变更', art: '<svg viewBox="0 0 24 24" width="1em" height="1em" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="#D6336C"><rect x="11.2" y="2.2" width="8" height="5" rx="1.4" transform="rotate(45 15.2 4.7)"/><rect x="6.9" y="8.2" width="2.6" height="8.6" rx="1.3" transform="rotate(45 8.2 12.5)"/><rect x="3.2" y="17.6" width="12.5" height="3.2" rx="1.6"/></g><g stroke="#D6336C" stroke-width="1.7" stroke-linecap="round" fill="none"><path d="M17.8 11.6 L20 9.6"/><path d="M19 14.4 L21.6 13.4"/></g></svg>', href: '#/list/bidding', i: 6 },
    /* 元宇宙展厅入口：2026-12-02 起暂时隐藏，需要恢复时取消下面这行注释即可
    { t: '元宇宙展厅', d: '3D 看项目 · 强脑科技展位', art: '🌐', href: '#/metaverse', i: 7 },
    */
    { t: '出海 / 海外', d: '海外项目 · 跨境贸易 · 出海服务', art: '🌏', href: '#/overseas', i: 8 },
    { t: '创业服务', d: '创业补贴 · 辅导 · OPC · 赛事', art: '🚀', href: '#/startup', i: 9 },
    { t: '场景广场交易', d: '杭州 AI+X 官方场景 · 供需对接', art: '🎯', href: '#/hangzhou', i: 10 },
    { t: 'GEO 推广', d: '产品推广让客户找你', art: '🤖', href: '#/geo', i: 11 },
    { t: 'AI 培训', d: '中甲AI 机构合作 · 浙大 OPC 研修班', art: '🎓', href: '#/training', i: 12 },
    { t: '入驻大厂', d: '供应商准入条件 · 材料 · 入口', art: '🏢', href: '#/suppliers', i: 13 },
    /*
     * 招商引资：紧挨「入驻大厂」。
     * 两者都是「找地方 / 找体系落地」的需求 ——
     * 一个面向政府园区（找企业来建厂），一个面向大厂供应链（找供应商准入），
     * 放一起逻辑上顺，用户找落地方向时不用翻两个区域。
     */
    { t: '招商引资', d: '园区招商 · 土地厂房 · 产业基金', art: '🏭', href: '#/list/invest', i: 14 },
    { t: '代理项目', d: '强脑科技 · 福泽园 · 中甲AI · 360GEO · 算力投资', art: '🤝', href: '#/agency', i: 15 },
  ];
  /* ---------------- 横栏：每条下面挂 5 条最新 ---------------- */
  /** 相对时间：刚刚 / N 分钟前 / N 小时前 / N 天前 */
  const relT = (iso) => {
    if (!iso) return '';
    const t = Date.parse(iso);
    if (!t) return '';
    const d = Date.now() - t;
    if (d < 60_000) return '刚刚';
    if (d < 3600_000) return `${Math.floor(d / 60_000)} 分钟前`;
    if (d < 86400_000) return `${Math.floor(d / 3600_000)} 小时前`;
    if (d < 7 * 86400_000) return `${Math.floor(d / 86400_000)} 天前`;
    return new Date(t).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
  };

  /** 渲染横栏下方的最新列表 */
  const promoItems = (rows) => {
    if (!rows.length) return '';
    return `<div class="promo-items">${rows
      .map(
        (r) => `<a class="promo-item" href="${ui.esc(r.href)}">
          <span class="pi-t">${ui.esc(r.title)}</span>
          <span class="pi-m">${ui.esc(r.meta || '')}</span>
        </a>`,
      )
      .join('')}</div>`;
  };

  const latestListings = (latest.items || []).slice(0, 5).map((l) => ({
    href: `#/detail/${l.id}`,
    title: l.title || '',
    meta: relT(l.createdAt || l.publishedAt),
  }));

  const newsItems = (newsRes?.items || []).slice(0, 5).map((n) => ({
    href: `#/news/${n.id}`,
    /*
     * 官方政策文件加「政策｜」前缀。
     * 判断看来源站点（发改委 / 能源局 等政府官网），不能用 policy 标签 ——
     * 那个标签被 IT之家 / cnBeta 这类科技媒体污染了。
     * 这里是纯文本，promoItems 会再 escape。
     */
    title:
      (/(发展改革委|发改委|能源局|工业和信息化部|工信部|国务院|财政部|住房城乡建设部|住建部|科技部|市场监管总局|商务部|人民政府)/.test(
        String(n.sourceName || ''),
      )
        ? '政策｜'
        : '') + (n.title || ''),
    meta: relT(n.publishedAt || n.createdAt),
  }));

  const providerItems = (providerRes?.items || []).slice(0, 5).map((p) => ({
    href: `#/provider/${p.id}`,
    title: p.companyName || p.shortName || '',
    meta: p.kindName || '',
  }));

  const forumItems = (forumOv?.recent || []).slice(0, 5).map((p) => ({
    href: `#/forum/${p.forumSlug || ''}/${p.id}`,
    title: p.title || '',
    meta: relT(p.createdAt || p.updatedAt),
  }));

  /* ---------------- 项目横栏：按项目类型直达 ---------------- */
  const projectTypes = (ctx.state.taxonomy?.categories || []).find((c) => c.id === 'project')?.types || [];
  const projectBarHtml = projectTypes.length
    ? `<div class="proj-bar">
        <div class="proj-bar-head">
          <div class="proj-bar-t">📁 项目</div>
          <a class="proj-bar-more" href="#/list/project">查看全部 ›</a>
        </div>
        <div class="proj-bar-types">
          ${projectTypes
            .map(
              (t) =>
                `<a class="proj-type" href="#/list/project?type=${encodeURIComponent(t.id)}" title="${ui.esc(t.desc || '')}">${ui.esc(t.name)}</a>`,
            )
            .join('')}
        </div>
      </div>`
    : '';

  /*
   * 电商区：交易模式展示 10 条 + 右侧搜索。
   *
   * 电商不是独立发布分类 —— 它是聚合视图：
   * 项目里的「出售转让/收购」+ 贸易里的「供应」自动归到这里。
   * 展示上走「商品卡片」：突出价格、货源类型、所在地。
   */
  const ecomPrice = (l) => {
    const t = l.trade || {};
    if (t.price) return String(t.price);
    const first = Array.isArray(t.items) && t.items.length ? t.items[0] : null;
    if (first && first.price) return String(first.price);
    const p = l.project || {};
    if (p.investAmount) return String(p.investAmount);
    return '价格面议';
  };

  const ecomKind = (l) => {
    if (l.type === 'supply') return '供货';
    if (l.type === 'acquisition') return '求购';
    return '转让';
  };

  const ecomCard = (l) => `<a class="ecom-card" href="#/detail/${ui.esc(l.id)}">
      <div class="ecom-thumb">
        ${
          l.coverUrl
            ? `<img src="${ui.esc(ui.safeUrl(thumbUrl(l.coverUrl, 400)))}" alt="" loading="lazy">`
            : `<span class="ecom-thumb-ph">${ui.esc(categoryIcon(l.category))}</span>`
        }
        <span class="ecom-kind">${ecomKind(l)}</span>
      </div>
      <div class="ecom-body">
        <div class="ecom-title">${ui.esc(clip(l.title, 40))}</div>
        <div class="ecom-price">${ui.esc(ecomPrice(l))}</div>
        <div class="ecom-meta">
          <span>${ui.esc((l.cities || []).map((c) => c.name).join(' / ') || '全国')}</span>
          ${
            l.contactName
              ? `<span>· ${ui.esc(clip(l.contactName, 12))}</span>`
              : l.owner && l.owner.nickname
                ? `<span>· ${ui.esc(clip(l.owner.nickname, 10))}</span>`
                : ''
          }
        </div>
      </div>
    </a>`;

  const ecomBarHtml = `<div class="ecom-sec">
      <div class="ecom-head">
        <div class="ecom-head-l">
          <div class="ecom-t">🛒 电商</div>
          <div class="ecom-d">转让 · 供应 · 求购，直接对接货源</div>
        </div>
        <form class="ecom-search" id="ecom-search-form">
          <input class="ecom-input" id="ecom-q" placeholder="搜商品 / 货源" autocomplete="off">
          <button class="ecom-btn" type="submit" aria-label="搜索">🔍</button>
        </form>
        <a class="ecom-more" href="#/list/ecommerce">全部 ${ecomRes.total || ecomItems.length} 条 ›</a>
      </div>
      ${
        ecomItems.length
          ? `<div class="ecom-list">${ecomItems.map(ecomCard).join('')}</div>`
          : '<div class="ecom-empty">还没有电商信息，去「项目 → 出售转让」或「贸易 → 供应」发布即可自动归集</div>'
      }
    </div>`;

  const promoHtml = `<div class="home-promo-list">
    ${
      latestListings.length
        ? `<div class="promo-group promo-group-publish">
      <div class="promo-group-head">🔥 需求广场 <a class="promo-more" href="#/latest">更多 ›</a></div>
      ${promoItems(latestListings)}
    </div>`
        : ''
    }
    <div class="promo-group promo-group-provider">
    <a class="home-promo promo-provider" href="#/provider">
      <div class="promo-ico">🤝</div>
      <div class="promo-body">
        <div class="promo-t">成为服务商</div>
        <div class="promo-d">EPC · 设计 · 施工 · 设备 · 运维 · 咨询，免费入驻</div>
      </div>
      <div class="promo-go">免费入驻 ›</div>
    </a>
    ${promoItems(providerItems)}
    </div>

    <div class="promo-group promo-group-news">
    <a class="home-promo promo-news" href="#/news">
      <div class="promo-ico">📰</div>
      <div class="promo-body">
        <div class="promo-t">新闻资讯</div>
        <div class="promo-d">用户发布的产业资讯与动态</div>
      </div>
      <div class="promo-go">去看 ›</div>
    </a>
    ${promoItems(newsItems)}
    </div>

    <div class="promo-group promo-group-forum">
    <a class="home-promo promo-forum" href="#/forums">
      <div class="promo-ico">🗣️</div>
      <div class="promo-body">
        <div class="promo-t">行业论坛</div>
        <div class="promo-d">光伏 · 储能 · 算力 · AI 交流讨论</div>
      </div>
      <div class="promo-go">进入 ›</div>
    </a>
    ${promoItems(forumItems)}
    </div>
  </div>`;

  /* 专题入口：江浙沪创业大赛与政策速查 */
  const topicHtml = `<a class="home-topic" href="#/contest">
    <div class="ht-ico">🏆</div>
    <div class="ht-body">
      <div class="ht-t">江浙沪创业大赛 · 政策速查</div>
      <div class="ht-d">浙江 / 上海 / 江苏赛事报名条件、时间节点与补贴政策，一页看全</div>
    </div>
    <div class="ht-go">查看 ›</div>
  </a>`;

  const gridHtml = `<div class="home-grid">
    ${entries.map((e, idx) => {
      // 颜色按入口顺序取，超出色板长度就循环
      const bg = CARD_COLORS[idx % CARD_COLORS.length];
      const fg = textOn(bg);
      return `<a class="home-card" href="${e.href}" data-auth="${e.auth ? '1' : ''}" style="background:${bg};color:${fg}">
        <div class="txt"><div class="t">${e.t}</div><div class="d">${ui.esc(e.d)}</div></div>
        <div class="art">${e.art}</div>
      </a>`;
    }).join('')}
  </div>`;

  /* ---------------- 推荐 Tab ---------------- */
  const recPools = {
    project: hotProjects.items || [],
    event: hotEvents.items || [],
    trade: hotTrades.items || [],
  };
  const recHtml = `<div class="home-panel">
    <div class="home-panel-head">
      <div class="home-tab on" data-rec="project">推荐项目</div>
      <div class="home-tab" data-rec="event">推荐活动</div>
      <div class="home-tab" data-rec="trade">推荐贸易</div>
    </div>
    <div class="home-scroll" id="home-rec"></div>
  </div>`;

  /* ---------------- 短视频 ---------------- */
  const shortCard = (v) => `<a class="short-card" href="#/shorts/${ui.esc(v.id)}">
    <div class="short-thumb">
      ${v.coverUrl
        ? `<img src="${ui.esc(ui.safeUrl(thumbUrl(v.coverUrl, 800)))}" alt="" loading="lazy">`
        : `<div class="short-ph">🎬</div>`}
      <span class="short-play">▶</span>
      <span class="short-tag">短视频</span>
    </div>
    <div class="short-t">${ui.esc(v.title || '')}</div>
    <div class="short-m">
      <span>👁 ${v.stats?.views || 0}</span>
      <span>❤ ${v.stats?.likes || 0}</span>
    </div>
  </a>`;

  const shortHtml = shorts.length ? `<div class="home-sec-head">
      <h2>🎬 短视频</h2>
      <a href="#/shorts">刷起来 ›</a>
    </div>
    <div class="home-shorts-wrap">
      <div class="home-shorts" id="home-shorts">
        ${shorts.map(shortCard).join('')}
      </div>
      ${shorts.length > 1
        ? `<div class="home-shorts-dots" id="home-shorts-dots">
            ${shorts.map((_, i) => `<i class="${i === 0 ? 'on' : ''}" data-sdot="${i}"></i>`).join('')}
          </div>`
        : ''}
    </div>` : '';

  /* ---------------- 热门行业 ---------------- */
  const industryHtml = `<div class="home-sec-head"><h2>热门行业</h2><a href="#/list/project">全部 ›</a></div>
    <div class="home-panel" style="padding:0">
      <div class="home-scroll">
        ${industries.map((ind, i) => `<a class="home-tile" href="${ind.id === 'real-estate' ? '#/estate' : `#/list/project?industry=${encodeURIComponent(ind.id)}`}">
          <div class="art" style="background:${GRAD[i % GRAD.length]}">${ind.icon || '🏷️'}</div>
          <div class="t">${ui.esc(ind.name)}</div>
          <div class="d">${ui.esc(((ind.subs || []).slice(0, 3).map((x) => x.name).join(' · ')) || '查看项目')}</div>
        </a>`).join('')}
      </div>
    </div>`;

  /* ---------------- 最新发布（两列） ---------------- */
  const itemCard = (l) => {
    const hasImg = Boolean(l.coverUrl);
    return `<a class="home-item" href="#/detail/${ui.esc(l.id)}">
      ${cardShareHtml(l)}
      <div class="cover">
        ${hasImg
          ? `<img src="${ui.esc(ui.safeUrl(thumbUrl(l.coverUrl, 400)))}" alt="" style="width:100%;height:100%;object-fit:cover" loading="lazy">`
          : categoryIcon(l.category)}
        ${l.reliability?.score >= 80 ? '<span class="badge2">AI 优质</span>' : ''}
      </div>
      <div class="body">
        <div class="t">${
          l.category === 'bidding'
            ? '<span style="color:#0b74ff;font-weight:700">招投标</span>| '
            : ''
        }${ui.esc(l.title)}</div>
        <div class="m">
          <span>${ui.esc(l.cities?.[0]?.name || l.categoryName || '')}</span>
          <span>${ui.esc(l.contactName || (l.typeName || '') || ui.fmtRelative(l.publishedAt))}</span>
        </div>
      </div>
    </a>`;
  };
  const latestHtml = `<div class="home-sec-head"><h2>需求广场</h2><a href="#/latest">更多 ›</a></div>
    <div class="home-list2">
      ${recent.slice(0, 10).map(itemCard).join('') || ui.emptyState('📭', '还没有发布的信息')}
    </div>`;

  /* ---------------- 项目案例 ---------------- */
  const casesHtml = (cases || []).length ? `<div class="home-sec-head"><h2>项目案例</h2><a href="#/cases">更多 ›</a></div>
    <div class="home-list2">
      ${cases.slice(0, 4).map((c, i) => `<a class="home-item" href="#/cases">
        <div class="cover" style="background:${GRAD[i % GRAD.length]}">${categoryIcon(c.category)}</div>
        <div class="body">
          <div class="t">${ui.esc(clip(c.title, 24))}</div>
          <div class="m"><span>${ui.esc(c.city || '')}</span><span>${ui.esc(c.amount || c.industry || '')}</span></div>
        </div>
      </a>`).join('')}
    </div>` : '';

  /* ---------------- 统计 ---------------- */
  /* 平台统计只对管理员展示（运营数据不外露） */
  const isAdminViewer = Boolean(ctx.state.user?.isAdmin);
  const statsHtml = isAdminViewer ? `<div class="home-stats">
    <div><div class="n">${stats.published || 0}</div><div class="l">在线信息</div></div>
    <div><div class="n">${stats.users || 0}</div><div class="l">注册用户</div></div>
    <div><div class="n">${(tax.industries || []).length}</div><div class="l">细分行业</div></div>
    <div><div class="n">${ctx.state.site?.helper?.cities || 0}</div><div class="l">覆盖城市</div></div>
  </div>` : '';

  const loginStrip = logged ? '' : `<a class="login-banner mt12" href="#/login">
    <div class="grow">
      <div class="strong" style="font-size:14px">登录后即可发布项目、建群开会</div>
      <div class="tiny dim">支持手机号、邮箱登录（微信登录开通中）</div>
    </div>
    <span class="btn btn-sm btn-primary">登录 / 注册</span>
  </a>`;

  /*
   * AI 搜索横栏。
   * 首页最上面给一条，用户可以直接说人话：
   * 「呼和浩特有哪些风电项目在转让」→ 后端解析城市/行业/类别再检索。
   */
  const aiBarHtml = `<form class="ai-search-bar" id="ai-search-form" autocomplete="off">
    <span class="ai-search-ico">🤖</span>
    <input class="ai-search-input" id="ai-search-q" maxlength="60"
      placeholder="用一句话找信息，如：呼和浩特有哪些风电项目在转让">
    <button class="ai-search-btn" type="submit">AI 搜索</button>
  </form>
  <div class="ai-search-hints">
    <span class="tiny dim">试试：</span>
    ${['储能集装箱现货', 'EPC 总承包招标', '科技成果转化', '算力服务器供应']
      .map((h) => `<a class="chip" href="#/search?q=${encodeURIComponent(h)}">${ui.esc(h)}</a>`)
      .join('')}
  </div>`;

  /*
   * 发布横栏：紧跟在 AI 搜索下面，单独一条。
   * 上面是搜索，下面是发布 —— 首页最核心的两件事并排放，用户一眼看到。
   * 主按钮进通用发布页，后面几个小胶囊直接进对应分类，少点一次。
   */
  const publishBarHtml = `<div class="publish-bar">
    <a class="pb-main" href="#/publish" data-auth="1">
      <span class="pb-ico">✍️</span>
      <span class="pb-txt">
        <span class="pb-t">发布信息</span>
        <span class="pb-d">项目 · 活动 · 贸易 · 成果转化 · 补贴 · 辅导 · 赛事，AI 自动生成标题与解析</span>
      </span>
      <span class="pb-go">去发布 ›</span>
    </a>
    <div class="pb-cats">
      ${[
        ['project', '项目', '📁'],
        ['event', '活动', '🎪'],
        ['trade', '贸易', '🤝'],
        ['tech', '成果', '🔬'],
        ['invest', '招商', '🏭'],
        ['subsidy', '补贴', '💰'],
        ['coach', '辅导', '🧑‍🏫'],
        ['contest', '赛事', '🏆'],
        ['feed', '短视频', '🎬'],
        ['news', '新闻', '📰'],
      ]
        .map(
          ([k, label, ico]) =>
            `<a class="pb-cat" href="#/publish?category=${k}" data-auth="1">${ico} ${label}</a>`,
        )
        .join('')}
    </div>

    <!-- 想赚点钱 / 想一起做事的人，入口放在发布下面 -->
    <div class="pb-join">
      <a class="pb-join-item" href="#/steward">
        <span class="pb-join-ico">🤝</span>
        <span class="pb-join-txt">
          <span class="pb-join-t">成为主理人</span>
          <span class="pb-join-d">城市 / 行业 / 渠道 · 独家身份 · 期权激励</span>
        </span>
        <span class="pb-join-go">›</span>
      </a>
      <a class="pb-join-item" href="#/provider">
        <span class="pb-join-ico">🏢</span>
        <span class="pb-join-txt">
          <span class="pb-join-t">成为服务商</span>
          <span class="pb-join-d">EPC / 设计 / 施工 / 设备</span>
        </span>
        <span class="pb-join-go">›</span>
      </a>
    </div>
  </div>`;


  /* 浙江招投标横栏：放在发布信息下面 */
  const homeBiddingHtml = homeBiddings.map((it) => {
    const b = it.bidding || {};
    const bits = [b.region || '', b.projectType || '', b.budget ? '预算 ' + b.budget : '', b.publishAt || ''].filter(Boolean).map((x) => ui.esc(x)).join(' · ');
    return `<a class="bz-home-item" href="#/detail/${ui.esc(it.id)}">
      <span class="bz-home-item-t">${ui.esc(it.title || '')}</span>
      <span class="bz-home-item-m"><i>${ui.esc(it.typeName || '招标公告')}</i>${bits ? ' · ' + bits : ''}</span>
    </a>`;
  }).join('');
  /* 招投标横栏 + 下面自动显示 20 条最新招投标项目信息（不需要点击） */
  const biddingBarHtml = `<div class="bz-home-sec" id="bz-home-sec">
    <a class="bz-home-bar" href="#/bidding">
      <div class="bz-home-left">
        <div class="bz-home-badge">🏛 浙江 · 江苏招投标 · 每天更新</div>
        <div class="bz-home-t">上城 · 西湖 · 余杭 · 富阳 · 桐庐 · 淳安 · 建德</div>
        <div class="bz-home-d">按工程建设 / 公路 / 风力 / 光伏 / 水电 / 算力 / 装修 / 货物采购 / 服务采购分类，点开看预算、截止时间、原文</div>
        <div class="bz-home-cta">进入招投标专题 ›</div>
      </div>
      <div class="bz-home-art" aria-hidden="true"><b>招投标</b><i>浙江</i></div>
    </a>
    <div class="bz-home-list-title">📋 最新招投标项目 <span>${homeBiddings.length} 条</span></div>
    <div class="bz-home-list" id="bz-home-list">
      ${homeBiddingHtml || '<div class="bz-home-empty">暂无招投标信息，<a href="#/bidding">进入专题查看</a></div>'}
    </div>
    <a class="bz-home-more" href="#/bidding">查看全部招投标专题 ›</a>
  </div>`;

  /* 产业元宇宙横栏：放在强脑科技（脑机接口）下面 */
  const metaverseBarHtml = `<a class="brainco-bar metaverse-bar" href="#/metaverse">
    <div class="brainco-bar-left">
      <div class="brainco-bar-badge">🌐 产业元宇宙 · 3D 展厅</div>
      <div class="brainco-bar-t">杭州上城区 · 产业元宇宙展厅</div>
      <div class="brainco-bar-d">20 个真实项目展板 · 数字人讲解 · 强脑科技展位 · VR 模式</div>
      <div class="brainco-bar-chips">
        <span>3D 漫游</span><span>数字人讲解</span><span>分享海报</span><span>WebXR</span>
      </div>
      <div class="brainco-bar-cta">进入展厅 · 3D 看项目 ›</div>
    </div>
    <div class="metaverse-bar-art">🌐<span>3D</span></div>
  </a>`;

  /* 战略合作伙伴横栏：塔建集团 · 工商业光伏与储能 */
  const tajianBarHtml = `<a class="brainco-bar tajian-bar" href="#/tajian">
    <div class="brainco-bar-left">
      <div class="brainco-bar-badge">🌞 战略合作伙伴 · 塔建集团</div>
      <div class="brainco-bar-t">工商业光伏 + 储能 · 浙江全链路新能源服务商</div>
      <div class="brainco-bar-d">整镇整村能源 · 工商业光伏 · 工商业储能 · 源网荷储充一体化微电网</div>
      <div class="brainco-bar-chips">
        <span>70+ 整村光伏</span><span>9.36MW 村级微电网</span><span>2MW/4MWh 储能</span><span>华为 EMS</span>
      </div>
      <div class="brainco-bar-cta">进入专题 · 看业务与合作 ›</div>
    </div>
    <div class="tj-bar-logo"><img src="/static/tajian/tajian-logo.png" alt="塔建集团" loading="lazy"></div>
    <div class="brainco-bar-brand">
      <img class="brainco-bar-logo tj-bar-img" src="/static/tajian/company-cover.jpg" alt="塔建集团" loading="lazy">
    </div>
  </a>`;

  /* 战略合作伙伴横栏：强脑科技专题（放在发布信息下面） */
  /* 产教合作伙伴横栏：中甲AI */
  const zhongjiaBarHtml = `<a class="brainco-bar zhongjia-bar" href="#/zhongjia">
    <div class="brainco-bar-left">
      <div class="brainco-bar-badge">🎓 产教合作伙伴 · 中甲AI</div>
      <div class="brainco-bar-t">AI 职业技能实训 · AIGC 影视创作 × AI 大模型开发</div>
      <div class="brainco-bar-d">20000㎡ 教学科研总部 · 1000+ 联动高校 · 1000+ 就业合作单位</div>
      <div class="brainco-bar-chips">
        <span>AIGC 短剧</span><span>大模型 / RAG</span><span>真实项目实训</span><span>人才输送</span>
      </div>
      <div class="brainco-bar-cta">进入专题 · 看课程与五大合作方向 ›</div>
    </div>
    <div class="zhongjia-bar-art" aria-hidden="true"><b>中甲AI</b><i>产教合作</i></div>
  </a>`;

  /* 代理项目横栏：河上镇大桥福泽园公墓（2026-12-21 新增） */
  const fuzeyuanBarHtml = `<a class="brainco-bar fuzeyuan-bar" href="#/fuzeyuan">
    <div class="brainco-bar-left">
      <div class="brainco-bar-badge">🤝 代理项目 · 福泽园公墓</div>
      <div class="brainco-bar-t">河上镇大桥福泽园公墓 · 萧山 · 河上镇</div>
      <div class="brainco-bar-d">萧山区河上镇大桥村 · 西大山倚靠 永兴河环抱 · 生态墓 / 精品墓 / 艺术设计墓</div>
      <div class="brainco-bar-chips">
        <span>萧山 · 河上镇</span><span>生态墓 / 精品墓 / 艺术设计墓</span><span>祭扫班车</span><span>自驾约 1 小时</span>
      </div>
      <div class="brainco-bar-cta">进入专题 · 看项目与代理政策 ›</div>
    </div>
    <div class="zhongjia-bar-art" aria-hidden="true"><b>福泽园</b><i>代理项目</i></div>
  </a>`;

  /* 代理项目专题横条（2026-12-22 新增）：一页看全 强脑科技 / 福泽园 / 中甲AI / 360GEO */
  const agencyBarHtml = `<a class="brainco-bar agency-bar" href="#/agency">
    <div class="brainco-bar-left">
      <div class="brainco-bar-badge">🤝 代理项目专题</div>
      <div class="brainco-bar-t">强脑科技 · 福泽园公墓 · 中甲AI · 360GEO · 算力投资</div>
      <div class="brainco-bar-d">一个入口看全：战略合作伙伴 / 代理项目 / 产教培训 / GEO 推广 / 算力服务器投资</div>
      <div class="brainco-bar-chips">
        <span>强脑科技</span><span>福泽园公墓</span><span>中甲AI 培训</span><span>360GEO</span><span>算力服务器投资</span>
      </div>
      <div class="brainco-bar-cta">进入代理项目专题 ›</div>
    </div>
    <div class="zhongjia-bar-art" aria-hidden="true"><b>代理项目</b><i>专题</i></div>
  </a>`;

  const braincoBarHtml = `<a class="brainco-bar" href="#/brainco">
    <div class="brainco-bar-left">
      <div class="brainco-bar-badge">🤝 战略合作伙伴 · BrainCo 强脑科技</div>
      <div class="brainco-bar-t">脑机接口 + 具身智能 · 高校整体解决方案</div>
      <div class="brainco-bar-d">灵巧手 · 双臂机器人 · 32 通道脑电 · 脑控机器人 · 数据采集平台</div>
      <div class="brainco-bar-chips">
        <span>双形态部署</span><span>自研灵巧手</span><span>多模态数采</span><span>高校 / 科研</span>
      </div>
      <div class="brainco-bar-cta">进入专题 · 看产品与报价 ›</div>
    </div>
    <div class="brainco-bar-brand">
      <img class="brainco-bar-logo" src="/static/brainco/brainco-logo.png" alt="BrainCo 强脑科技" loading="lazy">
    </div>
  </a>`;

  /*
   * 首页顺序：
   *   通知 → 短视频 → AI 搜索 → 发布横栏 → 主入口宫格 → …
   *
   * 原来的顶部轮播（home-banner）已停用：
   * 它和下面的短视频区其实是同一批内容，重复展示；
   * 现在把短视频区整体提到最上面，取代轮播的位置。
   */
  const honorBarHtml = `<a class="honor-home-bar" href="#/about">
    <div class="honor-home-mark">AWARD</div>
    <div class="honor-home-body">
      <div class="honor-home-brandline"><span class="honor-home-con">恭喜！</span></div>
      <b>荣获 2026 杭州市电子商务创新创业大赛 · 三等奖</b>
      <span>“最具发展潜力项目” · 浙江省商务厅指导 / 杭州市商务局主办</span>
      <!--
        华为资质单独一行。
        之前把它插在获奖标题和主办单位之间，把「获奖」这一块读散了，
        现在用一条分隔线隔开，作为并列的第二项荣誉。
      -->
      <div class="honor-home-sub">
        <!-- 彩色官方 LOGO：深蓝横栏上用白色小底承托，红色花瓣才看得清 -->
        <span class="honor-home-hw-pill"><img src="/static/huawei-logo-color.png" alt="HUAWEI"></span>
        <b>成为华为官方服务商和经销商（浙江）</b>
        <span style="opacity:.5">·</span>
        <b>🏅 成为百度渠道服务商</b>
      </div>
    </div>
    <img class="honor-home-logo-right" src="/static/logo@2x.png" alt="小鱼来了">
  </a>`;

  const opcBarHtml = `<a class="opc-home-bar" href="#/opc">
    <div class="opc-home-copy">
      <div class="opc-home-badge">OPC 服务专区 · 独立入口</div>
      <div class="opc-home-t">OPC服务，让 OPC 获得更多的扶持和发展</div>
      <div class="opc-home-d">短视频 / AI 工具 / 数据标注 / 3D / 光伏储能 / 投标服务 · 真实项目，先选方向再接单</div>
      <div class="opc-home-cta">进入 OPC 服务专区 ›</div>
    </div>
    <div class="opc-home-art" aria-hidden="true"><b>OPC</b><i>社区</i></div>
  </a>`;

  /* 场景横栏：横条 + 下拉「近 10 天项目内容」（数据接口 /api/hangzhou/scenes-recent） */
  const scHomeItemHtml = (it) => {
    const href = it.kind === 'baidu'
      ? `#/hangzhou?tab=baidu&open=${encodeURIComponent(it.id)}`
      : (it.kind === 'cap'
        ? `#/hangzhou?tab=hangzhou&hzsub=caps&open=${encodeURIComponent(it.id)}`
        : `#/hangzhou?tab=hangzhou&hzsub=needs&open=${encodeURIComponent(it.id)}`);
    return `<a class="sc-drop-item" href="${href}">
      <span class="sc-drop-date">${ui.esc(String(it.date || '').slice(5, 10))}</span>
      <span class="sc-drop-body">
        <span class="sc-drop-t">${ui.esc(it.title || '')}</span>
        <span class="sc-drop-m"><i class="sc-drop-src sc-src-${ui.esc(it.source || 'baidu')}">${it.source === 'baidu' ? '百度场景' : '杭州场景'}</i>${ui.esc(it.typeName || '')}${it.status ? ' · ' + ui.esc(it.status) : ''}${it.deadline ? ' · 截止 ' + ui.esc(String(it.deadline).slice(5, 16)) : ''}</span>
      </span>
    </a>`;
  };
  /* 场景横栏：横条 + 下面自动显示「近 10 天项目内容」（不需要点击下拉） */
  const scenesBarHtml = `<div class="sc-home-bar" id="sc-home-bar">
    <div class="sc-home-top">
      <a class="sc-home-main" href="#/hangzhou">
        <div class="sc-home-badge">🎯 场景广场 · 每周更新</div>
        <div class="sc-home-t">场景机会，直接对上</div>
        <div class="sc-home-d">杭州「AI+X」场景机会清单 + 百度场景公开询价 / 垂直招募任务</div>
        <div class="sc-home-cta">进入场景广场 ›</div>
      </a>
    </div>
    <div class="sc-home-drop-title">🗓 近 10 天项目内容 <span>${homeRecentScenes.length} 条</span></div>
    <div class="sc-home-drop" id="sc-home-drop">
      ${homeRecentScenes.length ? homeRecentScenes.map(scHomeItemHtml).join('') : '<div class="sc-drop-empty">近 10 天暂无新项目，<a href="#/hangzhou">进入场景广场</a>查看全部</div>'}
      <a class="sc-drop-more" href="#/hangzhou">查看全部场景项目 ›</a>
    </div>
  </div>`;

  /* 代理项目横栏下面自动显示的 5 个项目 */
  const agencyDropHtml = `<div class="ag-home-grid" id="ag-home-grid">
    ${[
      { href: '#/brainco', art: '🧠', name: '强脑科技 · BrainCo', desc: '脑机接口 + 具身智能 · 高校整体解决方案', badge: '战略合作伙伴' },
      { href: '#/fuzeyuan', art: '🕊️', name: '河上镇大桥福泽园公墓', desc: '萧山区河上镇 · 生态墓 / 精品墓 / 艺术设计墓', badge: '代理项目' },
      { href: '#/zhongjia', art: '🎓', name: '中甲AI · AI 培训', desc: 'AI 职业技能实训 · AIGC 影视创作 × 大模型开发', badge: '产教合作伙伴' },
      { href: '#/geo', art: '🤖', name: '360GEO', desc: 'AI 搜索时代 · 让 AI 读懂并推荐你的品牌', badge: 'GEO 推广' },
      { href: '#/suansuan', art: '⚡', name: '算力服务器投资', desc: '中算控股 × 硅普科技 · 15 万元/卡 · 每月回报 7,500 元/卡', badge: '代理项目' },
    ].map((x) => `<a class="ag-home-item" href="${x.href}">
      <span class="ag-home-art">${x.art}</span>
      <span class="ag-home-body">
        <span class="ag-home-badge">${ui.esc(x.badge)}</span>
        <span class="ag-home-name">${ui.esc(x.name)}</span>
        <span class="ag-home-desc">${ui.esc(x.desc)}</span>
      </span>
      <span class="ag-home-go">›</span>
    </a>`).join('')}
  </div>`;

  const SECTIONS = {
    publish: publishBarHtml,
    grid: gridHtml,
    scenes: scenesBarHtml,
    topic: topicHtml,
    events: eventQuickHtml,
    brainco: braincoBarHtml,
    zhongjia: zhongjiaBarHtml,
    tajian: tajianBarHtml,
    fuzeyuan: fuzeyuanBarHtml,
    agency: agencyBarHtml + agencyDropHtml,
    projects: projectBarHtml,
    bidding: biddingBarHtml,
    opc: opcBarHtml,
    ecom: ecomBarHtml,
    promos: promoHtml,
    rec: `${loginStrip}${recHtml}`,
    industries: industryHtml,
    /* metaverse: metaverseBarHtml, —— 2026-12-02 起暂时隐藏 */
    latest: latestHtml,
    cases: casesHtml,
    stats: statsHtml,
  };
  const DEFAULT_ORDER = [
    /*
     * 「最新发布」放第一位：AI 搜索横栏是独立渲染的（在 sections 之前），
     * 所以 latest 排第一就等于「紧跟在 AI 搜索下面」。
     */
    'latest',
    'publish', 'grid', 'scenes', 'brainco', 'zhongjia', 'topic', 'tajian', 'fuzeyuan', 'agency', 'events', 'projects', 'bidding', 'ecom', 'opc',
    'promos', 'rec', 'industries', 'cases', 'stats',
  ];
  const order = (homeLayoutOrder && homeLayoutOrder.length ? homeLayoutOrder : DEFAULT_ORDER).filter(
    (id) => SECTIONS[id],
  );
  // 旧的自定义排序里没有招投标：插到「项目」下面、「电商」上面
  /* 代理项目（福泽园）：老的自定义排序里没有它 → 插在塔建专题后面 */
  /* 场景横栏：老的自定义排序里没有它 → 插在入口宫格后面 */
  if (!order.includes('scenes')) {
    const gi = order.indexOf('grid');
    const at = gi >= 0 ? gi + 1 : (order.indexOf('latest') >= 0 ? order.indexOf('latest') + 1 : 0);
    order.splice(at, 0, 'scenes');
  }
  if (!order.includes('fuzeyuan')) {
    const ti = order.indexOf('tajian');
    const at = ti >= 0 ? ti + 1 : (order.indexOf('events') >= 0 ? order.indexOf('events') : order.length);
    order.splice(at, 0, 'fuzeyuan');
  }
  /* 代理项目专题横栏：老的自定义排序里没有它 → 插在福泽园后面 */
  if (!order.includes('agency')) {
    const fi = order.indexOf('fuzeyuan');
    const at = fi >= 0 ? fi + 1 : (order.indexOf('events') >= 0 ? order.indexOf('events') : order.length);
    order.splice(at, 0, 'agency');
  }
  if (!order.includes('bidding')) {
    const pi = order.indexOf('projects');
    const ei = order.indexOf('ecom');
    const at = pi >= 0 ? pi + 1 : ei >= 0 ? ei : order.length;
    order.splice(at, 0, 'bidding');
  }
  if (!order.includes('ecom')) {
    const bi = order.indexOf('bidding');
    const oi = order.indexOf('opc');
    const at = oi >= 0 ? oi : (bi >= 0 ? bi + 1 : order.length);
    order.splice(at, 0, 'ecom');
  }
  if (!order.includes('opc')) {
    const ei = order.indexOf('ecom');
    order.splice(ei >= 0 ? ei + 1 : order.length, 0, 'opc');
  }
  /*
   * 「最新发布」固定放最上面（紧跟 AI 搜索）。
   * 后台可能存过旧的自定义排序，这里强制把它提到第一位，
   * 避免老配置的人看不到这次调整。
   */
  {
    const li = order.indexOf('latest');
    if (li > 0) {
      order.splice(li, 1);
      order.unshift('latest');
    }
  }

  const HIDDEN_SECTIONS = new Set(['fuzeyuan', 'brainco', 'tajian']);
  const orderedSections = order
    .filter((id) => !HIDDEN_SECTIONS.has(id))
    .map((id) => {
      const section = SECTIONS[id] || '';
      return id === 'latest' ? `${section}\n${adSlotHtml('home_mid')}` : section;
    }).join('\n');

  /**
   * 首页 Hero（2026-12 重设计）
   *
   * 原来首页是「公告 + 短视频 + 荣誉 + AI搜索」直接堆叠，没有真正的主视觉，
   * 首屏看起来像信息集散地。这里补一个明确的 Hero：
   *   深色底 + 网格 + 渐变光斑，突出「AI 驱动的产业信息平台」，
   *   并把 AI 搜索框收进来当主交互（原来它孤零零挂在公告下面）。
   * 搜索表单沿用原来的 id（ai-search-form / ai-search-q），JS 不用改。
   */
  const heroAiHtml = `<section class="hero-ai">
    <div class="hero-ai-kicker"><span class="hero-ai-dot"></span>AI 驱动的产业信息平台</div>
    <h1 class="hero-ai-title">让每一条好项目<br><em>被对的人看见</em></h1>
    <p class="hero-ai-sub">
      政府招商 <span class="hsep">·</span> 投融资 <span class="hsep">·</span> 项目 <span class="hsep">·</span>
      招投标 <span class="hsep">·</span> 活动 <span class="hsep">·</span> 贸易 <span class="hsep">·</span>
      补贴 <span class="hsep">·</span> 成果转化
    </p>

    <div class="hero-ai-search">${aiBarHtml}</div>

    <div class="hero-ai-signup">
      <a class="hs-btn" href="#/provider">注册成为服务商 <span>→</span></a>
    </div>
  </section>`;

  const html = `<div class="home-wrap">
    ${heroAiHtml}
    ${noticeHtml}
    ${shortHtml}
    ${honorBarHtml}

    ${orderedSections}

    ${adSlotHtml('home_bottom')}
    <div class="site-foot">
      <div class="site-foot-links">
        <a href="#/about">关于我们</a><i>·</i>
        <a href="#/privacy">隐私政策</a><i>·</i>
        <a href="#/terms">用户协议</a><i>·</i>
        <a href="#/disclaimer">免责声明</a><i>·</i>
        <a href="#/api">开放接口</a><i>·</i>
        <a href="#/contact-us">举报与投诉</a>
      </div>
      <div class="site-foot-meta">
        联系与举报：13456693544 · service@xiaoyulaile.icu<br>
        <span class="tiny">本站信息来自用户发布与公开渠道整理，仅供参考，不构成交易或投资建议</span>
        <div class="site-foot-org">运营主体：杭州硕鱼科技有限公司</div>
        <div class="site-foot-icp">
          <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener nofollow">浙ICP备2026106644号-1</a><span class="site-foot-icp-sep"> · </span><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener nofollow">浙ICP备2026116570号</a>
        </div>
      </div>
    </div>
  </div>`;

  const CAT_GRAD = { project: 0, event: 1, trade: 2 };
  const recTile = (l) => {
    const gi = CAT_GRAD[l.category] ?? 0;
    return `<a class="home-tile" href="#/detail/${ui.esc(l.id)}">
      <div class="art" style="background:${GRAD[gi]}">
        ${l.coverUrl ? `<img src="${ui.esc(ui.safeUrl(thumbUrl(l.coverUrl, 400)))}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:14px" loading="lazy">` : categoryIcon(l.category)}
      </div>
      <div class="t">${ui.esc(clip(l.title, 12))}</div>
      <div class="d">${ui.esc(l.cities?.[0]?.name || l.typeName || '查看详情')}</div>
    </a>`;
  };

  return {
    title: ctx.state.site?.name || '小鱼来了',
    content: html,
    activeTab: 'home',
    showBack: false,
    noTab: false,
    async mount(root) {

      /* AI 搜索横栏：直接带上关键词跳到搜索页 */
      root.querySelector('#ai-search-form')?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const kw = (root.querySelector('#ai-search-q')?.value || '').trim();
        if (!kw) return;
        ctx.nav(`#/search?q=${encodeURIComponent(kw)}`);
      });

      /* 电商搜索：回车或点🔍 跳到电商列表并按关键词筛 */
      root.querySelector('#ecom-search-form')?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const kw = (root.querySelector('#ecom-q')?.value || '').trim();
        ctx.nav(kw ? `#/list/ecommerce?q=${encodeURIComponent(kw)}` : '#/list/ecommerce');
      });
      /* 短视频横滑：一屏一个，指示点联动 */
      (() => {
        const box = root.querySelector('#home-shorts');
        const dots = [...root.querySelectorAll('#home-shorts-dots i')];
        if (!box || !dots.length) return;
        let cur = 0;
        const sync = () => {
          const cards = [...box.querySelectorAll('.short-card')];
          if (!cards.length) return;
          const w = cards[0].offsetWidth + 12;
          const i = Math.max(0, Math.min(cards.length - 1, Math.round(box.scrollLeft / w)));
          if (i !== cur) {
            cur = i;
            dots.forEach((d, k) => d.classList.toggle('on', k === i));
          }
        };
        box.addEventListener('scroll', sync, { passive: true });
        dots.forEach((d, i) =>
          d.addEventListener('click', () => {
            const cards = [...box.querySelectorAll('.short-card')];
            const card = cards[i];
            if (card) box.scrollTo({ left: card.offsetLeft - box.offsetLeft, behavior: 'smooth' });
          }),
        );
      })();

      /* 轮播：短视频 / 直播 */
      const banner = root.querySelector('#home-banner');
      if (banner) {
        const all = [...banner.querySelectorAll('.slide')];
        const dots = [...banner.querySelectorAll('.dots i')];
        let cur = 0;
        let timer = null;

        // 只播放当前这一位的视频，其余暂停并归零
        const syncVideo = () => {
          all.forEach((el, i) => {
            const v = el.querySelector('video');
            if (!v) return;
            if (i === cur) v.play().catch(() => {});
            else {
              v.pause();
              try { v.currentTime = 0; } catch { /* ignore */ }
            }
          });
        };
        const go = (n) => {
          cur = (n + all.length) % all.length;
          all.forEach((el, i) => el.classList.toggle('on', i === cur));
          dots.forEach((el, i) => el.classList.toggle('on', i === cur));
          syncVideo();
        };
        const start = () => {
          if (all.length < 2) return;
          timer = setInterval(() => go(cur + 1), 5000);
        };

        dots.forEach((d) => d.addEventListener('click', (e) => {
          e.stopPropagation();
          clearInterval(timer);
          go(Number(d.dataset.dot));
          start();
        }));

        all.forEach((el) => el.addEventListener('click', (e) => {
          const mute = e.target.closest('[data-mute]');
          if (mute) {
            e.stopPropagation();
            const v = el.querySelector('video');
            if (v) {
              v.muted = !v.muted;
              if (!v.muted) v.play().catch(() => {});
              mute.textContent = v.muted ? '🔇' : '🔊';
            }
            return;
          }
          if (el.dataset.href) ctx.nav(el.dataset.href);
        }));

        banner.addEventListener('mouseenter', () => clearInterval(timer));
        banner.addEventListener('mouseleave', start);
        // 标签页切到后台时暂停视频
        const onVis = () => {
          all.forEach((el) => {
            const v = el.querySelector('video');
            if (!v) return;
            if (document.hidden) v.pause();
          });
          if (!document.hidden) syncVideo();
        };
        document.addEventListener('visibilitychange', onVis);
        syncVideo();
        start();
      }

      /* 推荐 Tab */
      const recBox = root.querySelector('#home-rec');
      const renderRec = (cat) => {
        if (!recBox) return;
        const list = recPools[cat] || [];
        recBox.innerHTML = list.length
          ? list.slice(0, 10).map(recTile).join('')
          : '<div class="tiny dim" style="padding:12px 4px">暂无推荐内容</div>';
      };
      root.querySelectorAll('[data-rec]').forEach((tab) => {
        tab.addEventListener('click', () => {
          root.querySelectorAll('[data-rec]').forEach((el) => el.classList.toggle('on', el === tab));
          renderRec(tab.dataset.rec);
        });
      });
      renderRec('project');

      /* 群聊 / 通讯录需要登录 */
      root.querySelectorAll('.home-card[data-auth="1"]').forEach((card) => {
        card.addEventListener('click', (e) => {
          if (isLoggedIn()) return;
          e.preventDefault();
          ui.toast('请先登录后再使用', 'err');
          ctx.nav(`#/login?redirect=${encodeURIComponent(card.getAttribute('href'))}`);
        });
      });
    },
  };
}

/* ================================================================== */
/* 列表页                                                              */
/* ================================================================== */

/* ------------------------------------------------------------------ *
 * 批量转发页面
 *
 * 之前「转发」只在列表页右上角，首页根本没有入口 ——
 * 用户找不到功能等于没有。这里单独做一个页面，
 * 从首页顶栏「📤 转发」进去，勾几条信息就能生成群发文案。
 * ------------------------------------------------------------------ */

export async function renderBroadcast(ctx, params) {
  if (!isLoggedIn()) {
    ctx.nav(`#/login?redirect=${encodeURIComponent('#/broadcast')}`);
    return { title: '批量转发', content: '<div class="page"><div class="empty">正在跳转登录…</div></div>', noTab: true };
  }

  const res = await service.listings({ pageSize: 50, sort: 'latest' }).catch(() => ({ items: [] }));
  const items = res.items || [];

  const rowHtml = (l) =>
    l
      ? `<a class="item" href="#/detail/${ui.esc(l.id)}">
          <div class="item-body">
            <div class="item-title">${ui.esc(l.title || '')}</div>
            <div class="tiny dim mt4">${ui.esc(l.typeName || l.categoryName || '')} · ${ui.esc(ui.fmtDate ? ui.fmtDate(l.publishedAt) : '')}</div>
          </div>
        </a>`
      : '';

  const html = `<div class="page">
    <div class="row between mb8">
      <h2 style="font-size:19px">📤 批量转发</h2>
      <span class="tiny dim">共 ${items.length} 条</span>
    </div>
    <div class="tiny dim mb12">
      勾选要群发的信息（最多 30 条）→ 自动生成一段可粘贴到微信的文案。<br>
      文案会按发布时间排序、只保留主标题，末尾带站内链接。
    </div>

    <div class="card card-pad mb12">
      <div class="row between mb6">
        <div class="strong" style="font-size:13px">🤖 AI 帮我选</div>
        <span class="tiny dim">说一句话，自动勾出相关的几条</span>
      </div>
      <div class="row gap8">
        <input class="input grow" id="bc-ai-q" maxlength="60"
          placeholder="例如：储能相关的 / 华南的算力 / 有金额的转让项目">
        <button class="btn btn-sm btn-primary" id="bc-ai-go" type="button" style="flex:none">AI 搜索</button>
      </div>

      <!-- 筛选：板块 / 城市 / 日期 -->
      <div class="bc-filters mt8">
        <div class="bc-filter-row">
          <span class="bc-filter-label">板块</span>
          <div class="chips scroll" id="bc-cats">
            <a class="chip active" data-cat="">全部</a>
            <a class="chip" data-cat="project">项目</a>
            <a class="chip" data-cat="event">活动</a>
            <a class="chip" data-cat="trade">贸易</a>
            <a class="chip" data-cat="tech">成果</a>
            <a class="chip" data-cat="bidding">招投标</a>
          </div>
        </div>
        <div class="bc-filter-row">
          <span class="bc-filter-label">城市</span>
          <input class="input bc-filter-city" id="bc-city" maxlength="20" placeholder="如：杭州（留空不限）">
        </div>
        <div class="bc-filter-row">
          <span class="bc-filter-label">日期</span>
          <input class="input bc-filter-date" id="bc-date-from" type="date">
          <span class="tiny dim">至</span>
          <input class="input bc-filter-date" id="bc-date-to" type="date">
          <button class="btn btn-sm" id="bc-filter-clear" type="button" style="flex:none">清除</button>
        </div>
      </div>

      <div class="tiny dim mt6" id="bc-ai-tip">AI 不可用时会自动退回关键词匹配，不会没结果</div>
      <div class="chips scroll mt8" id="bc-saved"></div>
    </div>
    <div class="card list-grid" id="list-box">
      ${items.length ? items.map(rowHtml).join('') : ui.emptyState('📭', '还没有可转发的信息')}
    </div>
  </div>`;

  return {
    title: '批量转发',
    content: html,
    activeTab: '',
    showBack: true,
    async mount(root) {
      const box = root.querySelector('#list-box');
      if (!box || !items.length) return;

      // 页面上没有独立的按钮，这里造一个隐藏按钮交给 bindPicking
      const btn = document.createElement('button');
      btn.className = 'btn btn-sm';
      btn.type = 'button';
      btn.style.display = 'none';
      root.querySelector('.page')?.appendChild(btn);

      const { bindPicking } = await import('./broadcast.js');
      bindPicking(root, box, btn);
      btn.click(); // 直接进入多选模式
      btn.style.display = 'none';

      /* ---------------- AI 帮我选 ---------------- */
      const qEl = root.querySelector('#bc-ai-q');
      const goBtn = root.querySelector('#bc-ai-go');
      const tipEl = root.querySelector('#bc-ai-tip');
      const savedBox = root.querySelector('#bc-saved');

      /*
       * 常用搜索：每次搜完自动记一条（去重、最多 8 条），存在本地。
       * 不用另外点「保存」——用户搜过什么本来就是他想反复用的，
       * 想删掉点 chip 上的 ✕ 就行。
       */
      const SAVED_KEY = 'xyl_bcast_saved';

      const loadSaved = () => {
        try {
          const arr = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
          return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string').slice(0, 8) : [];
        } catch {
          return [];
        }
      };

      const storeSaved = (arr) => {
        try {
          localStorage.setItem(SAVED_KEY, JSON.stringify(arr.slice(0, 8)));
        } catch {
          /* 隐私模式忽略 */
        }
      };

      let saved = loadSaved();

      const paintSaved = () => {
        if (!savedBox) return;
        if (!saved.length) {
          savedBox.innerHTML = '';
          return;
        }
        savedBox.innerHTML =
          `<span class="tiny dim" style="flex:none;display:flex;align-items:center">常用：</span>` +
          saved
            .map(
              (q) =>
                `<a class="chip" href="javascript:;" data-q="${ui.esc(q)}">${ui.esc(q)}<span class="chip-x" data-del="${ui.esc(q)}">✕</span></a>`,
            )
            .join('');
      };

      /* 本地存一份做即时反馈，同时推到账号上（换设备也能带走） */
      const syncSaved = () => {
        storeSaved(saved);
        service.broadcastSavedSave(saved).catch(() => {});
      };

      const remember = (q) => {
        const v = String(q || '').trim();
        if (!v) return;
        saved = [v, ...saved.filter((x) => x !== v)].slice(0, 8);
        syncSaved();
        paintSaved();
      };

      savedBox?.addEventListener('click', (e) => {
        const del = e.target.closest('[data-del]');
        if (del) {
          e.preventDefault();
          e.stopPropagation();
          const q = del.getAttribute('data-del');
          saved = saved.filter((x) => x !== q);
          syncSaved();
          paintSaved();
          return;
        }
        const chip = e.target.closest('[data-q]');
        if (!chip) return;
        e.preventDefault();
        if (qEl) qEl.value = chip.getAttribute('data-q');
        pick();
      });

      paintSaved();

      /*
       * 进页面先拉账号里的常用搜索：
       *   账号有 → 以账号为准（换设备后本地是空的，这样能立刻看到）
       *   账号没有但本地有 → 把本地的推上去（老用户第一次用新版时迁移）
       */
      (async () => {
        try {
          const r = await service.broadcastSaved();
          const remote = (r && r.list) || [];
          if (remote.length) {
            saved = remote.slice(0, 8);
            storeSaved(saved);
            paintSaved();
          } else if (saved.length) {
            service.broadcastSavedSave(saved).catch(() => {});
          }
        } catch {
          /* 未登录或网络问题就用本地的，不影响使用 */
        }
      })();

      /* ---------------- 筛选：板块 / 城市 / 日期 ---------------- */
      const catsBox = root.querySelector('#bc-cats');
      catsBox?.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-cat]');
        if (!chip) return;
        e.preventDefault();
        const cat = chip.getAttribute('data-cat') || '';
        if (!cat) {
          // 「全部」= 清掉其他选择
          catsBox.querySelectorAll('.chip').forEach((el) => el.classList.toggle('active', el === chip));
          return;
        }
        chip.classList.toggle('active');
        const all = catsBox.querySelector('[data-cat=""]');
        const anyOn = catsBox.querySelectorAll('[data-cat]:not([data-cat=""]) .active, [data-cat]:not([data-cat=""]).active').length > 0;
        if (all) all.classList.toggle('active', !anyOn);
      });

      root.querySelector('#bc-filter-clear')?.addEventListener('click', () => {
        catsBox?.querySelectorAll('.chip').forEach((el) => el.classList.toggle('active', !el.getAttribute('data-cat')));
        const c = root.querySelector('#bc-city');
        const f = root.querySelector('#bc-date-from');
        const t = root.querySelector('#bc-date-to');
        if (c) c.value = '';
        if (f) f.value = '';
        if (t) t.value = '';
        ui.toast('筛选条件已清除', 'ok');
      });

      const pick = async () => {
        const query = String(qEl?.value || '').trim();
        /* 筛选条件：板块（可多选）/ 城市 / 日期区间 */
        const cats = [...(root.querySelectorAll('#bc-cats .chip.active') || [])]
          .map((el) => el.getAttribute('data-cat') || '')
          .filter(Boolean);
        const city = String(root.querySelector('#bc-city')?.value || '').trim();
        const dateFrom = String(root.querySelector('#bc-date-from')?.value || '');
        const dateTo = String(root.querySelector('#bc-date-to')?.value || '');

        if (!query && !cats.length && !city && !dateFrom && !dateTo) {
          ui.toast('写一句要找什么，或用下面的板块 / 城市 / 日期筛选', 'err');
          qEl?.focus();
          return;
        }
        const old = goBtn.textContent;
        goBtn.disabled = true;
        goBtn.textContent = 'AI 搜索中…';
        try {
          /*
           * 不传 ids —— 让服务端在整个库里找，而不是只在当前显示的这几十条里找。
           * 用户要的是「从全部项目里挑出我需要的」，翻不到的页面就等于不存在。
           */
          const r = await service.broadcastPick({ query, categories: cats, city, dateFrom, dateTo });
          const ids = (r && r.ids) || [];
          const found = (r && r.items) || [];

          // 清掉上一次 AI 注入的结果和已勾状态
          box.querySelectorAll('.item.sel').forEach((el) => el.click());
          box.querySelectorAll('.item.ai-hit').forEach((el) => el.remove());

          if (!ids.length) {
            if (tipEl) tipEl.textContent = (r && r.note) || '没找到相关的，换个说法试试（比如只写行业、城市或「有金额」）';
            ui.toast('没找到相关的，换个说法试试', 'err');
            return;
          }

          // 结果里有的、页面上还没渲染的，插到列表最前面
          const frag = document.createDocumentFragment();
          for (const brief of found) {
            const exist = box.querySelector(`a.item[href="#/detail/${brief.id}"]`);
            if (exist) {
              exist.classList.add('ai-hit');
              continue;
            }
            const wrap = document.createElement('div');
            wrap.innerHTML = rowHtml(brief);
            const node = wrap.firstElementChild;
            if (node) {
              node.classList.add('ai-hit');
              frag.appendChild(node);
            }
          }
          box.insertBefore(frag, box.firstChild);

          // 逐条模拟点击，交给 bindPicking 维护勾选状态
          let hit = 0;
          for (const id of ids) {
            const el = box.querySelector(`a.item[href="#/detail/${id}"]`);
            if (el && !el.classList.contains('sel')) {
              el.click();
              hit += 1;
            }
          }

          if (tipEl) {
            tipEl.textContent =
              `${r.mode === 'ai' ? 'AI' : '关键词'}在全库 ${r.scanned || 0} 条里挑出 ${hit} 条，已自动勾选` +
              (r.note ? `（${r.note}）` : '');
          }
          remember(query);
          box.querySelector('.item.sel')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
          ui.toast(`已从全库挑出 ${hit} 条，可直接生成文案`, 'ok');
        } catch (err) {
          ui.toast(err.message || 'AI 搜索失败', 'err');
        } finally {
          goBtn.disabled = false;
          goBtn.textContent = old;
        }
      };

      goBtn?.addEventListener('click', pick);
      qEl?.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          pick();
        }
      });
    },
  };
}

/* ================================================================== */
/* 浙江网上技术市场（51jishu.org.cn/transact）· 交易大厅快照展示         */
/* ================================================================== */
const ZJ_MATURITY = { small: '小试', pilot: '中试', production: '产业化', demo: '样机', development: '研发阶段' };
const ZJ_TRANSFER = {
  patent_transfer: '专利转让', ordinary: '普通许可', exclusive: '独占许可',
  apply_transfer: '申请权转让', exclude: '排他许可', free: '无偿转让',
};
const ZJ_FIELD = {
  electronic_information: '电子信息', modern_agriculture: '现代农业',
  biomedicine_medical_devices: '生物医药与医疗器械', advanced_manufacturing: '高端装备制造',
  materials: '新材料', environmental_protection: '节能环保', new_energy_conservation: '新能源与节能',
  modern_transportation: '现代交通', medical_devices: '医疗器械', biologics: '生物制品',
  high_equipment_manufacturing: '高端装备制造', agriculture_health: '农业与大健康',
};
const ZJ_COOP = { other: '其他', 'tech-development': '技术开发' };
const ZJ_PRICING = { definite: '一口价', negotiable: '面议', range: '区间价' };
const zjMap = (m, v) => String(v || '').split(',').map((x) => m[x.trim()] || '').filter(Boolean).join(' / ');

function zjBadge(it) {
  if (it.kind === 'listing' || it.kind === 'auction') {
    const active = !it.archived && it.statusText !== '已截止';
    return `<span class="zj-badge ${active ? 'on' : 'off'}">${ui.esc(it.statusText || (active ? '进行中' : '已结束'))}</span>`;
  }
  if (it.kind === 'achievement') {
    const ptxt = it.priceText || (it.pricingType === 'negotiable' ? '面议' : '');
    return `<span class="zj-badge price">${ui.esc(ptxt || '成果转让')}</span>`;
  }
  return `<span class="zj-badge demand">技术需求</span>`;
}

function zjMeta(it) {
  const rows = [];
  if (it.kind === 'listing' || it.kind === 'auction') {
    if (it.org) rows.push(`🏢 ${ui.esc(it.org)}`);
    if (it.projectNo) rows.push(`🔖 ${ui.esc(it.projectNo)}`);
    if (it.count) rows.push(`📦 ${Number(it.count)} 项成果`);
    const b = ui.fmtDate(it.publishedAt); const e = ui.fmtDate(it.deadlineAt);
    if (b || e) rows.push(`📅 ${b || '—'} 至 ${e || '—'}`);
  } else if (it.kind === 'achievement') {
    if (it.owner) rows.push(`🏢 ${ui.esc(it.owner)}`);
    if (it.serial) rows.push(`🔖 ${ui.esc(it.serial)}`);
    const f = zjMap(ZJ_FIELD, it.technosphere); if (f) rows.push(`🏷 ${ui.esc(f)}`);
    const m = ZJ_MATURITY[it.maturity]; if (m) rows.push(`🔬 ${m}`);
    const tr = zjMap(ZJ_TRANSFER, it.transferMode); if (tr) rows.push(`🔁 ${ui.esc(tr)}`);
    const d = ui.fmtDate(it.publishedAt); if (d) rows.push(`📅 ${d}`);
  } else if (it.kind === 'demand') {
    if (it.serial) rows.push(`🔖 ${ui.esc(it.serial)}`);
    const cp = zjMap(ZJ_COOP, (it.cooperationType || []).join(','));
    if (cp && cp !== '其他') rows.push(`🤝 ${ui.esc(cp)}`);
    const f = zjMap(ZJ_FIELD, it.technosphere); if (f) rows.push(`🏷 ${ui.esc(f)}`);
    if (it.pricingType) rows.push(`💰 ${ZJ_PRICING[it.pricingType] || ui.esc(it.pricingType)}`);
    const s = ui.fmtDate(it.startAt); const e = ui.fmtDate(it.endAt);
    if (s || e) rows.push(`📅 ${s || '—'} 至 ${e || '—'}`);
  }
  return rows.join('<span class="zj-dot">·</span>');
}

function zjCardHtml(it) {
  const typeLabel = it.kind === 'listing' ? (it.kindName || '挂牌交易') : it.kind === 'auction' ? (it.kindName || '竞价拍卖') : (it.kindName || '');
  return `<div class="zj-card" data-zjid="${ui.esc(it.id)}">
    <div class="zj-card-top">
      <span class="zj-kind">${ui.esc(typeLabel)}</span>
      ${zjBadge(it)}
    </div>
    <div class="zj-card-title">${ui.esc(it.title || '')}</div>
    <div class="zj-card-meta">${zjMeta(it)}</div>
  </div>`;
}

function openZjDetail(it) {
  const rows = [];
  const add = (k, v) => { if (v) rows.push(`<div class="zj-dt-row"><span>${k}</span><b>${ui.esc(v)}</b></div>`); };
  add(it.kind === 'achievement' ? '成果方' : (it.kind === 'demand' ? '发布方' : '服务机构'), it.owner || it.org || '');
  if (it.projectNo) add('项目编号', it.projectNo);
  if (it.serial) add('编号', it.serial);
  if (it.kind === 'listing' || it.kind === 'auction') {
    add('项目类型', it.kindName || '');
    add('当前状态', it.statusText || '');
    add('成果数量', it.count ? `${it.count} 项` : '');
    add('公告时间', ui.fmtDate(it.publishedAt, true));
    add('截止时间', ui.fmtDate(it.deadlineAt, true));
  } else if (it.kind === 'achievement') {
    add('价格', it.priceText || (it.pricingType === 'negotiable' ? '面议' : ''));
    add('技术领域', zjMap(ZJ_FIELD, it.technosphere));
    add('成熟度', ZJ_MATURITY[it.maturity] || '');
    add('转化方式', zjMap(ZJ_TRANSFER, it.transferMode));
    add('专利数量', it.patent ? `${it.patent} 项` : '');
    add('发布时间', ui.fmtDate(it.publishedAt, true));
  } else if (it.kind === 'demand') {
    add('合作模式', zjMap(ZJ_COOP, (it.cooperationType || []).join(',')));
    add('价格方式', ZJ_PRICING[it.pricingType] || it.pricingType || '');
    add('技术领域', zjMap(ZJ_FIELD, it.technosphere));
    add('报名起止', `${ui.fmtDate(it.startAt) || '—'} 至 ${ui.fmtDate(it.endAt) || '—'}`);
    add('发布单位', it.anonymous ? '匿名发布（登录后可见）' : (it.owner || ''));
  }
  const safe = ui.safeUrl(it.url);
  ui.openSheet({
    title: it.title || '详情',
    content: `<div class="zj-detail">
      <div class="zj-dt-tags"><span class="zj-kind">${ui.esc(it.kindName || '')}</span> ${zjBadge(it)}</div>
      <div class="zj-dt-rows">${rows.join('')}</div>
      <div class="zj-dt-tip">以上为浙江网上技术市场公开信息快照字段；完整公告、成果清单与报名请前往原页面查看。</div>
      <a class="btn btn-primary btn-block mt12" href="${ui.esc(safe)}" target="_blank" rel="noopener" style="text-decoration:none;text-align:center">前往浙江网上技术市场查看原页面 ↗</a>
    </div>`,
  });
}

function initZjtech(root) {
  const box = root.querySelector('#zjtech');
  if (!box) return;
  const tabsEl = box.querySelector('#zjtech-tabs');
  const listEl = box.querySelector('#zjtech-list');
  const moreEl = box.querySelector('#zjtech-more');
  const qEl = box.querySelector('#zjtech-q');
  const chipsEl = box.querySelector('#zjtech-chips');
  const atEl = box.querySelector('#zjtech-at');
  const state = { kind: 'listing', page: 1, q: '', archived: 0, total: 0, pages: 1, loading: false, items: [] };
  let counts = {};
  let totals = {};
  let active = {};
  const LIMIT = 12;

  const updateTabCounts = () => {
    tabsEl.querySelectorAll('[data-zjk]').forEach((b) => {
      const k = b.dataset.zjk;
      const n = k === 'achievement' || k === 'demand' ? totals[k] : counts[k];
      const el = b.querySelector('i');
      if (el && n !== undefined) el.textContent = n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : String(n);
    });
  };
  const renderChips = () => {
    if (state.kind === 'listing') {
      chipsEl.innerHTML = `<button type="button" class="zj-chip ${!state.archived && !state.q ? 'active' : ''}" data-zja="0">正在挂牌 ${active.listing !== undefined ? active.listing : '…'}</button>
        <button type="button" class="zj-chip ${state.archived || state.q ? 'active' : ''}" data-zja="1">全部挂牌 ${counts.listing !== undefined ? counts.listing : '…'}</button>`;
    } else if (state.kind === 'auction') {
      chipsEl.innerHTML = `<span class="zj-chip-tip">共 ${counts.auction !== undefined ? counts.auction : '…'} 场竞价拍卖（当前均已结束，按公告时间倒序）</span>`;
    } else if (state.kind === 'achievement') {
      chipsEl.innerHTML = `<span class="zj-chip-tip">官方共 ${Number(totals.achievement || 0).toLocaleString()} 条成果 · 这里展示最新 ${counts.achievement || 0} 条</span>`;
    } else {
      chipsEl.innerHTML = `<span class="zj-chip-tip">官方共 ${Number(totals.demand || 0).toLocaleString()} 条需求 · 这里展示最新 ${counts.demand || 0} 条</span>`;
    }
  };
  const renderMore = () => {
    if (state.page < state.pages) {
      moreEl.innerHTML = `<button class="btn btn-outline btn-block" type="button" id="zjtech-more-btn">加载更多（已显示 ${state.items.length} / ${state.total} 条）</button>`;
    } else if (state.total > 0) {
      moreEl.innerHTML = `<div class="zj-load-fin">已显示全部 ${state.total} 条</div>`;
    } else {
      moreEl.innerHTML = '';
    }
  };
  const load = async (reset) => {
    if (state.loading) return;
    state.loading = true;
    if (reset) state.page = 1;
    const params = { kind: state.kind, page: state.page, pageSize: LIMIT };
    if (state.q) params.q = state.q;
    if (state.kind === 'listing' && (state.archived || state.q)) params.archived = '1';
    if (reset) moreEl.innerHTML = '';
    try {
      const r = await service.zjtechTransact(params);
      const items = r.items || [];
      if (reset) { listEl.innerHTML = ''; state.items = []; }
      state.items = state.items.concat(items);
      listEl.insertAdjacentHTML('beforeend', items.map(zjCardHtml).join('') || (state.items.length ? '' : ui.emptyState('🗂', state.q ? '没有找到匹配的记录，换个关键词试试' : '暂无公开数据')));
      state.page = r.page || state.page;
      state.pages = r.pages || 1;
      state.total = r.total || 0;
      if (r.counts) counts = r.counts;
      if (r.totals) totals = r.totals;
      if (r.active) active = r.active;
      if (atEl && r.capturedAt) atEl.textContent = ui.fmtDate(r.capturedAt, true);
      updateTabCounts();
      renderChips();
      renderMore();
    } catch (err) {
      listEl.insertAdjacentHTML('beforeend', `<div class="zj-load-err">加载失败：${ui.esc(err.message || '网络错误')}<button class="btn btn-sm" type="button" id="zjtech-retry" style="margin-left:8px">重试</button></div>`);
    } finally {
      state.loading = false;
    }
  };

  tabsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-zjk]');
    if (!b || b.dataset.zjk === state.kind) return;
    state.kind = b.dataset.zjk;
    state.archived = 0;
    state.q = '';
    if (qEl) qEl.value = '';
    tabsEl.querySelectorAll('[data-zjk]').forEach((x) => x.classList.toggle('active', x === b));
    if (chipsEl) chipsEl.innerHTML = '';
    load(true);
  });
  chipsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-zja]');
    if (!b) return;
    state.archived = Number(b.dataset.zja);
    state.q = '';
    if (qEl) qEl.value = '';
    load(true);
  });
  moreEl.addEventListener('click', (e) => {
    if (e.target.closest('#zjtech-more-btn')) { state.page++; load(false); }
    if (e.target.closest('#zjtech-retry')) load(true);
  });
  listEl.addEventListener('click', (e) => {
    const c = e.target.closest('[data-zjid]');
    if (!c) return;
    const it = state.items.find((x) => x.id === c.dataset.zjid);
    if (it) openZjDetail(it);
  });
  const doSearch = () => {
    state.q = (qEl.value || '').trim();
    state.archived = state.q ? 1 : 0;
    load(true);
  };
  box.querySelector('#zjtech-search')?.addEventListener('click', doSearch);
  qEl?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSearch(); } });
  load(true);
}

export async function renderList(ctx, params) {
  const category = params.category || 'project';
  const query = {
    category,
    industry: params.industry || '',
    city: params.city || '',
    type: params.type || '',
    q: params.q || '',
    sort: params.sort || 'latest',
    followedBy: params.followedBy || '',
    tradeMode: params.tradeMode || '',
    /*
     * 含已过期：信息默认 30 天到期自动下架，
     * 用户回来搜自己以前发过的项目（比如「中铝」）会一条都搜不到，以为数据丢了。
     * 打开这个开关就能看到过期项，卡片上有「已过期」角标。
     */
    includeExpired: params.includeExpired || '',
    page: 1,
    pageSize: 20,
  };

  const res = await service.listings(query);
  const name = categoryName(category);
  /*
   * 电商是聚合分类，taxonomy 里没有它，
   * 所以类型 chip 单独给一份（跨项目/贸易两个分类）。
   */
  const types = category === 'ecommerce'
    ? [
        { id: 'transfer', name: '出售转让' },
        { id: 'supply', name: '供应' },
        { id: 'acquisition', name: '收购' },
      ]
    : (ctx.state.taxonomy?.categories || []).find((c) => c.id === category)?.types || [];

  const build = (extra = {}) => {
    const q = { ...query, ...extra };
    const parts = Object.entries(q)
      .filter(([k, v]) => v && !['page', 'pageSize'].includes(k) && !(k === 'sort' && v === 'latest') && !(k === 'category'))
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
    return `#/list/${category}${parts.length ? `?${parts.join('&')}` : ''}`;
  };

  /*
   * 政府招商分类顶部挂一条专题入口。
   * 列表页解决「有哪些招商信息」，专题页解决「这个园区怎么样、怎么对接」，
   * 想深入了解园区的人不用再去翻公众号。
   */
  const investBanner =
    category === 'invest'
      ? `<a class="ls-banner" href="#/lishui">
          <span class="ls-banner-ico">🏭</span>
          <span class="ls-banner-body">
            <b>丽水经济技术开发区 · 招商专题</b>
            <span>半导体 · 健康医药 · 成套装备 · 新材料 ｜ 全国招募招商大使 100 人</span>
          </span>
          <span class="ls-banner-go">进入 ›</span>
        </a>`
      : '';

  /*
   * 科技成果转化 —— 交易大厅（2026-12-28 新增）
   *   需求方 / 成果方在这里直接挂牌与撮合：按「转让 / 许可 / 作价入股 / 合作开发」四条主线看全分类，
   *   每个入口都带一条既有筛选的链接，不另起一套数据。
   */
  const techHall =
    category === 'tech'
      ? `<div class="tech-hall" id="tech-hall">
          <div class="tech-hall-head">
            <div class="tech-hall-title">🏛 科技成果转化 · 交易大厅</div>
            <div class="tech-hall-sub">高校院所成果、企业技术需求、专利转让许可在这里直接挂牌交易</div>
          </div>
          <div class="tech-hall-tabs">
            <a class="tech-hall-tab ${!query.type && !query.q ? 'active' : ''}" href="${build({ type: '', q: '' })}"><b>全部挂牌</b><span>${res.total || 0} 条</span></a>
            <a class="tech-hall-tab ${query.type === 'patent-transfer' || query.type === 'patent-license' || query.type === 'software-copyright' ? 'active' : ''}" href="${build({ type: 'patent-transfer' })}"><b>知识产权交易</b><span>专利转让 / 许可 / 软著</span></a>
            <a class="tech-hall-tab ${query.type === 'tech-transfer' || query.type === 'tech-equity' ? 'active' : ''}" href="${build({ type: 'tech-transfer' })}"><b>技术 / 股权交易</b><span>技术转让 · 作价入股</span></a>
            <a class="tech-hall-tab ${query.type === 'joint-development' || query.type === 'industry-academia' ? 'active' : ''}" href="${build({ type: 'joint-development' })}"><b>合作开发</b><span>联合开发 · 产学研共建</span></a>
            <a class="tech-hall-tab ${query.type === 'achievement-publish' || query.type === 'tech-demand' || query.type === 'pilot-testing' ? 'active' : ''}" href="${build({ type: 'achievement-publish' })}"><b>成果 / 需求挂牌</b><span>发成果 · 提技术需求 · 中试</span></a>
          </div>
          <div class="tech-hall-actions">
            <a class="tech-hall-btn primary" href="#/publish?category=tech&type=achievement-publish">＋ 我要发布成果</a>
            <a class="tech-hall-btn" href="#/publish?category=tech&type=tech-demand">＋ 发布技术需求</a>
            <a class="tech-hall-btn" href="#/publish?category=tech&type=patent-transfer">＋ 挂牌专利转让</a>
            <a class="tech-hall-btn" href="#/publish?category=tech&type=tech-equity">＋ 技术作价入股</a>
          </div>
          <div class="tech-hall-tips">
            <span>💡 交易流程：挂牌发布 → AI 匹配对口方 → 在线留言/对接 → 线下尽调签约 → 平台备案</span>
          </div>
        </div>
        <div class="rp-banner" id="rp-banner">
          <div class="rp-banner-main">
            <div class="rp-banner-badge">🤖 机器人专利转让专区</div>
            <div class="rp-banner-t">500 项机器人发明专利 · 全部已下证</div>
            <div class="rp-banner-d">工业机械手 · 服务机器人 · 医疗康养 · 清洁 / 停车 / 巡检 / 特种机器人 —— 支持单项转让，可在线咨询意向</div>
            <div class="rp-banner-tags"><span>发明专利</span><span>已下证</span><span>特价 5 项</span><span>支持单项转让</span></div>
          </div>
          <a class="rp-banner-go" href="#/robot-patents">查看全部 500 项 ›</a>
        </div>
        <div class="zjtech" id="zjtech">
          <div class="zjtech-head">
            <div class="zjtech-title">🏛 浙江网上技术市场 · 交易大厅</div>
            <div class="zjtech-sub">同步自 <a href="https://51jishu.org.cn/transact" target="_blank" rel="noopener">51jishu.org.cn/transact</a> · 公开挂牌 / 竞价拍卖 / 成果 / 需求（抓取于 <span id="zjtech-at">…</span>）</div>
          </div>
          <div class="zjtech-tabs" id="zjtech-tabs">
            <button class="zjtech-tab active" data-zjk="listing" type="button">挂牌交易 <i>…</i></button>
            <button class="zjtech-tab" data-zjk="auction" type="button">竞价拍卖 <i>…</i></button>
            <button class="zjtech-tab" data-zjk="achievement" type="button">成果大厅 <i>…</i></button>
            <button class="zjtech-tab" data-zjk="demand" type="button">需求大厅 <i>…</i></button>
          </div>
          <div class="zjtech-bar">
            <input class="input zjtech-q" id="zjtech-q" placeholder="搜索标题 / 单位 / 项目编号 / 编号" />
            <button class="btn btn-sm btn-primary" id="zjtech-search" type="button">搜索</button>
          </div>
          <div class="zjtech-chips" id="zjtech-chips"></div>
          <div class="zjtech-list" id="zjtech-list"><div class="zjtech-loading">正在加载浙江网上技术市场数据…</div></div>
          <div class="zjtech-more" id="zjtech-more"></div>
          <div class="zjtech-foot">📌 数据为浙江网上技术市场公开信息快照，详情与报名以原站为准 · <a href="https://51jishu.org.cn/transact" target="_blank" rel="noopener">前往原站 ↗</a></div>
        </div>`
      : '';

  const html = `<div class="page">
    ${investBanner}
    ${techHall}
    <div class="row between mb12">
      <h2 style="font-size:19px">${categoryIcon(category)} ${ui.esc(name)}信息</h2>
      <div class="row gap8" style="align-items:center">
        <span class="tiny dim">共 ${res.total} 条</span>
        <a class="btn btn-sm btn-primary" href="#/publish?category=${category}">＋ 发布${ui.esc(name)}</a>
        ${isLoggedIn() ? '<button class="btn btn-sm" id="pick-toggle" type="button">☑ 转发</button>' : ''}
      </div>
    </div>

    ${category === 'bidding'
      ? `<div class="bid-tabs mb8">
          <a class="bid-tab ${!query.type && !query.followedBy ? 'active' : ''}" href="${build({ type: '', followedBy: '' })}">全部</a>
          ${isLoggedIn() ? `<a class="bid-tab ${query.followedBy ? 'active' : ''}" href="${build({ followedBy: query.followedBy ? '' : ctx.state.user?.id || 'me' })}">⭐ 我关注的</a>` : ''}
          ${types.map((t) => `<a class="bid-tab ${query.type === t.id ? 'active' : ''}" href="${build({ type: query.type === t.id ? '' : t.id })}">${ui.esc(t.name)}</a>`).join('')}
        </div>`
      : `<div class="chips scroll mb8">
          <a class="chip ${!query.industry && !query.city && !query.type && !query.followedBy ? 'active' : ''}" href="${build({ industry: '', city: '', type: '', followedBy: '' })}">全部</a>
          ${isLoggedIn() ? `<a class="chip ${query.followedBy ? 'active' : ''}" href="${build({ followedBy: query.followedBy ? '' : ctx.state.user?.id || 'me' })}">⭐ 我关注的</a>` : ''}
          ${types.slice(0, 20).map((t) => `<a class="chip ${query.type === t.id ? 'active' : ''}" href="${build({ type: query.type === t.id ? '' : t.id })}">${ui.esc(t.name)}</a>`).join('')}
          <a class="chip ${query.includeExpired ? 'active' : ''}" href="${build({ includeExpired: query.includeExpired ? '' : '1' })}">含已过期</a>
        </div>`}

    ${(res.facets?.industries || []).length ? `<div class="chips scroll mb8">
      ${res.facets.industries.slice(0, 14).map((i) => `<a class="chip soft ${query.industry === i.id ? 'active' : ''}" href="${build({ industry: query.industry === i.id ? '' : i.id })}">${ui.esc(i.name)} ${i.count}</a>`).join('')}
    </div>` : ''}

    ${(res.facets?.cities || []).length ? `<div class="chips scroll mb8">
      ${res.facets.cities.slice(0, 14).map((c) => `<a class="chip ${query.city === c.id ? 'active' : ''}" href="${build({ city: query.city === c.id ? '' : c.id })}">📍${ui.esc(c.name)} ${c.count}</a>`).join('')}
    </div>` : ''}

    ${category === 'trade' ? `<div class="chips scroll mb8">
      <a class="chip ${!query.tradeMode ? 'active' : ''}" href="${build({ tradeMode: '' })}">全部</a>
      <a class="chip ${query.tradeMode === 'spot' ? 'active' : ''}" href="${build({ tradeMode: query.tradeMode === 'spot' ? '' : 'spot' })}">现货</a>
      <a class="chip ${query.tradeMode === 'futures' ? 'active' : ''}" href="${build({ tradeMode: query.tradeMode === 'futures' ? '' : 'futures' })}">期货</a>
    </div>` : ''}

    ${sortBarHtml(query).replace(/data-sort="([^"]+)"/g, (m, s) => `href="${build({ sort: s })}" data-sort="${s}"`)}

    <div class="card card-pad mb12">
      <div class="row between mb6">
        <div class="strong" style="font-size:13px">🤖 AI 查一下</div>
        <span class="tiny dim">说一句话，从全分类里找</span>
      </div>
      <div class="row gap8">
        <input class="input grow" id="list-ai-q" maxlength="60" placeholder="如：余杭 光伏 EPC / 预算 1000 万以上 / 浙江 储能">
        <button class="btn btn-sm btn-primary" id="list-ai-go" type="button" style="flex:none">AI 搜索</button>
      </div>
      <div class="tiny dim mt6" id="list-ai-tip"></div>
    </div>

    <div class="card list-grid" id="list-box" style="overflow:hidden">
      ${(res.items || []).length ? res.items.map(itemHtml).join('') : ui.emptyState('🔍', '没有符合条件的信息，换个筛选试试')}
    </div>

    ${res.pages > 1 ? `<div class="load-more" id="load-more" data-page="${res.page}" data-pages="${res.pages}">加载更多</div>` : ''}
  </div>`;

  return {
    title: `${name}信息`,
    content: html,
    activeTab: category,
    showBack: false,
    async mount(root) {
      /* ---------------- AI 搜索 ---------------- */
      const aiQ = root.querySelector('#list-ai-q');
      const aiGo = root.querySelector('#list-ai-go');
      const aiTip = root.querySelector('#list-ai-tip');
      const aiBox = root.querySelector('#list-box');

      aiGo?.addEventListener('click', async () => {
        const kw = String(aiQ?.value || '').trim();
        if (!kw) {
          ui.toast('说说想找什么，比如「余杭 光伏 EPC」', 'err');
          aiQ?.focus();
          return;
        }
        const old = aiGo.textContent;
        aiGo.disabled = true;
        aiGo.textContent = '搜索中…';
        try {
          const r = await service.listingsAiSearch({ query: kw, category });
          const items = (r && r.items) || [];
          if (!items.length) {
            if (aiTip) aiTip.textContent = (r && r.note) || '没找到相关的，换个说法试试';
            ui.toast('没找到相关的信息', 'err');
            return;
          }
          // 结果里带 trade/project 等快照，itemHtml 需要 brief 结构，这里直接复用
          aiBox.innerHTML = items.map(itemHtml).join('');
          if (aiTip) {
            aiTip.innerHTML = `<span>${r.mode === 'ai' ? 'AI' : '关键词'}在全部板块 ${r.scanned || 0} 条里找到 ${items.length} 条</span>
              <a href="javascript:;" id="list-ai-clear" style="margin-left:8px;color:#0b74ff">恢复列表</a>`;
          }
          root.querySelector('#list-ai-clear')?.addEventListener('click', () => {
            aiBox.innerHTML = (res.items || []).map(itemHtml).join('');
            if (aiTip) aiTip.textContent = '';
          });
          ui.toast(`找到 ${items.length} 条`, 'ok');
        } catch (err) {
          ui.toast(err.message || 'AI 搜索失败', 'err');
        } finally {
          aiGo.disabled = false;
          aiGo.textContent = old;
        }
      });

      /* 多选群发：勾几条 → 生成文案 → 复制到微信 */
      const pickBtn = root.querySelector('#pick-toggle');
      const listBox = root.querySelector('#list-box');
      if (pickBtn && listBox) {
        const { bindPicking } = await import('./broadcast.js');
        bindPicking(root, listBox, pickBtn);
      }

      /* 浙江网上技术市场 · 交易大厅（分类 tech 才渲染了区块） */
      if (root.querySelector('#zjtech')) initZjtech(root);

      const more = root.querySelector('#load-more');
      if (!more) return;
      let page = 1;
      more.addEventListener('click', async () => {
        page++;
        more.textContent = '加载中…';
        try {
          const next = await service.listings({ ...query, page });
          const box = root.querySelector('#list-box');
          box.insertAdjacentHTML('beforeend', (next.items || []).map(itemHtml).join(''));
          if (page >= next.pages) more.remove();
          else more.textContent = '加载更多';
        } catch (err) {
          more.textContent = '加载失败，点击重试';
          ui.toast(err.message, 'err');
        }
      });
    },
  };
}

/**
 * 这些格式可以在平台内翻页预览（服务端转成图片）。
 * 其他类型（压缩包、CAD 等）只能下载。
 */
function isDocPreviewable(f) {
  if (!f) return false;
  const name = String(f.name || '').toLowerCase();
  const ext = (name.split('.').pop() || '').toLowerCase();
  const mime = String(f.mime || '').toLowerCase();
  if (ext === 'pdf' || mime === 'application/pdf') return true;
  return ['ppt', 'pptx', 'pps', 'ppsx', 'doc', 'docx', 'xls', 'xlsx', 'odp', 'odt', 'ods'].includes(ext);
}

/**
 * 文档预览器：全屏铺开，左右翻页。
 *
 * 服务端把 PDF / PPT 转成每页一张图，前端只负责翻 —— 
 * 这样手机和电脑表现一致，不会出现「点了变成下载」。
 */
export async function openDocPreview(file) {
  if (!file || !file.id) return;
  try {
    ui.showLoading('正在准备预览…');
  } catch {
    /* 没有 loading 组件也不影响 */
  }

  let info = null;
  try {
    info = await service.docPreview(file.id);
  } catch (err) {
    try { ui.hideLoading(); } catch { /* ignore */ }
    ui.toast(err.message || '预览失败', 'err');
    return;
  }
  try { ui.hideLoading(); } catch { /* ignore */ }

  if (!info || !info.ok) {
    ui.toast((info && info.note) || '该文件暂时无法预览，可先下载查看', 'err');
    return;
  }

  const total = info.pages;
  let cur = 1;
  const wrap = document.createElement('div');
  wrap.className = 'docv-mask';
  wrap.innerHTML = `<div class="docv">
    <div class="docv-head">
      <div class="docv-title">${ui.esc(String(file.name || '文档').slice(0, 28))}</div>
      <button class="docv-x" type="button" aria-label="关闭">✕</button>
    </div>
    <div class="docv-body" id="docv-body">
      <img id="docv-img" alt="第 1 页">
    </div>
    <div class="docv-foot">
      <button class="docv-nav" id="docv-prev" type="button">‹ 上一页</button>
      <span class="docv-page" id="docv-page">1 / ${total}</span>
      <button class="docv-nav" id="docv-next" type="button">下一页 ›</button>
    </div>
  </div>`;
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));

  const img = wrap.querySelector('#docv-img');
  const pageEl = wrap.querySelector('#docv-page');
  const body = wrap.querySelector('#docv-body');

  const render = () => {
    img.src = service.previewPageUrl(file.id, cur);
    pageEl.textContent = `${cur} / ${total}`;
  };
  render();

  const close = () => {
    wrap.classList.remove('show');
    setTimeout(() => wrap.remove(), 200);
  };
  const go = (n) => {
    const next = Math.min(total, Math.max(1, n));
    if (next === cur) return;
    cur = next;
    render();
  };

  wrap.querySelector('.docv-x').addEventListener('click', close);
  wrap.addEventListener('click', (ev) => {
    if (ev.target === wrap) close();
  });
  wrap.querySelector('#docv-prev').addEventListener('click', () => go(cur - 1));
  wrap.querySelector('#docv-next').addEventListener('click', () => go(cur + 1));

  // 手机上左右滑
  let sx = 0;
  let sy = 0;
  body.addEventListener('touchstart', (e) => {
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
  }, { passive: true });
  body.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) go(cur + (dx < 0 ? 1 : -1));
  }, { passive: true });

  // 键盘翻页
  const onKey = (e) => {
    if (e.key === 'ArrowLeft') go(cur - 1);
    else if (e.key === 'ArrowRight') go(cur + 1);
    else if (e.key === 'Escape') {
      close();
      document.removeEventListener('keydown', onKey);
    }
  };
  document.addEventListener('keydown', onKey);
}

/* ================================================================== */
/* 搜索                                                                */
/* ================================================================== */
export async function renderSearch(ctx, query) {
  const q = query.q || '';

  /*
   * 走 AI 搜索接口：后端把一句话解析成「城市 / 行业 / 类别 / 关键词」，
   * 再按条件检索，条件搜不到会自动放宽。比纯关键词匹配准得多。
   * 接口挂了就退回普通关键词搜索。
   */
  let res = { items: [], total: 0, parsed: null, news: [], boards: [], newsCount: 0, scanned: 0 };
  if (q) {
    res = await service.aiSearch(q).catch(async () => {
      const fallback = await service
        .listings({ status: 'published', q, pageSize: 30 })
        .catch(() => ({ items: [], total: 0 }));
      return { items: fallback.items || [], total: fallback.total || 0, parsed: null };
    });
  }
  const parsed = res.parsed || null;

  // 把解析结果拼成「AI 理解为：项目 · 呼和浩特市 · 风电」这样一行
  const parsedBits = [];
  if (parsed) {
    const catName = { project: '项目', event: '活动', trade: '贸易', bounty: '悬赏', tech: '成果转化' }[parsed.category];
    if (catName) parsedBits.push(catName);
    if (parsed.city) parsedBits.push(parsed.city);
    if (parsed.industry) parsedBits.push(parsed.industry);
    if (parsed.typeName) parsedBits.push(parsed.typeName);
    if (parsed.amountMin) parsedBits.push(`${parsed.amountMin} 万元以上`);
    if (parsed.amountMax) parsedBits.push(`${parsed.amountMax} 万元以下`);
    if (!parsedBits.length && (parsed.keywords || []).length) parsedBits.push(...parsed.keywords);
  }

  /*
   * 搜索范围提示：明确告诉用户「这个搜索结果覆盖了哪些板块、各有多少条」。
   * 不写清楚的话，用户搜不到某个板块的内容时会以为平台根本没有那个板块。
   */
  const boards = res.boards || [];
  const scopeHtml =
    q && boards.length
      ? `<div class="search-scope">
          <div class="ss-line">
            <span class="ss-ico">🔍</span>
            <span class="ss-title">已搜索全部板块</span>
            <span class="ss-total">共比对 ${res.scanned || 0} 条内容</span>
          </div>
          <div class="ss-chips">
            ${boards
              .map(
                (b) => `<span class="ss-chip ${b.count ? 'has' : ''}">${ui.esc(b.name)}${
                  b.count ? `<b>${b.count}</b>` : ''
                }</span>`,
              )
              .join('')}
            <span class="ss-chip ss-news ${res.newsCount ? 'has' : ''}">资讯${
              res.newsCount ? `<b>${res.newsCount}</b>` : ''
            }</span>
          </div>
          <div class="ss-note">搜不到的内容不在上面这些板块里；私信、居间信息、隐藏联系方式不参与搜索。</div>
        </div>`
      : '';

  /* 关键词没命中、退化成「按分类/最新」时，明确告诉用户 */
  const fallbackHtml =
    q && res.expiredFallback && (res.items || []).length
      ? `<div class="ai-fallback">「${ui.esc(q)}」在售信息里没有匹配，下面是已过期的历史信息 —— 卡片带「已过期」角标，如仍有效可由发布方重新发布</div>`
      : q && res.fellBack && (res.items || []).length
        ? `<div class="ai-fallback">没找到完全匹配「${ui.esc(q)}」的信息，下面是最近发布的相关内容</div>`
        : q && !(res.items || []).length
          ? `<div class="ai-fallback">没找到「${ui.esc(q)}」相关的信息，换个说法试试，或看看下面的热门词</div>`
          : '';

  const parsedHtml =
    q && parsed
      ? `<div class="ai-parsed">
          <span class="ai-parsed-ico">🤖</span>
          <span class="ai-parsed-t">${
            parsed.intent ? ui.esc(parsed.intent) : 'AI 理解为'
          }</span>
          ${parsedBits.length ? `<span class="ai-parsed-bits">${parsedBits.map((b) => `<span class="ai-bit">${ui.esc(b)}</span>`).join('')}</span>` : ''}
          <span class="tiny dim ai-parsed-src">${parsed.source === 'ai' ? 'AI 解析' : '规则解析'}</span>
        </div>`
      : '';

  const taxonomy = ctx.state.taxonomy || {};
  const hot = ['光伏', '储能', 'EPC', '融资租赁', '算力', '机器人', '无人机', '招投标'];

  const html = `<div class="page">
    <form class="ai-search-bar inside" id="search-form">
      <span class="ai-search-ico">🤖</span>
      <input class="ai-search-input" id="search-input" maxlength="60"
        placeholder="用一句话找信息，如：呼和浩特有哪些风电项目在转让" value="${ui.esc(q)}">
      <button class="ai-search-btn" type="submit" id="search-btn">AI 搜索</button>
    </form>

    ${parsedHtml}
    ${scopeHtml}
    ${fallbackHtml}
    ${q && (res.news || []).length ? `
      <div class="section-head mt16"><h2>📰 相关资讯 <span class="tiny dim">${res.news.length} 条</span></h2></div>
      <div class="news-mini-list">
        ${res.news.map((x) => `<a class="news-mini" href="#/news/${ui.esc(x.id)}">
          <span class="nm-t">${ui.esc(x.title)}</span>
          <span class="nm-d">${ui.esc((x.summary || '').slice(0, 50))}</span>
        </a>`).join('')}
      </div>` : ''}

    ${!q ? `
      <div class="section-head mt16"><h2>热门搜索</h2></div>
      <div class="chips">${hot.map((h) => `<a class="chip" href="#/search?q=${encodeURIComponent(h)}">${ui.esc(h)}</a>`).join('')}</div>
      <div class="section-head mt24"><h2>按行业浏览</h2></div>
      <div class="chips">
        ${(taxonomy.industries || []).map((i) => `<a class="chip" href="#/list/project?industry=${encodeURIComponent(i.id)}">${i.icon || ''} ${ui.esc(i.name)}</a>`).join('')}
      </div>
    ` : `
      <div class="row between mb12 mt12"><span class="small muted">找到 ${res.total} 条结果</span></div>
      <div class="card list-grid" style="overflow:hidden">
        ${(res.items || []).length ? res.items.map(itemHtml).join('') : ui.emptyState('🤷', `没有找到与"${q}"相关的内容`)}
      </div>
    `}
  </div>`;

  return {
    title: '搜索',
    content: html,
    showBack: true,
    noTab: false,
    mount(root) {
      const input = root.querySelector('#search-input');
      const go = () => {
        const v = (input?.value || '').trim();
        if (v) ctx.nav(`#/search?q=${encodeURIComponent(v)}`);
      };
      root.querySelector('#search-form')?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        go();
      });
      root.querySelector('#search-btn')?.addEventListener('click', (ev) => {
        ev.preventDefault();
        go();
      });
    },
  };
}

/* ================================================================== */
/* 详情页                                                              */
/* ================================================================== */
/* 内容更新里的附件：优先用后端解析好的 fileList，兼容只有 id 的旧数据 */
function fuFilesOf(fu) {
  if (Array.isArray(fu.fileList) && fu.fileList.length) return fu.fileList;
  return [];
}

export async function renderDetail(ctx, params) {
  const id = params.id;
  if (!id) return { title: '信息不存在', content: ui.emptyState('🧭', '信息不存在'), showBack: true };

  const [{ listing, pipeline, isOwner }, comments, qualRes, casesRes] = await Promise.all([
    service.listing(id),
    service.comments(id).catch(() => ({ tree: [] })),
    service.listingQualification(id).catch(() => null),
    // 案例参考：未登录访客不请求，省一次检索
    service.listingCases(id).catch(() => null),
  ]);

  const cases = casesRes?.cases || null;

  // 权限判断：isOwner 来自接口返回，isAdmin 从当前登录用户取
  const isAdmin = Boolean(ctx.state.user?.isAdmin);


  // 本地已有解锁令牌时先验证一次，避免每次刷新都重输密码。
  // 令牌过期或无效就清掉，让用户重新输入。
  if (listing.fileSecret?.enabled && !listing.fileSecret.unlocked) {
    const saved = ListingFileTokens.get(id);
    if (saved) {
      try {
        const acc = await api.get(`/api/listings/${id}/files/access?t=${encodeURIComponent(saved)}`);
        if (acc?.unlocked) listing.fileSecret.unlocked = true;
        else ListingFileTokens.clear(id);
      } catch {
        ListingFileTokens.clear(id);
      }
    }
  }

  const qual = qualRes?.qualification || null;
  const proj = listing.project || {};
  const terms = proj.businessTerms || {};
  const termDefs = ctx.state.taxonomy?.businessTermFields || [];
  const termRows = termDefs
    .map((f) => ({ label: f.label, value: terms[f.key] }))
    .filter((r) => r.value);
  const currentStage = (pipeline || []).find((s) => s.current) || (pipeline || [])[0] || null;

  /* ---------------- 商务条件卡片 ---------------- */
  /* AI 自动补充的信息要素 */
  const autoInfoCard = (ai) => {
    if (!ai) return '';
    const hl = Array.isArray(ai.highlights) ? ai.highlights : [];
    const facts = Array.isArray(ai.keyFacts) ? ai.keyFacts : [];
    const tags = Array.isArray(ai.tags) ? ai.tags : [];
    if (!hl.length && !facts.length) return '';
    return `<div class="card card-pad mb12" id="auto-info">
      <div class="row between mb8">
        <div class="strong">🧩 补充信息要素</div>
        <span class="tiny dim">${ai.source === 'ai' ? 'AI 自动提炼' : '自动提取'}</span>
      </div>
      ${hl.length ? `<div class="auto-hl">${hl.map((h) => `<div class="auto-hl-item"><i>·</i>${ui.esc(h)}</div>`).join('')}</div>` : ''}
      ${facts.length ? `<div class="auto-facts">${facts.map((f) => `<div class="auto-fact"><span>${ui.esc(f.label)}</span><b>${ui.esc(f.value)}</b></div>`).join('')}</div>` : ''}
      ${tags.length ? `<div class="chips mt10">${tags.map((t) => `<span class="chip soft">${ui.esc(t)}</span>`).join('')}</div>` : ''}
    </div>`;
  };

  const termsCard = termRows.length ? `<div class="card card-pad mb12">
    <div class="strong mb8">💰 商务条件</div>
    <div class="kv-table">
      ${termRows.map((r) => `<div class="kv"><span class="k">${ui.esc(r.label)}</span><span class="v">${ui.esc(r.value)}</span></div>`).join('')}
    </div>
  </div>` : '';

  /* ---------------- 案例参考 ---------------- */
  const caseItemHtml = (c) => {
    if (c.kind === 'benchmark') {
      return `<div class="case-item">
        <div class="row between mb4">
          <span class="case-title">${ui.esc(c.title)}</span>
          <span class="badge gray">行业基准</span>
        </div>
        ${c.cost ? `<div class="kv"><span class="k">造价参考</span><span class="v">${ui.esc(c.cost)}</span></div>` : ''}
        ${c.period ? `<div class="kv"><span class="k">工期参考</span><span class="v">${ui.esc(c.period)}</span></div>` : ''}
        ${c.yieldNote ? `<div class="kv"><span class="k">收益参考</span><span class="v">${ui.esc(c.yieldNote)}</span></div>` : ''}
        ${(c.keyPoints || []).length ? `<div class="tiny dim mt6">关注要点：${c.keyPoints.map(ui.esc).join('；')}</div>` : ''}
      </div>`;
    }
    const facts = [c.location, c.scale, c.amount, c.period].filter(Boolean).map(ui.esc);
    return `<div class="case-item">
      <div class="row between mb4">
        <span class="case-title">${ui.esc(c.title)}</span>
        ${c.url ? `<a class="tiny" href="${ui.esc(ui.safeUrl(c.url))}" target="_blank" rel="noopener">来源 ›</a>` : ''}
      </div>
      ${facts.length ? `<div class="kv"><span class="k">项目信息</span><span class="v">${facts.join(' · ')}</span></div>` : ''}
      ${c.parties ? `<div class="kv"><span class="k">参与方</span><span class="v">${ui.esc(c.parties)}</span></div>` : ''}
      ${c.note ? `<div class="tiny dim mt4">${ui.esc(c.note)}</div>` : ''}
    </div>`;
  };

  const casesCard = cases && (cases.items || []).length ? `<div class="card card-pad mb12">
    <div class="row between mb8">
      <div class="strong">📚 同类案例参考（${cases.items.length}）</div>
      <span class="badge ${cases.source === 'web' ? 'ok' : 'gray'}">${ui.esc(cases.sourceName)}</span>
    </div>
    <div class="tiny dim mb12">${ui.esc(cases.note)}${cases.query ? `<br>检索词：${ui.esc(cases.query)}` : ''}${cases.at ? `<br>更新于 ${ui.esc(ui.fmtDate(cases.at, true))}` : ''}</div>
    ${(cases.items || []).map(caseItemHtml).join('')}
    <div class="row gap8 mt8" style="flex-wrap:wrap">
      ${isOwner ? '<button class="btn btn-sm btn-outline" id="btn-refresh-cases">🔄 重新检索</button>' : ''}
      ${isOwner ? '<button class="btn btn-sm" id="btn-gen-cover">🎨 生成项目配图</button>' : ''}
    </div>
  </div>` : '';

  /* ---------------- 资质要求卡片 ---------------- */
  const reqQuals = proj.qualifications || [];
  const qualCard = (proj.needQualification || reqQuals.length) ? `<div class="card card-pad mb12">
    <div class="row between mb8">
      <div class="strong">📑 需要的资质</div>
      ${qual ? `<span class="badge ${qual.approvedCount ? 'ok' : 'warn'}">${qual.approvedCount ? `已通过 ${qual.approvedCount} 家` : '待提交'}</span>` : ''}
    </div>
    ${reqQuals.length ? `<div class="qual-list">${reqQuals.map((q) => `<div class="qual-item">
      <div class="row between">
        <span class="qual-item-name">${ui.esc(q.name)}</span>
        <span class="row gap8">
          ${q.level && q.level !== '不要求' ? `<span class="badge gray">${ui.esc(q.level)}</span>` : ''}
          ${q.required ? '<span class="badge danger">必需</span>' : '<span class="badge gray">加分</span>'}
        </span>
      </div>
      ${q.note ? `<div class="tiny dim mt4">${ui.esc(q.note)}</div>` : ''}
    </div>`).join('')}</div>` : '<div class="small muted">未列明具体资质，以双方确认为准。</div>'}
  </div>` : '';

  /* ---------------- 当前环节操作面板 ---------------- */
  const stageStatusBadge = (s) => {
    if (s === 'approved') return '<span class="badge ok">已通过</span>';
    if (s === 'rejected') return '<span class="badge danger">已驳回</span>';
    return '<span class="badge warn">待确认</span>';
  };

  const stagePanel = (() => {
    if (!currentStage || listing.category !== 'project') return '';
    const sid = currentStage.id;
    const total = (pipeline || []).length;
    const docBtns = `<div class="row gap8" style="flex-wrap:wrap">
      <button class="btn btn-sm btn-primary" id="btn-doc-invitation">✉️ 邀请函</button>
      <button class="btn btn-sm" id="btn-doc-brokerage">🤝 居间协议</button>
      <button class="btn btn-sm" id="btn-doc-contract">📜 合同要点</button>
    </div>`;
    let body = '';

    if (sid === 'publish') {
      body = `<div class="small muted">项目已发布，等待意向方查看并提交资质。你也可以主动邀请对方。</div>
        <div class="row gap8 mt12">
          <button class="btn btn-sm" id="btn-stage-share">🔗 分享项目</button>
        </div>`;
    } else if (sid === 'qualification-review') {
      const mine = qual?.mine;
      const subs = qual?.submissions || [];
      body = `
        ${mine ? `<div class="stage-note">
          <div class="row between">
            <span class="small">我的资质提交</span>${stageStatusBadge(mine.status)}
          </div>
          <div class="tiny dim mt4">共 ${mine.itemCount} 项 · AI 初审 ${mine.score} 分${mine.pass ? ' · 无缺项' : ' · 有缺项'}</div>
          ${(mine.missing || []).length ? `<div class="tiny mt4" style="color:var(--danger)">缺少：${mine.missing.map(ui.esc).join('、')}</div>` : ''}
          ${mine.decisionNote ? `<div class="tiny dim mt4">发布方意见：${ui.esc(mine.decisionNote)}</div>` : ''}
        </div>` : ''}
        ${isOwner && subs.length ? `<div class="mt8">${subs.map((s) => `<div class="stage-note">
          <div class="row between"><span class="small">${ui.esc(s.userName)}${s.company ? ` · ${ui.esc(s.company)}` : ''}</span>${stageStatusBadge(s.status)}</div>
          <div class="tiny dim mt4">共 ${s.itemCount} 项 · AI 初审 ${s.score} 分${s.pass ? ' · 无缺项' : ' · 有缺项'}</div>
          ${(s.missing || []).length ? `<div class="tiny mt4" style="color:var(--danger)">缺少：${s.missing.map(ui.esc).join('、')}</div>` : ''}
          ${s.status === 'pending' ? `<div class="row gap8 mt8">
            <button class="btn btn-sm btn-primary" data-qual-approve="${ui.esc(s.userId)}">确认通过</button>
            <button class="btn btn-sm" data-qual-reject="${ui.esc(s.userId)}" style="color:var(--danger)">驳回</button>
          </div>` : ''}
          ${s.decisionNote ? `<div class="tiny dim mt4">意见：${ui.esc(s.decisionNote)}</div>` : ''}
        </div>`).join('')}</div>` : ''}
        ${!isOwner && !subs.length ? '<div class="small muted">还没有人提交资质。如果你有意向，可以直接上传。</div>' : ''}
        ${qual?.canSubmit ? `<button class="btn btn-primary btn-block mt12" id="btn-qual-submit">${mine ? '重新提交资质' : '📤 上传企业资质'}</button>` : ''}
        ${isOwner && !subs.length ? '<div class="small muted mt8">等待意向方提交资质。</div>' : ''}`;
    } else if (sid === 'group-meeting') {
      body = `<div class="small muted">建立项目专属群聊并召开线上会议，AI 会实时记录并生成双方后续跟进。</div>
        <div class="row gap8 mt12">
          <button class="btn btn-primary" id="btn-stage-chat">💬 打开项目群聊</button>
          <button class="btn" id="btn-stage-meeting">📹 发起线上会议</button>
        </div>`;
    } else if (sid === 'invitation') {
      body = `<div class="small muted">生成正式邀请函，可打印成 PDF 或复制文案发给对方。</div>
        <div class="mt12">${docBtns}</div>`;
    } else if (sid === 'brokerage') {
      body = `<div class="small muted">签订居间协议，明确居间费比例与支付节点。协议内容会自动带入本项目已填写的商务条件。</div>
        <div class="mt12">${docBtns}</div>`;
    } else if (sid === 'offline-meeting') {
      body = `<div class="small muted">线下会面洽谈细节，上传会谈记录、现场照片或会议签到表。</div>
        <div class="row gap8 mt12">
          <button class="btn btn-sm" id="btn-stage-upload">📎 上传会谈记录</button>
        </div>`;
    } else if (sid === 'contract') {
      body = `<div class="small muted">核对合同要点、上传正式合同并支付居间费。</div>
        <div class="mt12">${docBtns}</div>
        <div class="row gap8 mt8">
          <button class="btn btn-sm" id="btn-stage-upload">📎 上传正式合同</button>
        </div>`;
    }

    const canAdvance = isOwner && currentStage.order < total;
    return `<div class="card card-pad mb12 stage-panel">
      <div class="row between mb8">
        <div class="strong">${currentStage.icon || '▶'} 当前环节：${ui.esc(currentStage.name)}</div>
        <span class="badge">第 ${currentStage.order} / ${total} 步</span>
      </div>
      <div class="small muted mb12">${ui.esc(currentStage.desc)}</div>
      ${body}
      ${canAdvance ? `<button class="btn btn-primary btn-block mt12" id="btn-stage-advance">完成本环节，进入下一步</button>` : ''}
    </div>`;
  })();

  const files = listing.fileList || [];

  /* ---------------- 文件保密 ---------------- */
  const fs2 = listing.fileSecret || {};
  const fileSecretOn = Boolean(fs2.enabled);
  const fileLocked = fileSecretOn && !fs2.unlocked;

  const tokenKey = ListingFileTokens.key(listing.id);
  const withFileToken = (url) => {
    const t = sessionStorage.getItem(tokenKey) || '';
    if (!t || !url) return url;
    return `${url}${url.includes('?') ? '&' : '?'}t=${encodeURIComponent(t)}`;
  };

  const images = files.filter((f) => f.kind === 'image');
  /*
   * 主图优先级：
   *   1. 用户在发布/编辑时点选的主图（listing.coverId 对应的那张图）
   *   2. listing.cover（后端已解析好的封面对象）
   *   3. 第一张图（老数据的兜底）
   *   4. 发布时自动生成的封面 listing.coverUrl
   * 之前只取 images[0]，导致选了三张图里的第三张做主图，详情页还是显示第一张。
   */
  const pickedCover =
    (listing.coverId && images.find((f) => f.id === listing.coverId)) ||
    (listing.cover && listing.cover.url ? listing.cover : null) ||
    null;
  const heroSrc =
    (pickedCover && pickedCover.url) ||
    (images[0] && images[0].url) ||
    listing.coverUrl ||
    '';
  const videos = files.filter((f) => f.kind === 'video');
  /* 项目关联的 AI 短视频（发布后自动生成的那条） */
  let relatedShorts = [];
  try {
    const refeed = await service.feeds({ listingId: listing.id, type: 'short', limit: 3 });
    relatedShorts = ((refeed && refeed.items) || []).filter((f) => f && f.type === 'short' && f.videoUrl);
  } catch {
    relatedShorts = [];
  }
  const others = files.filter((f) => f.kind !== 'image' && f.kind !== 'video');
  const dec = files.filter((f) => ['pdf', 'word', 'ppt', 'excel', 'cad', 'archive'].includes(f.kind));

  // 标记自己的留言
  const me = ctx.state.user?.id;
  const markMine = (list) => list.map((c) => ({ ...c, mine: c.userId === me, replies: markMine(c.replies || []) }));
  const tree = markMine(comments.tree || []);

  const statusBadge = {
    published: '<span class="badge ok">已发布</span>',
    draft: '<span class="badge warn">草稿</span>',
    expired: '<span class="badge gray">已过期</span>',
    closed: '<span class="badge gray">已下架</span>',
    pending: '<span class="badge warn">待审核</span>',
  }[listing.status] || '';

  const left = ui.daysLeft(listing.expiresAt);

  const eventBlock = listing.category === 'event' && listing.event
    ? `<div class="card card-pad">
        <div class="strong mb8">🎪 活动信息</div>
        <div class="small muted">
          ${listing.event.startAt ? `<div>⏰ 开始：${ui.esc(ui.fmtDate(listing.event.startAt, true))}</div>` : ''}
          ${listing.event.endAt ? `<div>⏱ 结束：${ui.esc(ui.fmtDate(listing.event.endAt, true))}</div>` : ''}
          ${listing.event.address ? `<div>📍 地点：${ui.esc(listing.event.address)}${listing.event.online ? '（线上）' : ''}</div>` : ''}
          ${listing.event.organizer ? `<div>🏢 主办：${ui.esc(listing.event.organizer)}</div>` : ''}
          ${listing.event.capacity ? `<div>👥 名额：${listing.event.capacity} 人（已报名 ${listing.event.registered || 0}）</div>` : ''}
          <div>💰 费用：${listing.event.needPay ? `<b style="color:var(--danger)">${listing.event.fee} 元 / 人</b>（需在线支付）` : '免费'}</div>
          ${listing.event.registerDeadline ? `<div>📅 报名截止：${ui.esc(ui.fmtDate(listing.event.registerDeadline))}</div>` : ''}
          ${listing.event.registerUrl ? `<div>🔗 报名方式：主办方自有报名系统</div>` : ''}
        </div>
        ${(() => {
          /*
           * 报名按钮的四种状态：
           *   有报名链接 → 直达主办方
           *   主办方本人 → 查看报名名单
           *   已截止/名额满 → 禁用
           *   已报名 → 显示审核状态
           */
          const ev = listing.event || {};
          if (ev.registerUrl) {
            return `<a class="btn btn-primary btn-block mt12" href="${ui.esc(ui.safeUrl(ev.registerUrl))}" target="_blank" rel="noopener noreferrer nofollow">前往报名 ›</a>
              <div class="tiny dim mt6" style="text-align:center">主办方使用自有报名系统，点按钮直达</div>`;
          }
          if (isOwner) {
            return `<button class="btn btn-block mt12" id="btn-registrations">查看报名名单</button>`;
          }
          const my = listing.myRegistration;
          if (my) {
            const map = {
              pending: {
                t: listing.event.needPay ? '⏳ 已提交，等待主办方确认' : '⏳ 已提交，等待主办方审核',
                c: 'badge gray',
                extra: '',
              },
              approved: {
                t: '✅ 报名成功',
                c: 'badge',
                extra: '已占名额，请留意活动通知',
              },
              rejected: { t: '❌ 报名未通过', c: 'badge gray', extra: my.auditNote || '' },
            };
            const st = map[my.status] || map.pending;
            return `<div class="reg-status-box">
              <span class="${st.c}">${ui.esc(st.t)}</span>
              ${st.extra ? `<div class="tiny dim mt6">${ui.esc(st.extra)}</div>` : ''}
            </div>`;
          }
          const closed = listing.eventRegisterClosed;
          if (closed === 'deadline') {
            return `<button class="btn btn-block mt12" disabled>报名已截止</button>
              <div class="tiny dim mt6" style="text-align:center">报名截止时间已过</div>`;
          }
          if (closed === 'full') {
            return `<button class="btn btn-block mt12" disabled>名额已满</button>
              <div class="tiny dim mt6" style="text-align:center">本次名额已报满，可联系主办方候补</div>`;
          }
          return `<button class="btn btn-primary btn-block mt12" id="btn-register">立即报名${ev.needPay ? ` · ${ev.fee} 元` : '（免费）'}</button>`;
        })()}
      </div>`
    : '';

  /* 物资明细：2 条以上用表格，1 条并入普通字段展示 */
  const tradeItems = (listing.trade && listing.trade.items) || [];
  const itemsTable = tradeItems.length >= 2
    ? `<div class="strong mb8 mt12">📋 物资明细（${tradeItems.length} 条）</div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:38px">#</th>
                <th>品名</th>
                <th>规格型号</th>
                <th class="num">数量</th>
                <th>单位</th>
                <th class="num">单价</th>
                <th>备注</th>
              </tr>
            </thead>
            <tbody>
              ${tradeItems.map((it, i) => `<tr>
                <td class="dim">${i + 1}</td>
                <td class="strong">${ui.esc(it.name || '—')}</td>
                <td>${ui.esc(it.spec || '—')}</td>
                <td class="num">${ui.esc(it.quantity || '—')}</td>
                <td>${ui.esc(it.unit || '—')}</td>
                <td class="num">${ui.esc(it.price || '—')}</td>
                <td class="tiny">${ui.esc(it.note || '')}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
        <div class="tiny dim mt8">共 ${tradeItems.length} 条物资，数量与单价以双方最终确认为准。</div>`
    : '';

  const singleItem = tradeItems.length === 1
    ? `<div class="small muted mt8">
        <div>品名：${ui.esc(tradeItems[0].name || '—')}</div>
        ${tradeItems[0].spec ? `<div>规格：${ui.esc(tradeItems[0].spec)}</div>` : ''}
        ${tradeItems[0].quantity ? `<div>数量：${ui.esc(tradeItems[0].quantity)} ${ui.esc(tradeItems[0].unit || '')}</div>` : ''}
        ${tradeItems[0].price ? `<div>单价：${ui.esc(tradeItems[0].price)}</div>` : ''}
        ${tradeItems[0].note ? `<div>备注：${ui.esc(tradeItems[0].note)}</div>` : ''}
      </div>`
    : '';

  /* ---------------- 悬赏 ---------------- */
  const bountyBlock = listing.category === 'bounty' && listing.bounty && Object.values(listing.bounty).some(Boolean)
    ? (() => {
        const b = listing.bounty;
        const types = ctx.state.taxonomy?.bountyTypes || [];
        const t = types.find((x) => x.id === b.bountyType || x.name === b.bountyType);
        const rows = [
          ['悬赏类型', t ? t.name : b.bountyType],
          ['结算方式', b.settleMode],
          ['参与资格', b.eligibility],
          ['中赏人数', b.winnerCount ? `${b.winnerCount} 名` : ''],
          ['截止时间', b.deadline ? ui.fmtDate(b.deadline) : ''],
        ].filter(([, v]) => v);
        return `<div class="card card-pad bounty-card">
          <div class="row between mb8">
            <div class="strong">🎯 悬赏信息</div>
            ${b.reward ? `<span class="bounty-reward">赏金 ${ui.esc(b.reward)}${ui.esc(b.rewardUnit || '元')}</span>` : ''}
          </div>
          ${b.bountyType ? `<div class="small muted mb8">${ui.esc(t ? t.desc : '')}</div>` : ''}
          ${rows.length ? `<div class="kv-table">${rows.map(([k, v]) => `<div class="kv"><span class="k">${ui.esc(k)}</span><span class="v">${ui.esc(v)}</span></div>`).join('')}</div>` : ''}
          ${b.deliverable ? `<div class="mt12"><div class="small strong mb4">交付要求</div>
            <div class="small" style="white-space:pre-wrap;color:var(--text-2)">${ui.esc(b.deliverable)}</div></div>` : ''}
          ${b.extra ? `<div class="mt8 tiny dim" style="white-space:pre-wrap">${ui.esc(b.extra)}</div>` : ''}
        </div>`;
      })()
    : '';

  /*
   * 期货交割时间轴。
   *
   * 发布方填的是「3 个月」「2027 年 3 月交割」这种相对描述，
   * 读者很难换算成具体日子。这里换算成交割日，
   * 再按「发布 → 交割」画一条进度，一眼看出还剩多久。
   *
   * 注意：这里只做日期换算，不编造任何行情价格 ——
   * 真实的现货/期货价差需要接行情数据源，不能靠猜。
   */
  const futuresInfo = (() => {
    const t = listing.trade;
    if (!t || t.tradeMode !== 'futures') return null;
    const term = String(t.futuresTerm || t.futuresTiers?.[0]?.term || '').trim();
    if (!term) return null;

    const now = Date.now();
    const start = Date.parse(listing.publishedAt || listing.createdAt || '') || now;
    let target = 0;
    let m;

    if ((m = /(\d{4})\s*[年\-\/.]\s*(\d{1,2})/.exec(term))) {
      // 2027 年 3 月 / 2027-03
      target = new Date(Number(m[1]), Number(m[2]) - 1, 1).getTime();
    } else if ((m = /(\d+(?:\.\d+)?)\s*个?月/.exec(term))) {
      target = start + Number(m[1]) * 30 * 86400_000;
    } else if ((m = /(\d+)\s*周/.exec(term))) {
      target = start + Number(m[1]) * 7 * 86400_000;
    } else if ((m = /(\d+)\s*天/.exec(term))) {
      target = start + Number(m[1]) * 86400_000;
    }

    if (!target || target <= start) return null;

    const total = target - start;
    const passed = Math.min(total, Math.max(0, now - start));
    const days = Math.ceil((target - now) / 86400_000);
    return {
      days,
      pct: Math.max(0, Math.min(100, Math.round((passed / total) * 100))),
      dateText: new Date(target).toLocaleDateString('zh-CN'),
    };
  })();

  const tradeBlock = listing.category === 'trade' && listing.trade
    ? `<div class="card card-pad">
        <div class="strong mb8">🤝 供需信息</div>
        <div class="small muted">
          ${listing.trade.tradeType ? `<div>类型：${ui.esc(listing.trade.tradeType)}</div>` : ''}
          ${
            listing.trade.tradeMode === 'futures'
              ? `<div>交易方式：<b>期货</b>${listing.trade.futuresTerm ? ` · 周期 ${ui.esc(listing.trade.futuresTerm)}` : ' · 周期未填'}</div>`
              : '<div>交易方式：现货</div>'
          }
          ${listing.trade.quantity ? `<div>数量：${ui.esc(listing.trade.quantity)} ${ui.esc(listing.trade.unit || '')}</div>` : ''}
          ${listing.trade.price ? `<div>价格：${ui.esc(listing.trade.price)}</div>` : ''}
          ${listing.trade.payment ? `<div>付款：${ui.esc(listing.trade.payment)}</div>` : ''}
          ${listing.trade.delivery ? `<div>交付：${ui.esc(listing.trade.delivery)}</div>` : ''}
          ${listing.trade.deliveryPlace ? `<div>交割地：${ui.esc(listing.trade.deliveryPlace)}</div>` : ''}
          ${listing.trade.destination ? `<div>地点：${ui.esc(listing.trade.destination)}</div>` : ''}
          ${
            (listing.trade.futuresTiers || []).length >= 2
              ? `<div class="tier-title">按交期分档报价</div>
                 <div class="news-table-wrap"><table class="news-table">
                   <thead><tr><th>交期</th><th>报价</th></tr></thead>
                   <tbody>${listing.trade.futuresTiers
                     .map(
                       (t) =>
                         `<tr><td>${ui.esc(t.term || '—')}</td><td><b>${ui.esc(t.price || '—')}</b></td></tr>`,
                     )
                     .join('')}</tbody>
                 </table></div>`
              : (listing.trade.futuresTiers || []).length === 1
                ? `<div>交期：${ui.esc(listing.trade.futuresTiers[0].term || '—')} · 报价：${ui.esc(listing.trade.futuresTiers[0].price || '—')}</div>`
                : ''
          }
          ${
            futuresInfo
              ? `<div class="futures-timeline">
                  <div class="ft-head">
                    <span>距交割</span>
                    <b>${futuresInfo.days > 0 ? `还有 ${futuresInfo.days} 天` : '已到交割期'}</b>
                  </div>
                  <div class="ft-bar"><i style="width:${futuresInfo.pct}%"></i></div>
                  <div class="ft-foot">
                    <span>交割日约 ${ui.esc(futuresInfo.dateText)}</span>
                    <span>已过 ${futuresInfo.pct}%</span>
                  </div>
                </div>`
              : ''
          }
          ${listing.trade.deadline ? `<div>截止：${ui.esc(ui.fmtDate(listing.trade.deadline))}</div>` : ''}
        </div>
        ${singleItem}
        ${itemsTable}
      </div>`
    : '';

  /*
   * 居间信息：只给发布者和管理员看。
   * 接口层面已经按身份掐断（不是自己也不是管理员就返回 null），
   * 这里再判一次，双保险。
   */
  const im = listing.intermediary;
  const intermediaryBlock =
    im && (im.party || im.fee || im.note)
      ? `<div class="card card-pad">
          <div class="row between mb8">
            <div class="strong">🤝 居间信息</div>
            <span class="badge">仅你和管理员可见</span>
          </div>
          <div class="small muted">
            ${im.party ? `<div>居间方 / 介绍人：${ui.esc(im.party)}</div>` : ''}
            ${im.fee ? `<div>居间费：${ui.esc(im.fee)}</div>` : ''}
            ${im.note ? `<div class="mt8" style="white-space:pre-wrap">${ui.esc(im.note)}</div>` : ''}
            ${
              (listing.intermediaryViewers || []).length
                ? `<div class="mt8">额外可见人：${listing.intermediaryViewers.map(ui.esc).join('、')}</div>`
                : ''
            }
          </div>
          <div class="tiny dim mt8">这段内容不会出现在公开页面、转发文案和搜索结果里。</div>
        </div>`
      : '';

  /* 招投标信息：角标显示公告类型，字段按有无逐条出 */
  const bd = listing.bidding;
  const biddingBlock =
    listing.category === 'bidding' && bd && Object.values(bd).some(Boolean)
      ? `<div class="card card-pad">
          <div class="row between mb8">
            <div class="strong">
              🏛️ 招投标信息${listing.reposted ? ' <span class="badge" style="background:#fff3d6;color:#8a6100;border:1px solid #f0d79a">转载</span>' : ''}
            </div>
            ${listing.typeName ? `<span class="badge">${ui.esc(listing.typeName)}</span>` : ''}
          </div>
          <div class="small muted" style="line-height:1.9">
            ${bd.tenderNo ? `<div>项目编号：${ui.esc(bd.tenderNo)}</div>` : ''}
            ${bd.tenderer ? `<div>招标人：<b>${ui.esc(bd.tenderer)}</b></div>` : ''}
            ${bd.agency ? `<div>代理机构：${ui.esc(bd.agency)}</div>` : ''}
            ${bd.budget ? `<div>预算金额：<b style="color:#e0471c">${ui.esc(bd.budget)}</b></div>` : ''}
            ${bd.deposit ? `<div>保证金：${ui.esc(bd.deposit)}</div>` : ''}
            ${bd.bidDeadline ? `<div>投标截止：${ui.esc(String(bd.bidDeadline).replace('T', ' '))}</div>` : ''}
            ${bd.bidOpenAt ? `<div>开标时间：${ui.esc(String(bd.bidOpenAt).replace('T', ' '))}</div>` : ''}
            ${bd.place ? `<div>开标地点：${ui.esc(bd.place)}</div>` : ''}
            ${bd.contact ? `<div>报名联系：${ui.esc(bd.contact)}</div>` : ''}
          </div>
          ${
            bd.qualification
              ? `<div class="warn-note mt8">📌 <b>资格要求：</b>${ui.esc(bd.qualification)}</div>`
              : ''
          }
          ${
            bd.bidDeadline
              ? `<button class="btn btn-sm btn-primary mt10" id="bid-remind" type="button">📧 邮箱提醒（截止前 3 天）</button>`
              : ''
          }
          <div class="tiny dim mt8" style="line-height:1.75">
            ${listing.reposted ? `<b style="color:#8a6100">本文为转载</b>，来源：${ui.esc(listing.sourceName || '政府公开渠道')}` : listing.sourceName ? `来源：${ui.esc(listing.sourceName)}` : ''}${(listing.reposted || listing.sourceName) ? '<br>' : ''}${listing.link ? `<a href="${ui.esc(ui.safeUrl(listing.link))}" target="_blank" rel="noopener nofollow">查看原文 ›</a><br>` : ''}
            本页整理自政府公开公告，仅供检索参考；一切以政府网站原文为准，如与原文不一致以原文为准。
          </div>
        </div>`
      : '';

  const projectBlock = listing.category === 'project' && listing.project && Object.values(listing.project).some(Boolean)
    ? `<div class="card card-pad">
        <div class="strong mb8">📁 项目要素</div>
        <div class="small muted">
          ${listing.project.investAmount ? `<div>金额：${ui.esc(listing.project.investAmount)}</div>` : ''}
          ${listing.project.stage ? `<div>阶段：${ui.esc(listing.project.stage)}</div>` : ''}
          ${listing.project.cooperation ? `<div>合作方式：${ui.esc(listing.project.cooperation)}</div>` : ''}
          ${listing.project.period ? `<div>周期：${ui.esc(listing.project.period)}</div>` : ''}
          ${listing.project.target ? `<div>对象要求：${ui.esc(listing.project.target)}</div>` : ''}
        </div>
      </div>`
    : '';

  /* 外部相关链接 */
  const linkBlock = listing.link ? `<div class="card card-pad" id="detail-link">
    <div class="strong mb8">🔗 相关链接</div>
    <a class="detail-link" href="${ui.esc(ui.safeUrl(listing.link))}" target="_blank" rel="noopener noreferrer nofollow">
      <span class="detail-link-ico">↗</span>
      <span class="detail-link-body">
        <span class="detail-link-domain">${ui.esc((() => { try { return new URL(listing.link).hostname; } catch { return '外部链接'; } })())}</span>
        <span class="detail-link-url">${ui.esc(listing.link)}</span>
      </span>
    </a>
    <div class="tiny dim mt8">该链接指向平台外部网站，请注意甄别内容真实性</div>
  </div>` : '';

  const contactBlock = `<div class="card card-pad">
    <div class="strong mb8">📞 联系方式</div>
    ${listing.contact?.hidden
      ? `<div class="small muted">${ui.esc(listing.contact.tip)}</div>`
      : `<div class="small muted">
          ${listing.contact?.name ? `<div>联系人：${ui.esc(listing.contact.name)}</div>` : ''}
          ${listing.contact?.phone ? `<div>电话：<a href="tel:${ui.esc(listing.contact.phone)}">${ui.esc(listing.contact.phone)}</a></div>` : ''}
          ${listing.contact?.wechat ? `<div>微信：${ui.esc(listing.contact.wechat)}</div>` : ''}
          ${listing.contact?.email ? `<div>邮箱：${ui.esc(listing.contact.email)}</div>` : ''}
          ${!listing.contact?.phone && !listing.contact?.wechat && !listing.contact?.email ? '<div>发布方未填写联系方式，可通过留言或项目对接联系</div>' : ''}
        </div>`}
  </div>`;

  const html = `<div class="page flush">
    ${heroSrc ? `
      <div class="hero"><img id="hero-img" src="${ui.esc(ui.safeUrl(heroSrc))}" alt=""></div>
      ${images.length > 1 ? `<div class="gallery">${images.map((f, i) => `<img src="${ui.esc(ui.safeUrl(f.url))}" data-idx="${i}" class="${i === 0 ? 'active' : ''}" alt="">`).join('')}</div>` : ''}
    ` : `<div class="hero hero-empty">
      <div style="font-size:46px">${categoryIcon(listing.category)}</div>
      ${isOwner ? `<button class="btn btn-sm mt8" id="btn-gen-cover-from-hero">🎨 自动生成配图</button>` : ''}
    </div>`}

    ${
      videos.length || relatedShorts.length
        ? `<div class="page detail-media">
      ${
        videos.length
          ? `<div class="card card-pad">
        <div class="row between">
          <div class="strong">🎬 项目视频</div>
          <span class="tiny dim">${videos.length} 个</span>
        </div>
        <video class="detail-video" src="${ui.esc(ui.safeUrl(withFileToken(videos[0].url)))}" poster="${ui.esc(ui.safeUrl(heroSrc))}" controls playsinline webkit-playsinline preload="metadata"></video>
        ${
          videos.length > 1
            ? `<details class="detail-video-more">
          <summary>还有 ${videos.length - 1} 个视频 ›</summary>
          ${videos
            .slice(1)
            .map(
              (v) =>
                `<video class="detail-video" src="${ui.esc(ui.safeUrl(withFileToken(v.url)))}" poster="${ui.esc(ui.safeUrl(heroSrc))}" controls playsinline webkit-playsinline preload="metadata"></video>`,
            )
            .join('')}
        </details>`
            : ''
        }
      </div>`
          : ''
      }
      ${
        relatedShorts.length
          ? `<div class="card card-pad mt12">
        <div class="row between">
          <div class="strong">📱 项目短视频</div>
          <span class="tiny dim">发布后自动生成</span>
        </div>
        ${relatedShorts
          .map(
            (f) => `<div class="detail-short">
          <video class="detail-video" src="${ui.esc(ui.safeUrl(f.videoUrl))}" poster="${ui.esc(ui.safeUrl(f.coverUrl || ''))}" controls playsinline webkit-playsinline preload="metadata"></video>
          <div class="row between mt6">
            <span class="tiny dim">${ui.esc(f.title || '')}</span>
            <a class="tiny" href="#/shorts/${ui.esc(f.id)}">全屏播放 ›</a>
          </div>
        </div>`,
          )
          .join('')}
      </div>`
          : ''
      }
    </div>`
        : ''
    }

    <div class="page">
      <div class="detail-layout">
        <div>
          <div class="row gap6 mb8" style="flex-wrap:wrap">
            ${statusBadge}
            <span class="badge">${ui.esc(listing.categoryName)}</span>
            ${listing.typeName ? `<span class="badge gray">${ui.esc(listing.typeName)}</span>` : ''}
            ${(listing.subs || []).map((s) => `<span class="badge accent">${ui.esc(s.name)}</span>`).join('')}
            ${(listing.cities || []).map((c) => `<span class="badge gray">📍${ui.esc(c.name)}</span>`).join('')}
            ${listing.expiresAt ? `<span class="badge ${left > 0 ? 'warn' : 'gray'}">${left > 0 ? `有效期还剩 ${left} 天` : '已到期'}</span>` : ''}
          </div>

          <h1 class="detail-title">${ui.esc(listing.title)}</h1>
          ${listing.subtitle ? `<div class="detail-sub">${ui.esc(listing.subtitle)}</div>` : ''}

          ${listing.location && (listing.location.address || listing.location.lat) ? `<div class="detail-loc mt8">
            <span class="detail-loc-ico">📍</span>
            <span>${ui.esc(listing.location.address || `${listing.location.lat.toFixed(4)}, ${listing.location.lng.toFixed(4)}`)}</span>
            ${listing.location.lat ? `<a class="tiny" href="https://uri.amap.com/marker?position=${listing.location.lng},${listing.location.lat}&name=${encodeURIComponent(listing.title || '')}" target="_blank" rel="noopener">在地图中查看</a>` : ''}
            ${!listing.locationPublic ? '<span class="badge gray">仅自己可见</span>' : ''}
          </div>` : ''}

          <div class="row gap12 mt12 tiny dim" style="flex-wrap:wrap">
            <span>👁 ${listing.views || 0} 浏览</span>
            <span>💬 ${listing.commentCount || 0} 留言</span>
            <span>⭐ ${listing.followerCount || 0} 关注</span>
            <span>🔗 ${listing.shareCount || 0} 分享</span>
            <span>${ui.esc(ui.fmtRelative(listing.publishedAt || listing.createdAt))}</span>
          </div>

          ${listing.gated ? `<div class="card card-pad gate-card">
            <div style="font-size:34px">🔐</div>
            <div class="strong mt8" style="font-size:16px">登录后查看完整项目信息</div>
            <div class="small muted mt8" style="line-height:1.8">
              为了保护项目方隐私，分享出去的链接打开后需要先<b>登录或注册</b>，才能查看正文、附件、商务条件、资质要求，并进行项目对接、留言等操作。
            </div>
            <div class="row gap8 mt12">
              <a class="btn btn-primary grow" href="#/login?redirect=${encodeURIComponent(`#/detail/${listing.id}`)}">登录</a>
              <a class="btn grow" href="#/register?redirect=${encodeURIComponent(`#/detail/${listing.id}`)}">免费注册</a>
            </div>
            <div class="tiny dim center mt8">当前仅展示摘要：${ui.esc(listing.subtitle || '')}</div>
          </div>` : ''}

          ${(listing.category === 'bidding' || listing.category === 'contest' || listing.category === 'event' || listing.link) ? '' : (listing.aiVisible && listing.ai ? aiCardHtml(listing.ai) : '')}
          ${!(listing.category === 'bidding' || listing.category === 'contest' || listing.category === 'event' || listing.link) && !listing.aiVisible && listing.aiLocked ? `<div class="card card-pad mb12 ai-locked" id="ai-locked">
            <div class="row between mb8">
              <div class="strong">🤖 AI 项目解析</div>
              <span class="badge gray">需发布方授权</span>
            </div>
            <div class="small muted" style="line-height:1.8">
              发布方对该项目做了 AI 解析（可靠性评分、项目要素、风险提示、建议补充），
              默认仅发布方可见。如需查看，可向发布方申请。
            </div>
            <div class="row gap8 mt12">
              <button class="btn btn-primary grow" id="ai-req">申请查看解析</button>
            </div>
            <div class="tiny dim center mt8" id="ai-req-hint"></div>
          </div>` : ''}

          ${(isOwner || isAdmin) ? '<div id="file-access-panel"></div>' : ''}
          ${(isOwner || isAdmin) ? '<div id="ai-access-panel"></div>' : ''}

          ${(listing.gated || listing.category === 'bidding' || listing.category === 'contest' || listing.category === 'event' || listing.link) ? '' : autoInfoCard(listing.autoInfo)}

          ${projectBlock}
          ${eventBlock}
          ${tradeBlock}
        ${biddingBlock}
        ${intermediaryBlock}
          ${bountyBlock}
          ${linkBlock}
          ${contactBlock}

          <div class="card card-pad">
            <div class="strong mb8">📄 详细信息</div>
            ${(() => {
              /*
               * 正文按「文章」的样子排，而不是压缩的 small 灰字。
               * 有内容段落（blocks）时按段落顺序把图片贴着对应正文排；
               * 没有段落时正文在前、配图在后连续呈现，读起来是一篇完整原文。
               */
              const articleImgs = (listing.fileList || []).filter((f) => f.kind === 'image');
              const blocks = listing.blocks || [];
              if (blocks.length) {
                return `<div class="detail-article">${blocks
                  .map((b) => {
                    const txt = b.text || '';
                    const ids = b.files || b.images || [];
                    const imgs = ids
                      .map((fid) => (listing.fileList || []).find((x) => x.id === fid))
                      .filter((rec) => rec && rec.kind === 'image')
                      .map(
                        (rec) =>
                          `<img class="detail-article-img" src="${ui.esc(ui.safeUrl(rec.url))}" alt="" loading="lazy" onerror="this.style.display='none'">`,
                      )
                      .join('');
                    return `${txt ? `<div class="detail-article-p">${ui.nl2br(ui.esc(txt))}</div>` : ''}${imgs}`;
                  })
                  .join('')}</div>`;
              }
              const body = listing.text || '';
              const imgs = articleImgs
                .map(
                  (f) =>
                    `<img class="detail-article-img" src="${ui.esc(ui.safeUrl(f.url))}" alt="" loading="lazy" onerror="this.style.display='none'">`,
                )
                .join('');
              if (!body && !imgs) {
                return '<div class="small muted">（发布方未填写正文）</div>';
              }
              return `<div class="detail-article">
                ${body ? `<div class="detail-article-p">${ui.nl2br(ui.esc(body))}</div>` : ''}
                ${imgs}
              </div>`;
            })()}
          </div>



          ${files.length ? (fileLocked ? `<div class="card card-pad" id="project-files">
            <div class="file-locked">
              <div class="file-locked-ico">🔒</div>
              <div class="file-locked-txt">
                <div class="strong">附件已加密（${files.length} 个）</div>
                <div class="tiny dim mt4">发布方设置了查看密码。输入后可在 <b>${ui.esc(String(fs2.ttlHours || 6))} 小时</b>内在线查看。</div>
              </div>
            </div>
            <div class="row gap8 mt12">
              <input class="input" id="file-pwd" type="password" maxlength="32" placeholder="请输入查看密码" style="flex:1">
              <button class="btn btn-primary" id="file-unlock">查看</button>
            </div>
            <div class="tiny dim mt8">🔐 仅供在线查看，页面不提供下载入口。但请注意：能看到的内容仍可能被截图或录屏保存。</div>
          </div>` : (() => {
            /*
             * 附件区：图片直接内联显示，不用点开才看得到。
             * 活动资料、项目现场照这类东西，先看到缩略图才知道要不要细看，
             * 全做成「📎 文件名」的 chip，等于逼用户一个个点。
             */
            const imgFiles = files.filter((f) => f.kind === 'image');
            const otherFiles = files.filter((f) => f.kind !== 'image');
            const isEvent = listing.category === 'event';
            const boxTitle = isEvent ? '🖼 活动资料' : '📁 项目文件';
            const canDownload = Boolean(listing.fileDownloadable);
            const isAdmin = Boolean(ctx.state.user && ctx.state.user.isAdmin);
            return `<div class="card card-pad" id="project-files">
              <div class="row between mb8">
                <div class="strong">${boxTitle}（${files.length}）</div>
                <span class="tiny dim">${imgFiles.length ? '图片可直接预览' : '点击文件即可在线查看'}${fileSecretOn ? '' : '或下载'}</span>
              </div>
              ${fileSecretOn ? '<div class="file-unlocked-tip mb8">🔓 密码已验证 <span id="file-countdown" class="file-countdown"></span></div>' : ''}
              ${
                imgFiles.length
                  ? `<div class="detail-block-imgs">${imgFiles
                      .map(
                        (f) =>
                          `<button class="detail-img-open" type="button" title="点击查看大图"
                            data-url="${ui.esc(ui.safeUrl(withFileToken(f.url)))}"
                            data-name="${ui.esc(f.name || '图片')}">
                            <img src="${ui.esc(ui.safeUrl(withFileToken(f.url)))}" alt="${ui.esc(f.name || '')}" loading="lazy">
                          </button>`,
                      )
                      .join('')}</div>`
                  : ''
              }
              ${
                otherFiles.length
                  ? `<div class="row wrap gap8${imgFiles.length ? ' mt12' : ''}">
                      ${otherFiles
                        .map((f) => {
                          const canView = isDocPreviewable(f);
                          const card = fileCardHtml({ ...f, url: withFileToken(f.url) }, { link: false });
                          const btn = canView
                            ? `<button class="btn btn-sm btn-primary docv-open" type="button" data-fid="${ui.esc(f.id)}" data-fname="${ui.esc(f.name || '文档')}">👁 在线预览</button>`
                            : '';
                          return `<div class="file-row">
                            ${
                              canView
                                ? `<button class="file-card-open docv-open" type="button" title="点击在线预览"
                                     data-fid="${ui.esc(f.id)}" data-fname="${ui.esc(f.name || '文档')}">${card}</button>`
                                : card
                            }
                            ${btn}
                          </div>`;
                        })
                        .join('')}
                    </div>`
                  : ''
              }
              ${
                canDownload
                  ? `<div class="file-dl-row">
                      ${files
                        .map(
                          (f) =>
                            `<a class="btn btn-sm btn-outline" href="${ui.esc(ui.safeUrl(withFileToken(f.url) + (withFileToken(f.url).includes('?') ? '&' : '?') + 'dl=1'))}" download rel="noopener">⬇︎ ${ui.esc(String(f.name || '下载').slice(0, 16))}</a>`,
                        )
                        .join('')}
                    </div>`
                  : `<div class="file-dl-apply">
                      <div class="file-dl-apply-t">🔒 在线预览不限，下载需要发布方或管理员同意</div>
                      ${
                        listing.isOwner || isAdmin
                          ? '<div class="tiny dim mt4">你是发布方/管理员，可直接下载</div>'
                          : `<button class="btn btn-sm btn-primary mt8" id="file-req" ${listing.fileRequested ? 'disabled' : ''}>${listing.fileRequested ? '已申请，等待处理' : '申请下载权限'}</button>
                             <div class="tiny dim mt6" id="file-req-hint">${listing.fileRequested ? '对方处理后会通知你' : ''}</div>`
                      }
                    </div>`
              }
              <div class="tiny dim mt8">发布方上传的资料，预览不限，下载需授权。</div>
            </div>`;
          })()) : (listing.gated ? `<div class="card card-pad center">
            <div class="strong">📁 项目文件</div>
            <div class="small muted mt4">发布方上传了项目资料，登录后可查看。</div>
            <a class="btn btn-primary btn-sm mt12" href="#/login?redirect=${encodeURIComponent(`#/detail/${listing.id}`)}">登录后查看</a>
          </div>` : '')}

          ${listing.followUps?.length ? `<div class="card card-pad">
            <div class="strong mb8">📌 内容更新（${listing.followUps.length}）</div>
            ${listing.followUps.slice().reverse().map((f) => `<div style="border-bottom:1px dashed var(--line);padding:8px 0">
              <div class="tiny dim">${ui.esc(f.byName || '')} · ${ui.esc(ui.fmtDate(f.at, true))}</div>
              <div class="small" style="white-space:pre-wrap">${ui.esc(f.text || '')}</div>
              ${(f.files || []).length ? `<div class="row wrap gap8 mt8">
                ${fuFilesOf(f).map((rec) => {
                  if (rec.kind === 'image') {
                    return `<a href="${ui.esc(ui.safeUrl(rec.url))}" target="_blank" rel="noopener">
                      <img src="${ui.esc(ui.safeUrl(rec.url))}" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--line)">
                    </a>`;
                  }
                  return `<a class="chip" href="${ui.esc(ui.safeUrl(rec.url))}" target="_blank" rel="noopener">📎 ${ui.esc(rec.name || '附件')}</a>`;
                }).join('')}
              </div>` : ''}
            </div>`).join('')}
            ${isOwner || isAdmin ? '<button class="btn btn-sm btn-outline mt8" id="btn-add-followup">+ 追加内容（文字 + 文件）</button>' : ''}
          </div>` : ''}

          ${termsCard}
          ${qualCard}
          ${pipeline && pipeline.length && listing.category === 'project'
            ? pipelineHtml(pipeline, listing.pipeline?.history || [])
            : ''}
          ${stagePanel}
          ${casesCard}

          <div class="card card-pad">
            <div class="row between mb8">
              <div class="strong">💬 留言与 AI 回复（${listing.commentCount || 0}）</div>
              <span class="tiny dim">AI 会结合项目资料自动回复</span>
            </div>
            <div id="comment-list">
              ${tree.length ? tree.map((c) => commentHtml(c)).join('') : ui.emptyState('💭', '还没有留言，来做第一个提问的人')}
            </div>
            <div class="mt12" id="comment-form">
              <textarea class="textarea" id="comment-input" placeholder="想问点什么？例如：对承接方有什么资质要求？（可把文字或文件直接拖进来）" style="min-height:76px"></textarea>
              <div class="cf-drop" id="comment-drop">松手即可：文字会填进留言框，文件会上传并归入项目资料</div>
              <div class="row between mt8">
                <div class="row gap8" style="align-items:center">
                  <button class="btn btn-sm" type="button" id="comment-attach" title="上传文件">📎 附件</button>
                  <input type="file" id="comment-file" multiple class="hide">
                  <label class="checkbox small"><input type="checkbox" id="comment-ai" checked> AI 回复</label>
                </div>
                <button class="btn btn-primary btn-sm" id="comment-submit">发表留言</button>
              </div>
              <div class="cf-chips" id="comment-files"></div>
              <div class="tiny dim mt6">附件会自动归入这个项目的「项目文件」，方便后面的人查</div>
            </div>
          </div>
        </div>

        <aside class="detail-side">
          <div class="card card-pad">
            <div class="row gap12">
              ${ui.avatarHtml({ ...(listing.ownerSnapshot || {}), nickname: listing.contactName || listing.ownerSnapshot?.nickname || '发布方' }, 'lg')}
              <div class="grow">
                <div class="strong">${ui.esc(listing.contactName || listing.ownerSnapshot?.nickname || '发布方')}
                  ${listing.ownerSnapshot?.verified ? '<span class="badge ok">已认证</span>' : ''}</div>
                <div class="tiny dim">${ui.esc(listing.company || '未填写企业')}</div>
              </div>
            </div>
            <div class="row gap8 mt12">
              <button class="btn btn-sm grow ${listing.ownerFollowing ? 'btn-outline' : ''}" id="btn-follow-owner">${listing.ownerFollowing ? '已关注' : '关注发布方'}</button>
              <button class="btn btn-sm grow ${listing.following ? 'btn-outline' : ''}" id="btn-follow">${listing.following ? '已关注信息' : '关注信息'}</button>
            </div>
            <button class="btn btn-primary btn-block mt8" id="btn-dock">🤝 项目对接</button>
            <div class="btn-group mt8">
              <button class="btn" id="btn-share">🔗 分享</button>
              <button class="btn" id="btn-chat">💬 群聊</button>
              <button class="btn" id="btn-meeting">📹 会议</button>
            </div>
            ${isOwner ? `<div class="btn-group mt8">
              <button class="btn" id="btn-edit">编辑</button>
              <button class="btn" id="btn-renew">续期</button>
              <button class="btn" id="btn-close">下架</button>
            </div>` : isAdmin ? `<div class="btn-group mt8">
              <button class="btn" id="btn-edit">编辑（管理员）</button>
              <button class="btn" id="btn-close">下架</button>
            </div>` : ''}
            ${isOwner || isAdmin ? `<button class="btn btn-block mt8" id="btn-make-short">🎬 生成短视频</button>
            <div class="row gap8 mt8" style="align-items:center">
              <span class="tiny dim" style="flex:none">AI 人像场景</span>
              <select class="input" id="make-short-scene" style="flex:1;height:34px;font-size:13px;padding:0 8px">
                <option value="">使用短视频设置里的默认场景</option>
                <option value="subway">地铁</option>
                <option value="office">办公室</option>
                <option value="park">公园</option>
                <option value="airport">飞机场</option>
                <option value="street">街上</option>
                <option value="cafe">咖啡厅</option>
                <option value="meeting">会议室</option>
                <option value="mall">商场</option>
                <option value="train">高铁</option>
                <option value="study">书房</option>
              </select>
            </div>
            <div class="tiny dim center mt4">生成竖版短视频（设置 AI 人像后自动按 开头 + 内容 + 结尾 三段生成）</div>
            <div class="btn-group mt8">
              <button class="btn grow" id="btn-mp-article">📄 公众号图文</button>
              <button class="btn grow" id="btn-wx-caption">📱 视频号文案</button>
            </div>` : ''}
          </div>
          ${isOwner && listing.pipeline ? `<div class="card card-pad mt12">
            <div class="strong mb8">🔧 发布方操作</div>
            <button class="btn btn-sm btn-block" id="btn-advance">推进流程到下一步</button>
          </div>` : ''}
        </aside>
      </div>
      ${adSlotHtml('detail_bottom')}
    </div>
  </div>`;

  return {
    title: listing.title,
    content: html,
    showBack: true,
    noTab: false,
    activeTab: listing.category,
    async mount(root) {
      const $ = (s) => root.querySelector(s);

      /* ---------------- 招投标：邮箱截止提醒 ---------------- */
      const remindBtn = root.querySelector('#bid-remind');
      if (remindBtn && listing.category === 'bidding') {
        const EMAIL_KEY = 'xyl_bid_email';
        let activeEmail = '';
        const setBtn = () => {
          remindBtn.textContent = activeEmail
            ? `✅ 已设置邮箱提醒（${activeEmail}）`
            : '📧 邮箱提醒（截止前 3 天）';
          remindBtn.classList.toggle('btn-primary', !activeEmail);
        };
        const panel = document.createElement('div');
        panel.className = 'mt8';
        panel.hidden = true;
        remindBtn.after(panel);

        const showForm = () => {
          const mine = ctx.state.user?.email || localStorage.getItem(EMAIL_KEY) || '';
          panel.innerHTML = `<div class="tiny dim mb6">投标截止前 3 天，提醒会发到下面这个邮箱。</div>
            <div class="row gap8">
              <input class="input grow" id="bid-remind-email" type="email" maxlength="120" placeholder="your@email.com">
              <button class="btn btn-sm btn-primary" id="bid-remind-submit" type="button">设置提醒</button>
            </div>
            <div class="tiny dim mt6">可随时取消；重复设置会覆盖原提醒。</div>`;
          const input = panel.querySelector('#bid-remind-email');
          input.value = mine;
          panel.hidden = false;
          panel.querySelector('#bid-remind-submit').addEventListener('click', async (ev) => {
            const btn = ev.currentTarget;
            const email = String(input.value || '').trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
              ui.toast('请输入正确的邮箱地址', 'err');
              return;
            }
            btn.disabled = true;
            btn.textContent = '提交中…';
            try {
              const r = await api.post(`/api/listings/${listing.id}/bid-reminder`, { email });
              activeEmail = (r.reminder && r.reminder.email) || email;
              localStorage.setItem(EMAIL_KEY, email);
              setBtn();
              panel.hidden = true;
              ui.toast('已设置邮箱提醒，截止前 3 天发送', 'ok');
            } catch (err) {
              btn.disabled = false;
              btn.textContent = '设置提醒';
              ui.toast(err.message || '设置失败', 'err');
            }
          });
        };

        const loadStatus = async () => {
          if (!isLoggedIn()) return;
          const email = ctx.state.user?.email || localStorage.getItem(EMAIL_KEY) || '';
          if (!email) return;
          try {
            const r = await api.get(`/api/listings/${listing.id}/bid-reminder`, { email });
            if (r.reminder) {
              activeEmail = r.reminder.email || email;
              setBtn();
            }
          } catch {
            /* 未登录/网络异常就按未设置显示 */
          }
        };

        remindBtn.addEventListener('click', async () => {
          if (!isLoggedIn()) {
            ui.toast('请先登录再设置邮箱提醒', 'err');
            ctx.nav('#/login');
            return;
          }
          if (activeEmail) {
            const ok = await ui.confirmDialog({
              title: '取消提醒',
              message: `取消发往 ${activeEmail} 的截止提醒？`,
              okText: '取消提醒',
              danger: true,
            });
            if (!ok) return;
            try {
              await api.del(`/api/listings/${listing.id}/bid-reminder`, { email: activeEmail });
              activeEmail = '';
              setBtn();
              ui.toast('已取消邮箱提醒', 'ok');
            } catch (err) {
              ui.toast(err.message || '取消失败', 'err');
            }
            return;
          }
          showForm();
        });

        await loadStatus();
      }

      /* ---------------- 图片附件：站内放大预览 ---------------- */
      root.querySelectorAll('.detail-img-open').forEach((btn) => {
        btn.addEventListener('click', () => {
          const url = btn.dataset.url || '';
          const name = btn.dataset.name || '图片';
          if (!url) return;
          const mask = document.createElement('div');
          mask.className = 'imgv-mask';
          mask.innerHTML = `<div class="imgv-head">
              <span class="imgv-name">${ui.esc(name)}</span>
              <button class="imgv-x" type="button" aria-label="关闭">✕</button>
            </div>
            <div class="imgv-body"><img src="${ui.esc(url)}" alt="${ui.esc(name)}"></div>
            <div class="imgv-tip">双指/滚轮缩放；点空白处关闭</div>`;
          document.body.appendChild(mask);
          const close = () => mask.remove();
          mask.querySelector('.imgv-x').addEventListener('click', close);
          mask.addEventListener('click', (e) => {
            if (e.target === mask) close();
          });
          document.addEventListener(
            'keydown',
            (e) => {
              if (e.key === 'Escape') close();
            },
            { once: true },
          );
        });
      });

      /* ---------------- 附件查看授权 ---------------- */
      /* 文档预览：点「预览」在全屏翻页器里看，不再跳浏览器下载 */
      root.querySelectorAll('.docv-open').forEach((btn) => {
        btn.addEventListener('click', () => {
          openDocPreview({ id: btn.dataset.fid, name: btn.dataset.fname || '文档' });
        });
      });

      const fileReqBtn = root.querySelector('#file-req');
      if (fileReqBtn && !fileReqBtn.disabled) {
        fileReqBtn.addEventListener('click', async () => {
          fileReqBtn.disabled = true;
          fileReqBtn.textContent = '提交中…';
          try {
            const r = await api.post(`/api/listings/${listing.id}/file-access/request`, {});
            if (r.status === 'granted') {
              ui.toast('你已有查看权限，刷新即可', 'ok');
              setTimeout(() => ctx.nav(`#/detail/${listing.id}`, { replace: true }), 800);
              return;
            }
            fileReqBtn.textContent = '已申请，等待发布方处理';
            const hint = root.querySelector('#file-req-hint');
            if (hint) hint.textContent = '发布方处理后会通知你';
            ui.toast('申请已提交，等待发布方同意', 'ok');
          } catch (err) {
            ui.toast(err.message || '申请失败', 'err');
            fileReqBtn.disabled = false;
            fileReqBtn.textContent = '申请查看文件';
          }
        });
      }

      // 发布方：待处理附件申请
      const filePanel = root.querySelector('#file-access-panel');
      if (filePanel && (isOwner || isAdmin)) {
        try {
          const rr = await api.get(`/api/listings/${listing.id}/file-access/requests`);
          const items = rr.items || [];
          if (items.length) {
            filePanel.innerHTML = `<div class="card card-pad mb12">
              <div class="row between mb8">
                <div class="strong">📁 附件查看权限</div>
                <span class="badge ${rr.pendingCount ? 'warn' : 'gray'}">待处理 ${rr.pendingCount} / 已授权 ${rr.grantedCount}</span>
              </div>
              ${items.map((it) => `<div class="ai-grant-row">
                <div>
                  <div class="ai-grant-name">${ui.esc(it.name)}${it.company ? ` <span class="tiny dim">${ui.esc(it.company)}</span>` : ''}</div>
                  <div class="tiny dim">${it.status === 'pending' ? '申请中' : it.status === 'approved' ? '已授权' : '已拒绝'} · ${String(it.at || '').slice(0, 16).replace('T', ' ')}</div>
                </div>
                <div class="row gap6">
                  ${it.granted
                    ? `<button class="btn btn-sm" data-frevoke="${ui.esc(it.userId)}">撤销</button>`
                    : `<button class="btn btn-sm btn-primary" data-fallow="${ui.esc(it.userId)}">同意</button>
                       <button class="btn btn-sm" data-fdeny="${ui.esc(it.userId)}">拒绝</button>`}
                </div>
              </div>`).join('')}
            </div>`;

            const frespond = async (userId, agree) => {
              try {
                await api.post(`/api/listings/${listing.id}/file-access/${encodeURIComponent(userId)}/respond`, { agree });
                ui.toast(agree ? '已同意' : '已拒绝', 'ok');
                ctx.nav(`#/detail/${listing.id}`, { replace: true });
              } catch (err) {
                ui.toast(err.message || '操作失败', 'err');
              }
            };
            filePanel.querySelectorAll('[data-fallow]').forEach((b) => b.addEventListener('click', () => frespond(b.dataset.fallow, true)));
            filePanel.querySelectorAll('[data-fdeny]').forEach((b) => b.addEventListener('click', () => frespond(b.dataset.fdeny, false)));
            filePanel.querySelectorAll('[data-frevoke]').forEach((b) =>
              b.addEventListener('click', async () => {
                const ok = await ui.confirmDialog({ title: '撤销权限', message: '撤销后对方将不能查看项目文件', danger: true, okText: '撤销' });
                if (!ok) return;
                try {
                  await api.post(`/api/listings/${listing.id}/file-access/${encodeURIComponent(b.dataset.frevoke)}/revoke`, {});
                  ui.toast('已撤销', 'ok');
                  ctx.nav(`#/detail/${listing.id}`, { replace: true });
                } catch (err) {
                  ui.toast(err.message || '操作失败', 'err');
                }
              })
            );
          }
        } catch {
          /* 忽略 */
        }
      }

      /* ---------------- AI 解析授权 ---------------- */
      const aiReqBtn = root.querySelector('#ai-req');
      if (aiReqBtn) {
        if (listing.aiRequested) {
          aiReqBtn.disabled = true;
          aiReqBtn.textContent = '已申请，等待发布方处理';
          const hint = root.querySelector('#ai-req-hint');
          if (hint) hint.textContent = '发布方处理后你会收到通知';
        }
        aiReqBtn.addEventListener('click', async () => {
          aiReqBtn.disabled = true;
          aiReqBtn.textContent = '提交中…';
          try {
            const r = await api.post(`/api/listings/${listing.id}/ai-access/request`, {});
            if (r.status === 'granted') {
              ui.toast('你已有查看权限，刷新即可', 'ok');
              setTimeout(() => ctx.nav(`#/detail/${listing.id}`, { replace: true }), 800);
              return;
            }
            aiReqBtn.textContent = '已申请，等待发布方处理';
            const hint = root.querySelector('#ai-req-hint');
            if (hint) hint.textContent = '发布方处理后你会收到通知';
            ui.toast('申请已提交，等待发布方同意', 'ok');
          } catch (err) {
            ui.toast(err.message || '申请失败', 'err');
            aiReqBtn.disabled = false;
            aiReqBtn.textContent = '申请查看解析';
          }
        });
      }

      // 发布方：待处理申请
      const panel = root.querySelector('#ai-access-panel');
      if (panel && (isOwner || isAdmin)) {
        try {
          const rr = await api.get(`/api/listings/${listing.id}/ai-access/requests`);
          const items = rr.items || [];
          if (items.length) {
            panel.innerHTML = `<div class="card card-pad mb12">
              <div class="row between mb8">
                <div class="strong">🔐 AI 解析查看权限</div>
                <span class="badge ${rr.pendingCount ? 'warn' : 'gray'}">待处理 ${rr.pendingCount} / 已授权 ${rr.grantedCount}</span>
              </div>
              ${items.map((it) => `<div class="ai-grant-row">
                <div>
                  <div class="ai-grant-name">${ui.esc(it.name)}${it.company ? ` <span class="tiny dim">${ui.esc(it.company)}</span>` : ''}</div>
                  <div class="tiny dim">${it.status === 'pending' ? '申请中' : it.status === 'approved' ? '已授权' : '已拒绝'} · ${String(it.at || '').slice(0, 16).replace('T', ' ')}</div>
                </div>
                <div class="row gap6">
                  ${it.granted
                    ? `<button class="btn btn-sm" data-revoke="${ui.esc(it.userId)}">撤销</button>`
                    : `<button class="btn btn-sm btn-primary" data-allow="${ui.esc(it.userId)}">同意</button>
                       <button class="btn btn-sm" data-deny="${ui.esc(it.userId)}">拒绝</button>`}
                </div>
              </div>`).join('')}
            </div>`;

            const respond = async (userId, agree) => {
              try {
                await api.post(`/api/listings/${listing.id}/ai-access/${encodeURIComponent(userId)}/respond`, { agree });
                ui.toast(agree ? '已同意' : '已拒绝', 'ok');
                ctx.nav(`#/detail/${listing.id}`, { replace: true });
              } catch (err) {
                ui.toast(err.message || '操作失败', 'err');
              }
            };
            panel.querySelectorAll('[data-allow]').forEach((b) => b.addEventListener('click', () => respond(b.dataset.allow, true)));
            panel.querySelectorAll('[data-deny]').forEach((b) => b.addEventListener('click', () => respond(b.dataset.deny, false)));
            panel.querySelectorAll('[data-revoke]').forEach((b) =>
              b.addEventListener('click', async () => {
                const ok = await ui.confirmDialog({ title: '撤销权限', message: '撤销后对方将看不到 AI 解析', danger: true, okText: '撤销' });
                if (!ok) return;
                try {
                  await api.post(`/api/listings/${listing.id}/ai-access/${encodeURIComponent(b.dataset.revoke)}/revoke`, {});
                  ui.toast('已撤销', 'ok');
                  ctx.nav(`#/detail/${listing.id}`, { replace: true });
                } catch (err) {
                  ui.toast(err.message || '操作失败', 'err');
                }
              })
            );
          }
        } catch {
          /* 忽略：拿不到就显示原有内容 */
        }
      }

      root.querySelector('.gallery')?.addEventListener('click', (e) => {
        const img = e.target.closest('img[data-idx]');
        if (!img) return;
        const src = img.src;
        const hero = root.querySelector('#hero-img');
        if (hero) hero.src = src;
        root.querySelectorAll('.gallery img').forEach((el) => el.classList.toggle('active', el === img));
      });

      /* 关注 */
      const toggleFollow = async (btn, targetType, targetId, key) => {
        if (!ctx.requireLogin()) return;
        const on = btn.classList.contains('btn-outline');
        try {
          if (on) await service.unfollow(targetType, targetId);
          else await service.follow(targetType, targetId, { name: listing.title });
          btn.classList.toggle('btn-outline', !on);
          btn.textContent = btn.textContent.includes('发布方')
            ? (on ? '关注发布方' : '已关注')
            : (on ? '关注信息' : '已关注信息');
          ui.toast(on ? '已取消关注' : '关注成功，有新动态会通知你', 'ok');
          void key;
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      };
      root.querySelector('#btn-follow')?.addEventListener('click', (e) => toggleFollow(e.currentTarget, 'listing', listing.id));
      root.querySelector('#btn-follow-owner')?.addEventListener('click', (e) => toggleFollow(e.currentTarget, 'user', listing.ownerId));

      /* 分享 */
      root.querySelector('#btn-share')?.addEventListener('click', () => openShareSheet({ ...listing, summary: listing.ai?.summary }));

      /* 项目对接 */
      // 资质上传表单：在下面的「当前环节」块里赋值，但对接按钮也要用，
      // 所以先在挂载作用域声明（点击发生在 mount 结束之后，赋值一定已完成）
      let openQualificationForm = () => {};

      root.querySelector('#btn-dock')?.addEventListener('click', async () => {
        if (!ctx.requireLogin()) return;
        if (isOwner) return ui.toast('这是你自己发布的信息', 'err');
        const note = await ui.promptDialog({ title: '发起项目对接', label: '简单说明你的合作意向（选填）', placeholder: '例如：我方具备电力工程施工总承包一级资质，希望参与 EPC 投标', multiline: true, okText: '发起对接' });
        if (note === null) return;
        ui.showLoading('正在建立项目群…');
        try {
          const res = await service.dock(listing.id, note || '');
          ui.hideLoading();

          // 对接后如果项目要求资质，立刻引导上传 → AI 审核 → 发布方确认
          const needQual = listing.category === 'project'
            && proj.needQualification
            && (proj.qualifications || []).length > 0;
          if (needQual) {
            const go = await ui.confirmDialog({
              title: '已建立项目对接群',
              message: '本项目需要提供企业资质。现在上传吗？提交后 AI 会先逐项核对，再由发布方确认。',
              okText: '现在上传资质',
              cancelText: '稍后再说',
            });
            if (go) {
              openQualificationForm();
              return;
            }
          }
          ui.toast('已建立项目对接群', 'ok');
          ctx.nav(`#/chat/${res.room.id}`);
        } catch (err) {
          ui.hideLoading();
          ui.toast(err.message, 'err');
        }
      });

      /* 群聊 */
      root.querySelector('#btn-chat')?.addEventListener('click', async () => {
        if (!ctx.requireLogin()) return;
        try {
          const res = await service.createRoom({
            type: 'group',
            name: `${listing.title.slice(0, 24)} · 讨论群`,
            listingId: listing.id,
            targetId: `discuss:${listing.id}`,
            memberIds: [listing.ownerId],
          });
          ctx.nav(`#/chat/${res.room.id}`);
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });

      /* 发起会议 */
      root.querySelector('#btn-meeting')?.addEventListener('click', async () => {
        if (!ctx.requireLogin()) return;
        const title = await ui.promptDialog({ title: '发起线上会议', label: '会议主题', value: `${listing.title.slice(0, 24)} · 项目沟通会`, okText: '创建会议' });
        if (!title) return;
        try {
          let roomId = listing.chatRoomId;
          if (!roomId) {
            const room = await service.createRoom({ type: 'group', name: `${listing.title.slice(0, 24)} · 讨论群`, listingId: listing.id, targetId: `discuss:${listing.id}`, memberIds: [listing.ownerId] });
            roomId = room.room.id;
          }
          const res = await service.createMeeting({ roomId, listingId: listing.id, title, durationMin: 60 });
          ctx.nav(`#/meeting/${res.meeting.id}`);
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });

      /* 报名：完整表单（联系人 / 电话 / 公司 / 项目名称 / 附件） */
      root.querySelector('#btn-register')?.addEventListener('click', async () => {
        if (!ctx.requireLogin()) return;

        const u = ctx.state.user || {};
        const esc = ui.esc;

        const sheet = ui.openSheet({
          title: '活动报名',
          className: 'sheet-form',
          content: `<form id="reg-form" class="reg-form">
            <div class="row gap8">
              <div class="field grow">
                <label>联系人 <span class="req">*</span></label>
                <input class="input" id="reg-name" maxlength="40" value="${esc(u.nickname || '')}" placeholder="真实姓名或称呼">
              </div>
              <div class="field grow">
                <label>联系电话 <span class="req">*</span></label>
                <input class="input" id="reg-phone" maxlength="30" inputmode="tel" value="${esc(u.phone || '')}" placeholder="手机号">
              </div>
            </div>
            <div class="field">
              <label>公司名称</label>
              <input class="input" id="reg-company" maxlength="100" value="${esc(u.company || '')}" placeholder="单位 / 企业全称">
            </div>
            <div class="field">
              <label>项目名称 <span class="tiny dim">（选填）</span></label>
              <input class="input" id="reg-project" maxlength="120" placeholder="参赛或路演的项目名称">
            </div>
            <div class="field">
              <label>备注 <span class="tiny dim">（选填）</span></label>
              <textarea class="input" id="reg-remark" rows="2" maxlength="500" placeholder="想了解的内容、参会诉求等"></textarea>
            </div>
            <div class="field">
              <label>上传文件 <span class="tiny dim">（选填 · 可多选）</span></label>
              <input type="file" class="input" id="reg-files" multiple>
              <div class="tiny dim mt4" id="reg-files-tip">可上传名片、项目介绍 PPT、营业执照等</div>
            </div>

            <div class="reg-ai-box">
              <div class="tiny dim mb6">有名片或聊天记录？粘进来、拖进来、或 Ctrl+V 都能自动识别</div>
              <textarea class="input" id="reg-ai-src" rows="2" placeholder="例如：联系人 张工 13800001234 微信 zhanggong888 山东鲁能新能源有限公司"></textarea>
              <div class="row gap8 mt8" style="flex-wrap:wrap;align-items:center">
                <button type="button" class="btn btn-sm" id="reg-ai-btn">🤖 自动识别</button>
                <button type="button" class="btn btn-sm" id="reg-photo-btn">📷 名片 / 截图</button>
                <input type="file" id="reg-photo-input" accept="image/*" hidden>
                <button type="button" class="btn btn-sm" id="reg-import-btn">📋 从我的资料导入</button>
                <span class="tiny dim" id="reg-ai-tip"></span>
              </div>
            </div>

            <div class="btn-group mt12">
              <button type="button" class="btn" id="reg-cancel">取消</button>
              <button type="submit" class="btn btn-primary" id="reg-submit">提交报名</button>
            </div>
          </form>`,
          onMount(sheetEl, close) {
            const $ = (sel) => sheetEl.querySelector(sel);
            const tip = $('#reg-ai-tip');
            const say = (msg, color) => {
              if (!tip) return;
              tip.textContent = msg || '';
              tip.style.color = color || '';
            };
            const setVal = (sel, val) => {
              if (!val) return false;
              const el = $(sel);
              if (!el) return false;
              el.value = val;
              return true;
            };

            // 从我的资料导入
            $('#reg-import-btn')?.addEventListener('click', () => {
              let n = 0;
              if (setVal('#reg-name', u.nickname)) n++;
              if (setVal('#reg-phone', u.phone)) n++;
              if (setVal('#reg-company', u.company)) n++;
              if (n) say('✅ 已从我的资料导入', '#0e8f5f');
              else say('资料里没有可导入的内容，请手动填写', '#c0392b');
            });

            // 粘贴文字自动识别
            $('#reg-ai-btn')?.addEventListener('click', async (e) => {
              const btn = e.currentTarget;
              const src = ($('#reg-ai-src')?.value || '').trim();
              if (!src) {
                say('请先粘贴一段文字', '#c0392b');
                return;
              }
              btn.disabled = true;
              btn.textContent = '识别中…';
              say('正在识别…');
              try {
                const r = await service.aiContact(src);
                if (!r || !r.ok) {
                  say(r?.note || '没识别到联系信息', '#c0392b');
                  return;
                }
                const parts = [];
                if (setVal('#reg-name', r.name)) parts.push(`联系人 ${r.name}`);
                if (setVal('#reg-phone', r.phone)) parts.push(`电话 ${r.phone}`);
                if (setVal('#reg-company', r.company)) parts.push(`公司 ${r.company}`);
                if (parts.length) {
                  say(`✅ 已填入：${parts.join(' · ')}`, '#0e8f5f');
                } else {
                  say('没识别到联系信息，换个格式再试', '#c0392b');
                }
              } catch (err) {
                say(err.message || '识别失败', '#c0392b');
              } finally {
                btn.disabled = false;
                btn.textContent = '🤖 自动识别';
              }
            });

            /* 名片 / 截图识别（点选 + 拖入 + 粘贴 三种方式都行） */
            const photoBtn = $('#reg-photo-btn');
            const photoInput = $('#reg-photo-input');

            const recognizeCard = async (file) => {
              if (!file) return;
              photoBtn.disabled = true;
              photoBtn.textContent = '识别中…';
              say('正在识别名片…');
              try {
                const dataUrl = await ui.readImageAsDataUrl(file);
                const r = await service.aiContactImage([dataUrl]);
                if (!r || !r.ok) {
                  say(r?.note || '没识别到联系信息', '#c0392b');
                  return;
                }
                const parts = [];
                if (setVal('#reg-name', r.name)) parts.push(`联系人 ${r.name}`);
                if (setVal('#reg-phone', r.phone)) parts.push(`电话 ${r.phone}`);
                if (setVal('#reg-company', r.company)) parts.push(`公司 ${r.company}`);
                if (parts.length) say(`✅ 已填入：${parts.join(' · ')}`, '#0e8f5f');
                else say('名片上没读到可用字段', '#c0392b');
              } catch (err) {
                say(err.message || '识别失败', '#c0392b');
              } finally {
                photoBtn.disabled = false;
                photoBtn.textContent = '📷 名片 / 截图';
              }
            };

            photoBtn?.addEventListener('click', () => {
              photoInput.value = '';
              photoInput.click();
            });
            photoInput?.addEventListener('change', () => {
              const f = photoInput.files && photoInput.files[0];
              if (f) recognizeCard(f);
            });
            ui.bindImageDrop($('.reg-ai-box'), recognizeCard);

            $('#reg-cancel')?.addEventListener('click', close);

            $('#reg-form')?.addEventListener('submit', async (ev) => {
              ev.preventDefault();
              const name = ($('#reg-name')?.value || '').trim();
              const phone = ($('#reg-phone')?.value || '').trim();
              if (!name) {
                ui.toast('请填写联系人', 'err');
                return;
              }
              if (!/^[\d\-+\s]{6,20}$/.test(phone)) {
                ui.toast('请填写正确的联系电话', 'err');
                return;
              }

              const submitBtn = $('#reg-submit');
              submitBtn.disabled = true;
              submitBtn.textContent = '提交中…';

              try {
                // 先传附件
                const fileInput = $('#reg-files');
                const fileIds = [];
                const files = [...(fileInput?.files || [])].slice(0, 5);
                for (let i = 0; i < files.length; i++) {
                  const f = files[i];
                  submitBtn.textContent = `上传文件 ${i + 1}/${files.length}…`;
                  const up = await api.uploadFile(f, {
                    onProgress: (p) => {
                      submitBtn.textContent = `上传 ${i + 1}/${files.length} · ${Math.round(p * 100)}%`;
                    },
                  });
                  const rec = (up && up.files && up.files[0]) || up;
                  if (rec && rec.id) fileIds.push(rec.id);
                }

                submitBtn.textContent = '提交中…';
                const res = await service.registerEvent(listing.id, {
                  name,
                  phone,
                  company: ($('#reg-company')?.value || '').trim(),
                  projectName: ($('#reg-project')?.value || '').trim(),
                  remark: ($('#reg-remark')?.value || '').trim(),
                  fileIds,
                });

                close();
                if (res.needPay) {
                  const ok = await ui.confirmDialog({
                    title: '确认支付报名费',
                    message: `本次报名需在线支付 ${listing.event.fee} 元。\n（演示环境不会真实扣款，正式环境将接入微信支付）`,
                    okText: `支付 ${listing.event.fee} 元`,
                  });
                  if (ok) ui.toast('支付成功（演示），等待主办方确认', 'ok');
                  else ui.toast('已登记报名，请在截止前完成支付', '');
                } else {
                  ui.toast('报名成功！', 'ok');
                }
                await ctx.refreshMe();
              } catch (err) {
                submitBtn.disabled = false;
                submitBtn.textContent = '提交报名';
                ui.toast(err.message || '报名失败', 'err');
              }
            });
          },
        });
        return sheet;
      });

      root.querySelector('#btn-registrations')?.addEventListener('click', async () => {
        try {
          const res = await service.registrations(listing.id);
          ui.openSheet({
            title: `报名名单（${res.items.length}）`,
            onMount(sheetEl) {
              sheetEl.querySelectorAll('.reg-audit').forEach((btn) => {
                btn.addEventListener('click', async () => {
                  const regId = btn.dataset.reg;
                  const act = btn.dataset.act;
                  let note = '';
                  if (act === 'rejected') {
                    const r = await ui.promptDialog({
                      title: '拒绝报名',
                      label: '给报名人一个说明（选填）',
                      placeholder: '如：本次名额已满 / 资料不完整',
                      okText: '确认拒绝',
                    });
                    if (r === null) return;
                    note = r;
                  }
                  btn.disabled = true;
                  try {
                    await service.auditRegistration(listing.id, regId, act, note);
                    ui.toast(act === 'approved' ? '已通过' : '已拒绝', 'ok');
                    close();
                    render();
                  } catch (err) {
                    btn.disabled = false;
                    ui.toast(err.message || '操作失败', 'err');
                  }
                });
              });
            },
            content: res.items.length
              ? `<div class="reg-list">${res.items
                  .map((r) => {
                    const files = r.fileList || [];
                    return `<div class="reg-item">
                      <div class="row between">
                        <div class="strong">${ui.esc(r.name)}</div>
                        <span class="badge ${r.payStatus === 'paid' || r.auditStatus === 'approved' ? '' : 'gray'}">${r.auditStatus === 'approved' ? '已通过' : r.auditStatus === 'rejected' ? '已拒绝' : '待审核'}</span>
                      </div>
                      <div class="tiny dim mt4">${ui.esc(r.phone)}${r.company ? ' · ' + ui.esc(r.company) : ''}</div>
                      ${r.projectName ? `<div class="tiny dim mt2">项目：${ui.esc(r.projectName)}</div>` : ''}
                      ${r.remark ? `<div class="tiny dim mt2">备注：${ui.esc(r.remark)}</div>` : ''}
                      ${
                        files.length
                          ? `<div class="row wrap gap6 mt6">${files
                              .map((f) => `<a class="chip" href="${ui.esc(ui.safeUrl(f.url))}" target="_blank" rel="noopener">📎 ${ui.esc(f.name || '附件')}</a>`)
                              .join('')}</div>`
                          : ''
                      }
                      ${
                        r.auditStatus === 'pending'
                          ? `<div class="row gap8 mt8">
                              <button class="btn btn-sm btn-primary reg-audit" data-reg="${ui.esc(r.id)}" data-act="approved">✓ 通过</button>
                              <button class="btn btn-sm reg-audit" data-reg="${ui.esc(r.id)}" data-act="rejected">✗ 拒绝</button>
                            </div>`
                          : `<div class="row gap8 mt8" style="align-items:center">
                              <span class="tiny dim">${r.auditStatus === 'approved' ? '✅ 已通过' + (r.autoApproved ? '（免费活动自动通过）' : '') : '❌ 已拒绝'}${r.auditNote ? ' · ' + ui.esc(r.auditNote) : ''}</span>
                              ${
                                r.auditStatus === 'approved'
                                  ? `<button class="btn btn-sm reg-audit" data-reg="${ui.esc(r.id)}" data-act="rejected">撤回</button>`
                                  : `<button class="btn btn-sm btn-primary reg-audit" data-reg="${ui.esc(r.id)}" data-act="approved">改回通过</button>`
                              }
                            </div>`
                      }
                    </div>`;
                  })
                  .join('')}</div>`
              : '<div class="small muted">暂无报名</div>',
          });
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });

      /* 发布方操作 */
      root.querySelector('#btn-edit')?.addEventListener('click', () => ctx.nav(`#/publish?edit=${listing.id}&category=${listing.category}`));

      /* 一键生成短视频：有视频直接烧标题，没视频用封面图+标题+二维码合成 15 秒竖版 */
      root.querySelector('#btn-make-short')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.textContent;
        btn.disabled = true;
        btn.textContent = '生成中…（约 10~30 秒）';
        try {
          const scene = root.querySelector('#make-short-scene')?.value || '';
          const r = await service.makeShort(listing.id, scene ? { scene } : {});
          const fd = r?.feed || {};
          ui.toast(r?.avatarApplied ? '已生成 AI 人像版短视频（开头 + 内容 + 结尾）' : '短视频已生成', 'ok');
          ctx.nav(`#/shorts?highlight=${fd.id || ''}`);
        } catch (err) {
          ui.toast(err.message || '生成失败', 'err');
        } finally {
          btn.disabled = false;
          btn.textContent = old;
        }
      });
      /* 生成公众号图文（预览 + 可推草稿箱） */
      root.querySelector('#btn-mp-article')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.textContent;
        btn.disabled = true;
        btn.textContent = '生成中…';
        try {
          const r = await service.mpListingArticle(listing.id);
          const a = r?.data || r;
          showMpArticleSheet(a, listing, Boolean(ctx.state.user?.isAdmin));
        } catch (err) {
          ui.toast(err.message || '生成失败', 'err');
        } finally {
          btn.disabled = false;
          btn.textContent = old;
        }
      });

      /* 视频号文案（视频号没有对外发布 API，只备文案 + 下载视频） */
      root.querySelector('#btn-wx-caption')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.textContent;
        btn.disabled = true;
        btn.textContent = '准备中…';
        try {
          const r = await service.shortCaption(listing.id);
          const cap = r?.data || r;
          showWxCaptionSheet(cap, listing);
        } catch (err) {
          ui.toast(err.message || '生成失败', 'err');
        } finally {
          btn.disabled = false;
          btn.textContent = old;
        }
      });

      root.querySelector('#btn-renew')?.addEventListener('click', async () => {
        const days = await ui.promptDialog({ title: '续期', label: '延长天数（7 / 15 / 30 / 90 / 180 / 365）', value: '30', okText: '续期' });
        if (!days) return;
        try {
          await service.renewListing(listing.id, Number(days));
          ui.toast('续期成功', 'ok');
          ctx.nav(`#/detail/${listing.id}`);
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });
      root.querySelector('#btn-close')?.addEventListener('click', async () => {
        const ok = await ui.confirmDialog({ title: '下架信息', message: '下架后信息将不再出现在列表与搜索结果中，可随时重新发布。', danger: true, okText: '确认下架' });
        if (!ok) return;
        try {
          await service.closeListing(listing.id, '发布方下架');
          ui.toast('已下架', 'ok');
          ctx.nav('#/me');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });
      root.querySelector('#btn-advance')?.addEventListener('click', async () => {
        const note = await ui.promptDialog({ title: '推进项目流程', label: '本步骤说明 / 备注（选填）', multiline: true, okText: '推进到下一步' });
        if (note === null) return;
        try {
          const fd = new FormData();
          fd.append('stage', 'next');
          fd.append('note', note || '');
          const res = await service.advancePipeline(listing.id, fd);
          ui.toast(`已推进到：${res.stage?.name || '下一步'}`, 'ok');
          ctx.nav(`#/detail/${listing.id}`);
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });

      /* 新增后续 */
      root.querySelector('#btn-add-followup')?.addEventListener('click', async () => {
        if (!ctx.requireLogin()) return;

        await new Promise((resolve) => {
          ui.openSheet({
            title: '追加内容更新',
            content: `<div class="field">
                <label>文字内容</label>
                <textarea class="input" id="fu-text" rows="5" maxlength="4000" placeholder="补充说明、进展、变更事项等"></textarea>
              </div>
              <div class="field">
                <label>导入文件 / 图片（可多选）</label>
                <input type="file" id="fu-files" multiple accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.dwg,.dxf,.dwf,.dgn">
                <div class="tiny dim mt6">支持图片、PDF、Word、Excel、PPT、CAD 等，单个不超过 50MB</div>
              </div>
              <button class="btn btn-primary btn-block mt12" id="fu-submit">发布更新</button>`,
            onMount(sheet, close) {
              const btn = sheet.querySelector('#fu-submit');
              btn.addEventListener('click', async () => {
                const text = (sheet.querySelector('#fu-text').value || '').trim();
                const files = [...(sheet.querySelector('#fu-files').files || [])];
                if (!text && !files.length) return ui.toast('请填写文字或选择文件', 'err');
                btn.disabled = true;
                btn.textContent = '上传中…';
                try {
                  const fd = new FormData();
                  fd.append('text', text);
                  for (const f of files) fd.append('file', f, f.name);
                  await service.addFollowUp(listing.id, fd);
                  ui.toast('已发布更新', 'ok');
                  close();
                  ctx.nav(`#/detail/${listing.id}`, { replace: true });
                  resolve();
                } catch (err) {
                  ui.toast(err.message || '发布失败', 'err');
                  btn.disabled = false;
                  btn.textContent = '发布更新';
                }
              });
            },
          });
        });
      });

      /* ---------------- 案例参考 + 自动配图 ---------------- */
      root.querySelector('#file-unlock')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const pwd = root.querySelector('#file-pwd')?.value || '';
        if (!pwd) return ui.toast('请输入查看密码', 'err');
        btn.disabled = true;
        btn.textContent = '验证中…';
        try {
          const r = await service.unlockFiles(listing.id, pwd);
          ListingFileTokens.set(listing.id, r.token);
          const mins = Math.round(Number(r.ttlHours || 0) * 60);
          ui.toast(`密码正确，${r.ttlHours} 小时内可查看`, 'ok');
          void mins;
          // 重新渲染详情页，让附件区切换成可查看状态
          ctx.refresh ? ctx.refresh() : window.location.reload();
        } catch (err) {
          ui.toast(err.message || '密码不正确', 'err');
          btn.disabled = false;
          btn.textContent = '查看';
        }
      });

      // 倒计时：让用户知道令牌什么时候过期
      const cd = root.querySelector('#file-countdown');
      if (cd && fileSecretOn) {
        const tick = () => {
          const t = ListingFileTokens.get(listing.id);
          if (!t) { cd.textContent = ''; return; }
          const exp = Number(String(t).split('.')[0]);
          const ms = exp - Date.now();
          if (ms <= 0) { cd.textContent = '（已过期，请重新输入密码）'; return; }
          const h = Math.floor(ms / 3600000);
          const m = Math.floor((ms % 3600000) / 60000);
          cd.textContent = h > 0 ? `剩余 ${h} 小时 ${m} 分` : `剩余 ${m} 分钟`;
        };
        tick();
        const timer = setInterval(tick, 30000);
        // 页面切走时清掉定时器，避免堆积
        window.addEventListener('hashchange', () => clearInterval(timer), { once: true });
      }

      root.querySelector('#btn-refresh-cases')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = '正在检索…';
        try {
          await service.refreshCases(listing.id);
          ui.toast('已重新检索', 'ok');
          ctx.nav(`#/detail/${listing.id}`);
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '🔄 重新检索';
          ui.toast(err.message, 'err');
        }
      });

      root.querySelector('#btn-gen-cover')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = '正在生成配图…';
        try {
          await applyAutoCover(listing.id, listing);
          ui.toast('项目配图已生成并设为封面', 'ok');
          ctx.nav(`#/detail/${listing.id}`);
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '🎨 生成项目配图';
          ui.toast(err.message, 'err');
        }
      });

      // 发布方且当前没有封面图时，给一个明显的生成入口
      root.querySelector('#btn-gen-cover-from-hero')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = '正在生成配图…';
        try {
          await applyAutoCover(listing.id, listing);
          ui.toast('项目配图已生成', 'ok');
          ctx.nav(`#/detail/${listing.id}`);
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '🎨 自动生成配图';
          ui.toast(err.message, 'err');
        }
      });

      /* ---------------- 当前环节操作面板 ---------------- */
      if (listing.category === 'project' && currentStage) {
        const reload = () => ctx.nav(`#/detail/${listing.id}`);

        const printDoc = (doc) => {
          const w = window.open('', '_blank');
          if (!w) return ui.toast('请允许弹出窗口后再打印', 'err');
          const e = ui.esc;
          const rows = (doc.sections || []).map((s) => `
            <h3>${e(s.heading)}</h3>
            ${(s.rows || []).map((r) => `<div class="row"><b>${e(r[0])}</b>：${e(r[1])}</div>`).join('')}
            ${(s.bullets || []).map((b) => `<div class="row">· ${e(b)}</div>`).join('')}
            ${(s.paragraphs || []).map((p) => `<p>${e(p)}</p>`).join('')}`).join('');
          w.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${e(doc.title)}</title>
<style>
body{font-family:-apple-system,"Microsoft YaHei",sans-serif;padding:48px;color:#111;line-height:1.9;max-width:760px;margin:0 auto}
h2{text-align:center;letter-spacing:8px;font-size:24px;margin:0 0 4px}
.sub{text-align:center;color:#666;margin-bottom:24px}
.meta{border:1px solid #ddd;border-radius:8px;padding:12px 16px;margin-bottom:20px;font-size:14px}
h3{font-size:16px;margin:22px 0 8px}
.row,p{font-size:14px;margin:4px 0}
.foot{margin-top:28px;color:#888;font-size:12px;border-top:1px solid #eee;padding-top:12px}
@media print{body{padding:0}}
</style></head><body>
<h2>${e(doc.title)}</h2>
<div class="sub">${e(doc.subtitle || '')}</div>
<div class="meta">${(doc.meta || []).map((m) => `<div><b>${e(m.label)}</b>：${e(m.value)}</div>`).join('')}</div>
${(doc.body || []).map((p) => `<p>${e(p)}</p>`).join('')}
${rows}
<div class="foot">${e(doc.footer || '')}</div>
<script>setTimeout(function(){window.print()},350)<\/script>
</body></html>`);
          w.document.close();
        };

        const showDocSheet = (doc) => {
          ui.openSheet({
            title: doc.title,
            content: `<div class="doc-view">
              <h2 class="doc-h2">${ui.esc(doc.title)}</h2>
              <div class="doc-sub">${ui.esc(doc.subtitle || '')}</div>
              <div class="doc-meta">${(doc.meta || []).map((m) => `<div><b>${ui.esc(m.label)}</b>：${ui.esc(m.value)}</div>`).join('')}</div>
              ${(doc.body || []).map((p) => `<p>${ui.esc(p)}</p>`).join('')}
              ${(doc.sections || []).map((s) => `
                <h3 class="doc-h3">${ui.esc(s.heading)}</h3>
                ${(s.rows || []).map((r) => `<div class="doc-row"><b>${ui.esc(r[0])}</b>：${ui.esc(r[1])}</div>`).join('')}
                ${(s.bullets || []).map((b) => `<div class="doc-row">· ${ui.esc(b)}</div>`).join('')}
                ${(s.paragraphs || []).map((p) => `<p>${ui.esc(p)}</p>`).join('')}`).join('')}
              <div class="doc-foot">${ui.esc(doc.footer || '')}</div>
            </div>
            <div class="row gap8 mt12">
              <button class="btn btn-primary grow" id="doc-copy">复制文案</button>
              <button class="btn grow" id="doc-print">打印 / 存 PDF</button>
            </div>
            <div class="tiny dim mt8">复制后可直接粘贴到微信发给对方；打印时选「另存为 PDF」即可归档。</div>`,
            onMount(sheet) {
              sheet.querySelector('#doc-copy').addEventListener('click', async () => {
                const ok = await ui.copyText(doc.plain);
                ui.toast(ok ? '文案已复制' : '复制失败', ok ? 'ok' : 'err');
              });
              sheet.querySelector('#doc-print').addEventListener('click', () => printDoc(doc));
            },
          });
        };

        const openDoc = async (kind) => {
          const query = {};
          if (kind === 'invitation') {
            const to = await ui.promptDialog({ title: '生成邀请函', label: '收件单位 / 联系人', placeholder: '如 山东电力建设集团 李经理', okText: '下一步' });
            if (to === null || to === undefined) return;
            const date = await ui.promptDialog({ title: '洽谈时间', label: '时间（选填）', placeholder: '如 2026-11-01 14:00', okText: '下一步' });
            if (date === null || date === undefined) return;
            const place = await ui.promptDialog({ title: '洽谈地点', label: '地点（选填）', placeholder: '如 山东省东营市广饶县项目现场', okText: '下一步' });
            if (place === null || place === undefined) return;
            const agenda = await ui.promptDialog({ title: '洽谈议题', label: '议题（选填）', multiline: true, okText: '生成' });
            Object.assign(query, { to: to || '', date: date || '', place: place || '', agenda: agenda || '' });
          }
          ui.showLoading('生成中…');
          try {
            const res = await service.document(listing.id, kind, query);
            ui.hideLoading();
            showDocSheet(res.doc);
          } catch (err) {
            ui.hideLoading();
            ui.toast(err.message, 'err');
          }
        };

        openQualificationForm = () => {
          const reqs = (proj.qualifications || []);
          const mine = qual?.mine;
          const rows = reqs.length ? reqs : [{ name: '', level: '', required: true }];
          const levels = ctx.state.taxonomy?.qualificationLevels || ['不要求'];
          ui.openSheet({
            title: '上传企业资质',
            content: `<div class="tiny dim mb12">按发布方的要求逐项填写并上传证书扫描件。提交后 AI 会先核对一遍，再由发布方确认。</div>
              ${rows.map((q, i) => `<div class="qual-upload-row" data-i="${i}">
                <div class="row between mb4">
                  <span class="small strong">${ui.esc(q.name || '自定义资质')}</span>
                  ${q.required ? '<span class="badge danger">必需</span>' : '<span class="badge gray">加分</span>'}
                </div>
                <input class="input" data-q-name value="${ui.esc(q.name || '')}" placeholder="资质名称" ${q.name ? 'readonly' : ''}>
                <div class="row gap8 mt4">
                  <select class="select" data-q-level>${levels.map((l) => `<option ${q.level === l ? 'selected' : ''}>${ui.esc(l)}</option>`).join('')}</select>
                  <input class="input" data-q-note placeholder="证书编号 / 备注（选填）">
                </div>
                <input type="file" class="input mt4" data-q-file multiple>
              </div>`).join('')}
              <div class="field mt12"><label>补充说明（选填）</label><textarea class="input" id="q-note" rows="2" placeholder="如：某证书正在办理中"></textarea></div>
              <button class="btn btn-primary btn-block" id="q-submit">提交并送 AI 审核</button>`,
            onMount(sheet, close) {
              sheet.querySelector('#q-submit').addEventListener('click', async (e) => {
                const btn = e.currentTarget;
                const rowEls = [...sheet.querySelectorAll('.qual-upload-row')];
                const items = [];
                const fileList = [];
                const itemIndexes = [];
                rowEls.forEach((row, i) => {
                  const name = row.querySelector('[data-q-name]').value.trim();
                  if (!name) return;
                  const idx = items.length;
                  items.push({
                    name,
                    level: row.querySelector('[data-q-level]').value,
                    note: row.querySelector('[data-q-note]').value.trim(),
                    fileIds: [],
                  });
                  for (const f of (row.querySelector('[data-q-file]').files || [])) {
                    fileList.push(f);
                    itemIndexes.push(idx);
                  }
                });
                if (!items.length) return ui.toast('请至少填写一项资质名称', 'err');

                btn.disabled = true;
                btn.textContent = '提交中…';
                try {
                  const fd = new FormData();
                  fd.append('items', JSON.stringify(items));
                  fd.append('itemIndexes', JSON.stringify(itemIndexes));
                  fd.append('note', sheet.querySelector('#q-note').value.trim());
                  for (const f of fileList) fd.append('file', f, f.name);
                  const res = await service.submitListingQualification(listing.id, fd);
                  close();
                  const rev = res.aiReview || {};
                  ui.toast(rev.pass ? `AI 初审通过（${rev.score} 分），等待发布方确认` : `已提交，AI 初审发现 ${(rev.missing || []).length} 项缺项`, rev.pass ? 'ok' : '');
                  reload();
                } catch (err) {
                  btn.disabled = false;
                  btn.textContent = '提交并送 AI 审核';
                  ui.toast(err.message, 'err');
                }
              });
            },
          });
          void mine;
        };

        const decideQual = async (userId, agree) => {
          let note = '';
          if (!agree) {
            note = await ui.promptDialog({ title: '驳回资质', label: '说明原因（会通知对方）', multiline: true, okText: '确认驳回' });
            if (note === null || note === undefined) return;
          } else {
            const ok = await ui.confirmDialog({ title: '确认资质通过？', message: '通过后对方可进入下一环节。', okText: '确认通过' });
            if (!ok) return;
          }
          try {
            await service.reviewListingQualification(listing.id, { userId, agree, note: note || '' });
            ui.toast(agree ? '已确认通过' : '已驳回', 'ok');
            reload();
          } catch (err) {
            ui.toast(err.message, 'err');
          }
        };

        root.querySelector('#btn-stage-advance')?.addEventListener('click', async () => {
          const ok = await ui.confirmDialog({
            title: `完成「${currentStage.name}」`,
            message: '确认后项目将进入下一环节。',
            okText: '进入下一步',
          });
          if (!ok) return;
          ui.showLoading('推进中…');
          try {
            const fd = api.form({ stage: 'next', note: '' });
            await service.advancePipeline(listing.id, fd);
            ui.hideLoading();
            ui.toast('已进入下一环节', 'ok');
            reload();
          } catch (err) {
            ui.hideLoading();
            ui.toast(err.message, 'err');
          }
        });

        root.querySelector('#btn-stage-share')?.addEventListener('click', () => root.querySelector('#btn-share')?.click());
        root.querySelector('#btn-stage-chat')?.addEventListener('click', () => root.querySelector('#btn-chat')?.click());
        root.querySelector('#btn-stage-meeting')?.addEventListener('click', () => root.querySelector('#btn-meeting')?.click());
        root.querySelector('#btn-stage-upload')?.addEventListener('click', () => root.querySelector('#btn-share')?.scrollIntoView({ block: 'center' }));

        root.querySelector('#btn-qual-submit')?.addEventListener('click', () => {
          if (!ctx.requireLogin()) return;
          openQualificationForm();
        });
        root.querySelectorAll('[data-qual-approve]').forEach((b) => {
          b.addEventListener('click', () => decideQual(b.dataset.qualApprove, true));
        });
        root.querySelectorAll('[data-qual-reject]').forEach((b) => {
          b.addEventListener('click', () => decideQual(b.dataset.qualReject, false));
        });
        for (const kind of ['invitation', 'brokerage', 'contract']) {
          root.querySelector(`#btn-doc-${kind}`)?.addEventListener('click', () => openDoc(kind));
        }
      }

      /* 留言 */
      let replyTo = '';
      root.querySelector('#comment-list')?.addEventListener('click', async (e) => {
        const replyEl = e.target.closest('[data-reply]');
        if (replyEl) {
          replyTo = replyEl.dataset.reply;
          const input = root.querySelector('#comment-input');
          input.focus();
          input.placeholder = `回复 ${replyEl.dataset.name}：`;
          return;
        }
        const delEl = e.target.closest('[data-del]');
        if (delEl) {
          const ok = await ui.confirmDialog({ title: '删除留言', message: '删除后无法恢复。', danger: true });
          if (!ok) return;
          try {
            await service.deleteComment(delEl.dataset.del);
            ui.toast('已删除', 'ok');
            ctx.nav(`#/detail/${listing.id}`);
          } catch (err) {
            ui.toast(err.message, 'err');
          }
        }
      });

      /* ---------------- 留言附件：先上传，提交时只传 id ---------------- */
      const commentFileIds = [];
      const cfChips = () => root.querySelector('#comment-files');
      const paintCf = () => {
        const box = cfChips();
        if (!box) return;
        box.innerHTML = commentFileIds
          .map(
            (f, i) => `<span class="cf-chip">📎 ${ui.esc(f.name || '附件')}
              <a href="javascript:;" data-cf-del="${i}" title="移除">✕</a></span>`,
          )
          .join('');
      };
      cfChips()?.addEventListener('click', (ev) => {
        const del = ev.target.closest('[data-cf-del]');
        if (!del) return;
        commentFileIds.splice(Number(del.dataset.cfDel), 1);
        paintCf();
      });

      root.querySelector('#comment-attach')?.addEventListener('click', () => {
        if (!ctx.requireLogin()) return;
        root.querySelector('#comment-file')?.click();
      });

      /**
       * 处理一批文件：文本类直接把文字填进留言框，其余作为附件。
       * 选择文件与拖入共用这一套逻辑。
       */
      const uploadCommentFiles = async (picked) => {
        const list = [...picked];
        if (!list.length) return;
        if (commentFileIds.length + list.length > 6) {
          ui.toast('一条留言最多 6 个附件', 'err');
          return;
        }
        const ta = root.querySelector('#comment-input');
        ui.showLoading('处理附件…');
        try {
          let filledText = 0;
          for (const f of list) {
            const rec = await api.uploadFile(f);
            // /api/files 返回 { files: [...] }，兼容单文件写法
            const file = rec?.files?.[0] || rec?.file || rec;
            if (!file || !file.id) continue;

            /*
             * 文本类（txt/md/docx/pdf 等）服务端会抽出文字：
             * 直接填进留言框比挂个附件更有用 —— 用户拖进来的多半是「这段话帮我看看」。
             */
            const extracted = String(file.text || '').trim();
            const isTexty = file.kind === 'text' || (extracted && extracted.length >= 10);
            if (isTexty && extracted) {
              const piece = extracted.slice(0, 1200);
              if (!ta.value.trim()) ta.value = piece;
              else ta.value = `${ta.value.trim()}\n\n${piece}`;
              filledText += 1;
              continue;
            }
            commentFileIds.push({ id: file.id, name: file.name || f.name });
          }
          paintCf();
          if (filledText) ui.toast(`${filledText} 个文本文件的文字已填进留言框`, 'ok');
          else ui.toast('附件已上传，发表留言时会自动归入项目文件', 'ok');
        } catch (err) {
          ui.toast(err.message || '上传失败', 'err');
        } finally {
          ui.hideLoading();
        }
      };

      root.querySelector('#comment-file')?.addEventListener('change', async (ev) => {
        const picked = [...(ev.target.files || [])];
        ev.target.value = '';
        await uploadCommentFiles(picked);
      });

      /* ---------------- 拖入：文字填空、文件上传 ---------------- */
      const form = root.querySelector('#comment-form');
      const dropHint = root.querySelector('#comment-drop');
      if (form) {
        let depth = 0;
        form.addEventListener('dragenter', (ev) => {
          ev.preventDefault();
          depth += 1;
          form.classList.add('drop-active');
          dropHint?.classList.add('show');
        });
        form.addEventListener('dragover', (ev) => {
          ev.preventDefault();
          if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
        });
        form.addEventListener('dragleave', (ev) => {
          ev.preventDefault();
          depth = Math.max(0, depth - 1);
          if (!depth) {
            form.classList.remove('drop-active');
            dropHint?.classList.remove('show');
          }
        });
        form.addEventListener('drop', async (ev) => {
          ev.preventDefault();
          depth = 0;
          form.classList.remove('drop-active');
          dropHint?.classList.remove('show');

          if (!ctx.requireLogin()) return;

          const dt = ev.dataTransfer;
          if (!dt) return;
          const droppedFiles = [...(dt.files || [])];
          if (droppedFiles.length) {
            await uploadCommentFiles(droppedFiles);
            return;
          }
          // 拖进来的是文字/链接
          const text = (dt.getData('text/plain') || dt.getData('text/uri-list') || '').trim();
          if (text) {
            const ta = root.querySelector('#comment-input');
            const cur = ta.value;
            ta.value = cur && !cur.endsWith('\n') ? `${cur}\n${text}` : cur + text;
            ta.focus();
            ui.toast('文字已填入留言框', 'ok');
          }
        });
      }

      root.querySelector('#comment-submit')?.addEventListener('click', async () => {
        if (!ctx.requireLogin()) return;
        const input = root.querySelector('#comment-input');
        const content = input.value.trim();
        if (!content && !commentFileIds.length) return ui.toast('请先输入留言内容或上传附件', 'err');
        const aiReply = root.querySelector('#comment-ai').checked;
        const btn = root.querySelector('#comment-submit');
        btn.disabled = true;
        btn.textContent = '发送中…';
        try {
          const fd = new FormData();
          fd.append('content', content);
          fd.append('parentId', replyTo);
          fd.append('aiReply', aiReply ? '1' : '0');
          if (commentFileIds.length) fd.append('fileIds', JSON.stringify(commentFileIds.map((f) => f.id)));
          const res = await service.addComment(listing.id, fd);
          input.value = '';
          replyTo = '';
          input.placeholder = '想问点什么？例如：对承接方有什么资质要求？';
          const list = root.querySelector('#comment-list');
          if (list.querySelector('.empty')) list.innerHTML = '';
          list.insertAdjacentHTML('beforeend', commentHtml({ ...res.comment, mine: true }, {}) );
          if (res.aiComment) {
            setTimeout(() => {
              list.insertAdjacentHTML('beforeend', commentHtml({ ...res.aiComment, mine: false, replies: [] }));
              root.querySelector('#comment-list').lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 400);
          }
          const attachedN = Number(res.attached || 0);
          commentFileIds.length = 0;
          paintCf();
          ui.toast(
            attachedN
              ? `已发表，${attachedN} 个附件已归入项目文件`
              : aiReply
                ? '已发表，AI 助理正在回复…'
                : '已发表',
            'ok',
          );
        } catch (err) {
          ui.toast(err.message, 'err');
        } finally {
          btn.disabled = false;
          btn.textContent = '发表留言';
        }
      });

      /* 微信内自动配置分享 */
      try { setupWechatShare(listing); } catch { /* ignore */ }
    },
  };
}

/* ================================================================== */
/* 项目案例                                                            */
/* ================================================================== */
export async function renderCases(ctx, query) {
  const cases = await service.cases().catch(() => []);
  const cat = query.category || '';
  const list = cat ? cases.filter((c) => c.category === cat) : cases;

  const html = `<div class="page">
    <div class="card card-pad">
      <div class="strong mb8">🏆 真实成交案例（已脱敏）</div>
      <div class="small muted">以下案例来自平台在新能源、算力、机器人、无人机、房产、制造业等领域的真实对接，展示了从发布到签约的完整链路。</div>
    </div>
    <div class="chips scroll mt12 mb12">
      <a class="chip ${!cat ? 'active' : ''}" href="#/cases">全部</a>
      <a class="chip ${cat === 'project' ? 'active' : ''}" href="#/cases?category=project">项目</a>
      <a class="chip ${cat === 'event' ? 'active' : ''}" href="#/cases?category=event">活动</a>
      <a class="chip ${cat === 'trade' ? 'active' : ''}" href="#/cases?category=trade">贸易</a>
    </div>
    <div class="list-grid">
      ${list.map((c) => `<div class="card card-pad">
        <div class="row gap6 mb8" style="flex-wrap:wrap">
          <span class="badge">${ui.esc(categoryName(c.category))}</span>
          <span class="badge gray">${ui.esc(c.industry || '')}</span>
          <span class="badge gray">📍${ui.esc(c.city || '')}</span>
          ${c.amount ? `<span class="badge accent">${ui.esc(c.amount)}</span>` : ''}
        </div>
        <div class="strong" style="font-size:16px">${ui.esc(c.title)}</div>
        <div class="small muted mt8">${ui.esc(c.subtitle || '')}</div>
        <div class="card card-pad mt12" style="background:var(--brand-050);border:none">
          <div class="tiny" style="color:var(--brand-600)">💡 ${ui.esc(c.highlight || '')}</div>
        </div>
        <div class="small muted mt8">🔗 成交路径：${ui.esc(c.result || '')}</div>
        <div class="chips mt8">${(c.tags || []).map((t) => `<span class="chip soft">${ui.esc(t)}</span>`).join('')}</div>
      </div>`).join('') || ui.emptyState('🏆', '暂无案例')}
    </div>
  </div>`;

  return { title: '项目案例', content: html, showBack: true, noTab: false };
}

/* ================================================================== */
/* 用户主页                                                            */
/* ================================================================== */
export async function renderUser(ctx, params) {
  const { user } = await service.user(params.id);
  const isSelf = ctx.state.user?.id === user.id;

  const html = `<div class="page">
    <div class="card card-pad">
      <div class="row gap12">
        ${ui.avatarHtml(user, 'lg')}
        <div class="grow">
          <div class="strong" style="font-size:17px">${ui.esc(user.nickname)} ${user.verified ? '<span class="badge ok">已认证</span>' : ''}</div>
          <div class="small muted">${ui.esc([user.company, user.profession].filter(Boolean).join(' · ') || '未填写')}</div>
          <div class="row gap6 mt8" style="flex-wrap:wrap">
            ${user.industry ? `<span class="badge gray">${ui.esc(user.industry)}</span>` : ''}
            ${user.city ? `<span class="badge gray">📍${ui.esc(user.city)}</span>` : ''}
            <span class="badge">${user.followers || 0} 粉丝</span>
          </div>
        </div>
      </div>
      ${user.bio ? `<div class="small muted mt12">${ui.esc(user.bio)}</div>` : ''}
      ${user.contact ? `<div class="small mt8" style="color:var(--text-2)">
        ${user.contact.phone ? `<div>📞 ${ui.esc(user.contact.phone)}</div>` : ''}
        ${user.contact.wechat ? `<div>💬 微信 ${ui.esc(user.contact.wechat)}</div>` : ''}
        ${user.contact.email ? `<div>✉️ ${ui.esc(user.contact.email)}</div>` : ''}
      </div>` : ''}
      <div class="row gap8 mt12">
        ${!isSelf ? `<button class="btn btn-primary grow" id="btn-follow-user">${user.following ? '已关注' : '关注'}</button>` : ''}
        ${!isSelf ? `<button class="btn grow" id="btn-message">发消息</button>` : `<button class="btn btn-primary grow" onclick="location.hash='#/profile'">编辑资料</button>`}
      </div>
    </div>

    ${(user.cards || []).length ? `<div class="card card-pad mt12">
      <div class="strong mb8">💼 名片与企业介绍</div>
      <div class="row wrap gap8">${(user.cards || []).map((c) => `<a href="${ui.esc(ui.safeUrl(c.url))}" target="_blank" rel="noopener" class="small">${ui.esc(c.name)}</a>`).join('')}</div>
    </div>` : ''}

    ${(user.companyDeck || []).length ? `<div class="card card-pad mt12">
      <div class="strong mb8">📊 企业介绍资料</div>
      ${(user.companyDeck || []).map((d) => `<a href="${ui.esc(ui.safeUrl(d.url))}" target="_blank" rel="noopener" class="file-card mb8">
        <div class="fico">${ui.KIND_ICON[d.kind] || '📎'}</div>
        <div class="grow"><div class="fname ellipsis">${ui.esc(d.name)}</div><div class="fmeta">${ui.esc(ui.KIND_LABEL[d.kind] || '')}</div></div>
      </a>`).join('')}
    </div>` : ''}

    ${user.qualification ? `<div class="card card-pad mt12">
      <div class="strong mb8">🛡️ 企业资质认证</div>
      <div class="small muted">
        <div>企业名称：${ui.esc(user.qualification.companyName || '—')}</div>
        <div>状态：<span class="badge ${user.qualification.status === 'approved' ? 'ok' : user.qualification.status === 'rejected' ? 'danger' : 'warn'}">${user.qualification.status === 'approved' ? '已认证' : user.qualification.status === 'rejected' ? '未通过' : '审核中'}</span></div>
        ${(user.qualification.types || []).length ? `<div class="mt8">${user.qualification.types.map((t) => `<span class="chip soft">${ui.esc(t)}</span>`).join('')}</div>` : ''}
      </div>
    </div>` : ''}

    <div class="section-head mt16"><h2>他的发布（${(user.listings || []).length}）</h2></div>
    <div class="card list-grid" style="overflow:hidden">
      ${(user.listings || []).length ? user.listings.map(itemHtml).join('') : ui.emptyState('📭', '还没有公开的信息')}
    </div>
  </div>`;

  return {
    title: user.nickname,
    content: html,
    showBack: true,
    noTab: false,
    activeTab: 'me',
    async mount(root) {
      root.querySelector('#btn-follow-user')?.addEventListener('click', async (e) => {
        if (!ctx.requireLogin()) return;
        const btn = e.currentTarget;
        const on = btn.textContent.includes('已关注');
        try {
          if (on) await service.unfollow('user', user.id);
          else await service.follow('user', user.id, { name: user.nickname });
          btn.textContent = on ? '关注' : '已关注';
          ui.toast(on ? '已取消关注' : '关注成功', 'ok');
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });
      root.querySelector('#btn-message')?.addEventListener('click', async () => {
        if (!ctx.requireLogin()) return;
        try {
          const res = await service.createRoom({ type: 'direct', name: user.nickname, targetId: `direct:${[ctx.state.user.id, user.id].sort().join(':')}`, memberIds: [user.id] });
          ctx.nav(`#/chat/${res.room.id}`);
        } catch (err) {
          ui.toast(err.message, 'err');
        }
      });
    },
  };
}


/* ================================================================== */
/* 单条信息 → 公众号图文 / 视频号文案                                    */
/* ================================================================== */

/**
 * 公众号图文弹层
 *
 * 微信的限制决定了这里的形态：
 *   · 正文外链不可点 → 只能靠「阅读原文」一个出口，所以让它可编辑
 *   · 发表必须人去后台点 → 这里只做「建草稿」
 */
function showMpArticleSheet(art, listing, isAdmin) {
  const tLen = art.stats?.titleLen ?? String(art.title || '').length;
  const dLen = art.stats?.digestLen ?? String(art.digest || '').length;

  const content = `
    <div class="tiny dim" style="line-height:1.7;margin-bottom:12px">
      正文只保留微信支持的内联样式；站外链接会被微信去掉 href，
      所以唯一的跳转出口是下面的「阅读原文」，一篇只能一个。
    </div>

    <div class="strong mb4">标题 <span class="tiny ${tLen > 64 ? 'red' : 'dim'}">${tLen}/64</span></div>
    <div class="card card-pad mb12" style="font-size:15px;line-height:1.6">${ui.esc(art.title)}</div>

    <div class="strong mb4">摘要 <span class="tiny ${dLen > 120 ? 'red' : 'dim'}">${dLen}/120</span></div>
    <div class="card card-pad mb12 tiny" style="line-height:1.7;color:#555">${ui.esc(art.digest || '（无摘要，微信会自动截取正文开头）')}</div>

    <div class="strong mb4">阅读原文链接</div>
    <input class="input mb12" id="mpa-readmore" type="url" style="width:100%;box-sizing:border-box"
      value="${ui.esc(art.content_source_url || '')}">
    <div class="tiny dim" style="margin-top:-6px;margin-bottom:12px;line-height:1.6">
      默认指向这条信息的详情页。想指向别的页面就改这里。
    </div>

    <div class="strong mb4">正文预览</div>
    <div id="mpa-preview" style="border:1px solid #ececec;border-radius:10px;padding:14px;max-height:340px;overflow:auto;background:#fff"></div>

    <div class="btn-group mt16">
      <button class="btn grow" id="mpa-copy-html" type="button">复制正文</button>
      <button class="btn grow" id="mpa-copy-meta" type="button">复制标题摘要</button>
    </div>
    ${
      isAdmin
        ? `<button class="btn btn-primary btn-block mt10" id="mpa-push" type="button">📤 推送到公众号草稿箱</button>
           <div class="tiny dim center mt6" style="line-height:1.6">
             只建草稿，不会群发。发表要你去公众号后台点（订阅号一天只能群发 1 次）
           </div>`
        : `<div class="tiny dim center mt10" style="line-height:1.6">
             推送到公众号需要管理员权限。可以先用「复制正文」粘到公众号编辑器。
           </div>`
    }
  `;

  ui.openSheet({
    title: '公众号图文',
    content,
    onMount(sheet, close) {
      // 预览：用 iframe srcdoc 隔离样式，避免污染页面
      const box = sheet.querySelector('#mpa-preview');
      if (box) {
        const iframe = document.createElement('iframe');
        iframe.setAttribute('sandbox', '');
        iframe.style.cssText = 'width:100%;border:0;height:320px;display:block';
        iframe.srcdoc = `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;padding:12px;font-family:-apple-system,"PingFang SC",sans-serif}</style>
</head><body>${art.html || ''}</body></html>`;
        box.appendChild(iframe);
      }

      const readMoreEl = sheet.querySelector('#mpa-readmore');

      sheet.querySelector('#mpa-copy-html')?.addEventListener('click', async () => {
        const ok = await ui.copyText(art.html || '');
        ui.toast(ok ? '正文 HTML 已复制，去公众号编辑器粘贴' : '复制失败', ok ? 'ok' : 'err');
      });

      sheet.querySelector('#mpa-copy-meta')?.addEventListener('click', async () => {
        const text = `标题：${art.title}\n摘要：${art.digest || ''}`;
        const ok = await ui.copyText(text);
        ui.toast(ok ? '标题和摘要已复制' : '复制失败', ok ? 'ok' : 'err');
      });

      sheet.querySelector('#mpa-push')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const okGo = await ui.confirmDialog({
          title: '推送到公众号草稿箱',
          message: `会把「${art.title}」推到草稿箱（不会直接群发）。继续？`,
          okText: '推送',
        });
        if (!okGo) return;
        const old = btn.textContent;
        btn.disabled = true;
        btn.textContent = '推送中，约 10~30 秒…';
        try {
          const r = await service.mpListingPush(listing.id, {
            readMore: String(readMoreEl?.value || '').trim(),
          });
          const d = r?.data || r;
          ui.toast('已进草稿箱，去公众号后台预览发表', 'ok');
          btn.textContent = '✅ 已在草稿箱';
          if (d?.mediaId) console.log('[mp] media_id', d.mediaId);
        } catch (err) {
          ui.toast(err.message || '推送失败', 'err');
          btn.textContent = old;
          btn.disabled = false;
        }
      });
    },
  });
}

/**
 * 视频号文案弹层
 *
 * 视频号**没有对外发布 API**（2026 年现状）：官方只开放了小店电商类接口，
 * 发布视频必须走「视频号助手」网页或微信 App 手动上传。
 * 所以这里不做假承诺，只把人力成本降到最低：视频下载 + 文案一键复制 + 步骤提示。
 */
export function showWxCaptionSheet(cap, listing) {
  const hasVideo = Boolean(cap.hasVideo);

  const content = `
    <div class="tiny dim" style="line-height:1.7;margin-bottom:12px">
      视频号没有开放发布接口，视频要你手动上传到「视频号助手」或微信里。
      这里把视频和文案都准备好，你复制粘贴即可。
    </div>

    ${
      hasVideo
        ? `<video src="${ui.esc(cap.videoUrl)}" controls playsinline
             style="width:100%;max-height:280px;border-radius:10px;background:#000;margin-bottom:12px"></video>
           <div class="btn-group">
             <a class="btn grow" href="${ui.esc(cap.videoUrl)}" download="小鱼来了-${ui.esc(String(listing.id))}.mp4">⬇️ 下载视频</a>
             <button class="btn grow" id="wxc-copy" type="button">📋 复制文案</button>
           </div>`
        : `<div class="card card-pad mb12" style="line-height:1.7">
             <div class="strong mb4">还没有视频</div>
             <div class="tiny dim">先点上方的「🎬 生成短视频」，生成后再回来下载。</div>
           </div>
           <button class="btn btn-block" id="wxc-copy" type="button">📋 只复制文案</button>`
    }

    <div class="strong mt16 mb4">视频号标题 <span class="tiny ${cap.titleLen > 40 ? 'red' : 'dim'}">${cap.titleLen}/40</span></div>
    <div class="card card-pad tiny" style="line-height:1.7;color:#333">${ui.esc(cap.title)}</div>

    <div class="strong mt12 mb4">简介</div>
    <div class="card card-pad tiny" style="line-height:1.7;color:#333">${ui.esc(cap.intro)}</div>

    <div class="strong mt12 mb4">话题标签</div>
    <div style="line-height:2">${(cap.tags || [])
      .map((t) => `<span class="tag" style="margin-right:6px">${ui.esc(t)}</span>`)
      .join('')}</div>

    <div class="strong mt16 mb4">上传步骤</div>
    <ol class="tiny dim" style="line-height:1.9;padding-left:20px;margin:0">
      <li>点上面的「下载视频」存到手机相册（电脑上就拖进手机）</li>
      <li>手机微信 →「发现」→「视频号」→ 右上角人像 →「发表视频」</li>
      <li>选刚下载的视频，粘贴上面的标题、简介、话题标签</li>
      <li>确认封面（默认取第一帧，可手动换）→ 发表</li>
    </ol>
    <div class="tiny dim mt10" style="line-height:1.6">
      电脑上也可用 <b>channels.weixin.qq.com</b>（视频号助手）上传，支持定时发布。
    </div>
  `;

  ui.openSheet({
    title: '视频号发布',
    content,
    onMount(sheet) {
      sheet.querySelector('#wxc-copy')?.addEventListener('click', async () => {
        const ok = await ui.copyText(cap.plain || cap.title);
        ui.toast(ok ? '文案已复制，去视频号粘贴' : '复制失败', ok ? 'ok' : 'err');
      });
    },
  });
}
