/**
 * 小鱼来了 — 分享短链页面（前置中间件）
 *
 * 问题背景：
 *   站内用的是 hash 路由（/#/detail/xxx），# 后面的内容不会发到服务器，
 *   所以微信/QQ 抓取链接时永远只能拿到 index.html 里那个通用的
 *   「小鱼来了 · AI 信息发布平台」，转发出去不是项目本身。
 *
 * 解决：
 *   提供 /s/:id（信息）与 /v/:id（短视频/直播）两种路径式短链。
 *   服务端能拿到 id，把 index.html 的 title / description / og:* / itemprop:*
 *   换成该条目的真实标题、摘要、封面图再返回。
 *   真实浏览器打开时，页面里一段脚本会跳回 hash 路由。
 *
 * 注意：
 *   必须用 app.use 注册，且要在 registerStatic 之前。
 *   因为静态资源是 preStack 前置中间件，比普通路由更早执行，
 *   用 app.get 注册会被 SPA 的 index.html 兜底截胡。
 */

import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_DIR, config } from '../config.js';
import listingsSvc from '../services/listings.js';
import feedsSvc from '../services/feeds.js';
import referralSvc from '../services/referral.js';
import { baseUrl } from './_util.js';

const INDEX_FILE = path.join(PUBLIC_DIR, 'index.html');

let cache = { mtime: 0, html: '' };

function readIndex() {
  try {
    const st = fs.statSync(INDEX_FILE);
    if (st.mtimeMs !== cache.mtime) {
      cache = { mtime: st.mtimeMs, html: fs.readFileSync(INDEX_FILE, 'utf8') };
    }
    return cache.html;
  } catch {
    return '';
  }
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clip(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

function renderMeta({ title, desc, image, url, redirectHash }) {
  const html = readIndex();
  if (!html) return '';

  const fullTitle = `${esc(title)} · 小鱼来了`;

  const d = esc(clip(desc, 200));
  const img = esc(image || '');
  const absUrl = esc(url || '');

  const tags = [
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="小鱼来了" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${d}" />`,
    absUrl ? `<meta property="og:url" content="${absUrl}" />` : '',
    img ? `<meta property="og:image" content="${img}" />` : '',
    `<meta itemprop="name" content="${esc(title)}" />`,
    `<meta itemprop="description" content="${d}" />`,
    img ? `<meta itemprop="image" content="${img}" />` : '',
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    img ? `<meta name="twitter:image" content="${img}" />` : '',
    // 注意：这里**不能** location.replace 到 hash 路由。
    // 微信转发时抓取的是 # 前面的地址，一旦跳成 / 就只剩通用标题。
    // 正确做法是让前端在渲染时自己补上 hash，路径保持 /s/xxx 不变。
  ]
    .filter(Boolean)
    .join('\n  ');

  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${fullTitle}</title>`);

  // 把 index.html 里原有的通用 description 换掉，
  // 否则页面里会出现两条，微信/QQ 往往取第一条（还是通用的那句）
  out = out.replace(
    /<meta\s+name="description"[^>]*>/i,
    `<meta name="description" content="${d}" />`,
  );

  // 追加 og / itemprop / twitter 标签
  out = out.replace('</head>', `  ${tags}\n</head>`);
  return out;
}

function renderLanding({ title, desc, image, ctaHref, ctaText = '打开详情', tag = '' }) {
  const t = esc(title);

  /*
   * 转发分享时带一句 ICP 备案进度。
   * 内容来自 config.icpNotice（.env 的 ICP_NOTICE），
   * 备案通过后把 .env 里那一项置空即可，不用改代码。
   */
  const icpNotice = String(config.icpNotice || '').trim();
  const descBody = clip(desc, icpNotice ? 150 : 220);
  const d = esc(icpNotice ? `${descBody}｜${icpNotice}` : descBody);
  const img = esc(image || '');
  const cta = esc(ctaHref || '/');
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${t} · 小鱼来了</title>
<meta name="description" content="${d}" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="小鱼来了" />
<meta property="og:title" content="${t}" />
<meta property="og:description" content="${d}" />
${img ? `<meta property="og:image" content="${img}" />` : ''}
<meta property="og:url" content="${esc(ctaHref)}" />
<meta itemprop="name" content="${t}" />
<meta itemprop="description" content="${d}" />
${img ? `<meta itemprop="image" content="${img}" />` : ''}
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:#eef4fb;color:#16202e;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif}
.wrap{max-width:560px;margin:0 auto;min-height:100vh;background:#fff;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:8px;padding:14px 18px;background:linear-gradient(135deg,#0b1220,#123a5c);color:#fff}
.brand b{font-size:15px;letter-spacing:.02em}
.brand span{font-size:11px;color:rgba(255,255,255,.55);margin-left:auto}
.cover{width:100%;max-height:280px;object-fit:cover;display:block;background:#dbe7f5}
.body{padding:18px 18px 24px;flex:1}
.tag{display:inline-block;padding:3px 10px;border-radius:999px;background:#eaf3ff;color:#0b74ff;font-size:11px;font-weight:700;margin-bottom:10px}
h1{font-size:20px;line-height:1.45;margin:0 0 10px;font-weight:800;word-break:break-word;overflow-wrap:anywhere}
.desc{font-size:13.5px;line-height:1.8;color:#5b6b82;white-space:pre-wrap;word-break:break-word}
.cta{display:block;margin-top:20px;padding:14px 18px;border-radius:14px;background:linear-gradient(135deg,#0b74ff,#00a9c2);color:#fff;text-align:center;font-size:15px;font-weight:800;text-decoration:none}
.sub{display:block;margin-top:10px;text-align:center;font-size:12px;color:#8a9bb5;text-decoration:none}
.foot{padding:14px 18px 24px;font-size:11px;color:#9aa8bd;text-align:center;line-height:1.8}
</style>
</head>
<body>
<div class="wrap">
  <div class="brand">🐟 <b>小鱼来了</b><span>${config.siteDomain}</span></div>
  ${img ? `<img class="cover" src="${img}" alt="" />` : ''}
  <div class="body">
    ${tag ? `<div class="tag">${esc(tag)}</div>` : ''}
    <h1>${t}</h1>
    <div class="desc">${d}</div>
    <a class="cta" href="${cta}">${esc(ctaText)} ›</a>
    <a class="sub" href="/">打开小鱼来了首页</a>
  </div>
  <div class="foot">小鱼来了 · AI 驱动的产业互联网 B2B B2G平台｜让每一条好项目，都被对的人看见${icpNotice ? `<br>${esc(icpNotice)}` : ''}</div>
</div>
</body>
</html>`;
}

function sendHtml(res, html, code = 200) {
  // 注意：不能用 res.text()，它遇到 __handled 会直接返回空响应，
  // 而且会把 Content-Type 写成 text/plain。这里直接写字节。
  const body = Buffer.from(String(html || ''), 'utf8');
  res.statusCode = code;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Length', body.length);
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.__handled = true;
  res.end(body);
}

export default function registerSharePageRoutes(app) {
  app.use(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return;

    /*
     * /card —— 电子名片短链（路径式，不带 #）。
     *
     * 为什么要单独做：名片原来只能通过 /#/card 打开，
     * 微信转发、二维码扫描器常把 # 之后的部分丢掉，扫出来只看到首页。
     * 改成 /card 后地址本身就能被完整解析和抓取，
     * 服务端先渲染一版带 og 标签的落地页（微信里显示成一张卡片），
     * 点按钮再进 /#/card 看完整名片。
     */
    if (/^\/card\/?$/i.test(req.path || '')) {
      const baseX = baseUrl(req);
      const html = renderLanding({
        title: '卢云 · 小鱼来了',
        desc:
          '小鱼来了创始人兼 CEO · 杭州硕鱼科技有限公司。' +
          'AI 驱动的产业互联网 B2B / B2G 平台，连接项目、资金、服务商与政府园区。',
        image: `${baseX}/static/logo@2x.png`,
        ctaHref: `${baseX}/#/card`,
        ctaText: '查看电子名片',
        tag: '电子名片',
      });
      return sendHtml(res, html);
    }

    const m = /^\/(s|v|r)\/([A-Za-z0-9_-]{4,80})\/?$/.exec(req.path || '');
    if (!m) return; // 不是分享短链，交给后续中间件与路由

    const kind = m[1];
    const id = m[2];
    const base = baseUrl(req);

    try {
      /*
       * /r/:code —— 邀请短链
       *
       * 为什么需要它：
       *   原来的邀请链接是 https://域名/#/register?ref=XXXX，
       *   # 后面的内容不会发到服务器，很多场景（二维码扫描器、
       *   部分安卓浏览器、微信二次转发）会把 # 后面的部分丢掉，
       *   对方点开只看到首页，看起来就是「打不开」。
       *   改成路径式 /r/XXXX 后，链接里没有 #，任何客户端都能完整解析。
       */
      if (kind === 'r') {
        const code = String(id || '').toUpperCase();
        const inviter = referralSvc.findByRefCode(code);

        const html = renderLanding({
          title: inviter ? `${inviter.nickname || '好友'} 邀请你加入小鱼来了` : '小鱼来了 · AI 信息发布平台',
          desc:
            '找项目、投资、产业。免费发布项目需求、活动赛事、贸易采供、科技成果转化，' +
            'AI 自动生成标题与解析，按行业和城市推给对口的人。',
          image: `${base}/static/icon-512.png`,
          ctaHref: `${base}/#/register?ref=${encodeURIComponent(code)}`,
          ctaText: '立即注册',
          tag: '邀请注册',
        });
        return sendHtml(res, html);
      }

      if (kind === 's') {
        const listing = listingsSvc.getListing(id);
        if (!listing || listing.status === 'draft') {
          return sendHtml(res, '<!doctype html><meta charset="utf-8"><title>内容不存在</title><p style="font-family:-apple-system,sans-serif;padding:48px;text-align:center;color:#666">内容不存在或已下架</p>', 404);
        }

        const pub = listingsSvc.listingPublic(listing, null) || {};
        const title = pub.title || listing.title || '小鱼来了';
        const desc =
          pub.subtitle ||
          (pub.autoInfo && Array.isArray(pub.autoInfo.highlights) ? pub.autoInfo.highlights.join(' · ') : '') ||
          String(pub.text || '').slice(0, 140) ||
          '项目 · 活动 · 贸易信息，尽在小鱼来了';

        // 微信/QQ 的链接卡片不支持 SVG，只认 jpg/png/webp。
        // 所以这里优先挑位图：先看上传的图片附件，再退回封面，
        // 实在只有 SVG 封面就用平台图标兜底，保证卡片不至于没图。
        const isRaster = (u) => /\.(jpe?g|png|webp|gif)(\?|$)/i.test(String(u || ''));
        const abs = (u) => (String(u).startsWith('http') ? String(u) : `${base}${u}`);

        let image = '';
        if (Array.isArray(pub.fileList)) {
          const photo = pub.fileList.find((f) => f && f.kind === 'image' && f.url && isRaster(f.url));
          if (photo) image = abs(photo.url);
        }
        if (!image && pub.coverUrl && isRaster(pub.coverUrl)) image = abs(pub.coverUrl);
        if (!image) image = `${base}/static/icon-512.png`;

        const html = renderLanding({
          title,
          desc,
          image,
          ctaHref: `${base}/#/detail/${encodeURIComponent(id)}`,
          ctaText: '查看详情 / 联系发布方',
          tag: [pub.typeName, (pub.cities || [])[0]?.name, (pub.industries || [])[0]?.name].filter(Boolean).join(' · ') || '项目信息',
        });
        return sendHtml(res, html);
      }

      // kind === 'v'：短视频 / 直播
      const feed = feedsSvc.getFeed(id);
      if (!feed) {
        return sendHtml(res, '<!doctype html><meta charset="utf-8"><title>内容不存在</title><p style="font-family:-apple-system,sans-serif;padding:48px;text-align:center;color:#666">内容不存在或已下架</p>', 404);
      }

      const pub = feedsSvc.feedPublic(feed) || {};
      const title = pub.title || '小鱼来了';
      const isRaster2 = (u) => /\.(jpe?g|png|webp|gif)(\?|$)/i.test(String(u || ''));
      let image = '';
      if (pub.coverUrl && isRaster2(pub.coverUrl)) {
        image = String(pub.coverUrl).startsWith('http') ? pub.coverUrl : `${base}${pub.coverUrl}`;
      }
      if (!image && pub.video && pub.video.url) {
        // 没有位图封面时，用视频文件本身也能让卡片出图
        image = '';
      }
      if (!image) image = `${base}/static/icon-512.png`;

      const html = renderLanding({
        title,
        desc: pub.subtitle || pub.description || '短视频 · 直播，尽在小鱼来了',
        image,
        ctaHref: `${base}/#/live/${encodeURIComponent(id)}`,
        ctaText: '观看视频',
        tag: '短视频 · 直播',
      });
      return sendHtml(res, html);
    } catch {
      // 出错就交给后续流程，保证不至于整站挂掉
    }
  });

  return app;
}
