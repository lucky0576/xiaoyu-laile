/**
 * 小鱼来了 — 公众号封面图生成（浏览器 Canvas）
 *
 * 为什么用前端 Canvas 而不是服务端出图：
 *   服务端是零依赖 Node，没有字体光栅化能力，装 node-canvas 要编译原生模块。
 *   浏览器天生有 Canvas + 中文字体，生成 900×383 只要几毫秒，还能直接下载。
 *   而且公众号封面本来就要手动上传（素材接口需认证），前端出图正好衔接。
 *
 * 尺寸按微信规范：
 *   头条封面 900×383（2.35:1，朋友圈/会话卡片展示）
 *   次条封面 200×200（1:1，多图文列表小图）
 */
import { COMPANY } from './company.js';

const PALETTE = {
  project: { bg1: '#0b2a5b', bg2: '#1a4fa0', accent: '#4d9aff' },
  bidding: { bg1: '#06303a', bg2: '#0f6070', accent: '#22d3ee' },
  trade: { bg1: '#3d1f05', bg2: '#8a4a0c', accent: '#fbbf24' },
  event: { bg1: '#2a1454', bg2: '#5b32a8', accent: '#a78bfa' },
  tech: { bg1: '#04301c', bg2: '#0a6b3c', accent: '#4ade80' },
  subsidy: { bg1: '#4a0f2c', bg2: '#a01e5a', accent: '#f472b6' },
  bounty: { bg1: '#3d2a05', bg2: '#8a620c', accent: '#fbbf24' },
};

const CAT_LABEL = {
  project: '项目', bidding: '招投标', trade: '贸易', event: '活动',
  tech: '科技成果', subsidy: '政策补贴', bounty: '悬赏',
};

const FONT_STACK =
  '"PingFang SC","Microsoft YaHei","Hiragino Sans GB","Source Han Sans SC",sans-serif';

/* ------------------------------------------------------------------ */
/* 工具                                                                */
/* ------------------------------------------------------------------ */

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/*
 * 中文排版禁则：这些字符不能出现在行首。
 * 不处理的话会出现「项目A」/「+轮融资」这种断行——「+」孤零零跑到下一行开头，
 * 视觉上非常廉价。实测第一版封面就是这个毛病。
 */
const NO_LINE_START = '，。、；：？！）】》」』’”%％+＋-－—…·°′″/';
const NO_LINE_END = '（【《「『‘“';

/** 按宽度折行，最多 maxLines 行，超出补省略号 */
function wrapText(ctx, text, maxWidth, maxLines) {
  const chars = Array.from(String(text || ''));
  const lines = [];
  let cur = '';
  for (const ch of chars) {
    const test = cur + ch;
    if (ctx.measureText(test).width > maxWidth && cur) {
      // 禁则一：下一个字符不能做行首 → 让它溢出，留在当前行
      if (NO_LINE_START.includes(ch) && lines.length < maxLines - 1) {
        cur = test;
        continue;
      }
      // 禁则二：当前行末字符不能做行尾 → 把它挪到下一行开头
      if (NO_LINE_END.includes(cur.slice(-1))) {
        const tail = cur.slice(-1);
        lines.push(cur.slice(0, -1));
        cur = tail + ch;
      } else {
        lines.push(cur);
        cur = ch;
      }
      if (lines.length === maxLines) {
        cur = '';
        break;
      }
    } else {
      cur = test;
    }
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  if (lines.length === maxLines) {
    // 判断是否还有剩余字符没排进去
    const used = lines.join('').length;
    if (used < chars.length) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(last + '…').width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = last + '…';
    }
  }
  return lines;
}

/**
 * 两行均衡切分。
 *
 * 贪心折行的问题是最后一行常常只剩两三个字（「…项目A+」/「轮融资」），
 * 看起来像标题被截断了。但纯粹「宽度最接近」又会把词拆开（「场」/「景设备…」）。
 * 所以切分点评分考虑三件事：
 *   1. 必须在自然边界：标点后、空格后
 *   2. 尽量在常见词之前切开（项目 / 融资 / 采购 / 招标 …）
 *   3. 两行宽度尽量接近
 */
const WORD_STARTS = [
  '项目', '融资', '采购', '招标', '投标', '供应', '需求', '合作', '转让',
  '申报', '补贴', '政策', '成果', '活动', '赛事', '征集', '公示', '公告',
  '平台', '服务', '建设', '方案', '设备', '技术', '产业', '园区', '中心',
];
const SOFT_BREAK_AFTER = '｜|·、，。；：！？ /）】」』';

function balancedTwoLine(ctx, text, maxWidth) {
  const chars = Array.from(text);
  const n = chars.length;
  if (n < 6) return null;

  let best = null;
  for (let i = 2; i < n - 1; i++) {
    const a = chars.slice(0, i).join('');
    const b = chars.slice(i).join('');
    if (NO_LINE_START.includes(b[0])) continue;
    if (NO_LINE_END.includes(a[a.length - 1])) continue;
    const wa = ctx.measureText(a).width;
    const wb = ctx.measureText(b).width;
    if (wa > maxWidth || wb > maxWidth) continue;

    // 自然边界加分
    let bonus = 0;
    const prev = a[a.length - 1];
    if (SOFT_BREAK_AFTER.includes(prev)) bonus += 2.0;
    if (b.startsWith(' ')) bonus += 1.5;
    for (const w of WORD_STARTS) {
      if (b.startsWith(w)) { bonus += 1.2; break; }
    }
    // 两行均衡度（0—1）
    const balance = 1 - Math.abs(wa - wb) / Math.max(wa, wb, 1);
    const score = bonus * 2 + balance * 3;

    if (!best || score > best.score) best = { lines: [a, b], score, bonus, balance };
  }
  return best;
}

/**
 * 选最合适的字号与折行方案。
 *
 * 策略：从大字号往小试，对每个字号先尝试「两行均衡切分」，
 * 只有切不出合适两行时才退回贪心折行（最多 3 行）。
 * 这样既能保住字号，又能避免最后一行只剩几个字。
 */
function fitTitle(ctx, text, maxWidth, opts = {}) {
  const sizes = opts.sizes || [46, 42, 38, 34, 30];
  const maxLines = opts.maxLines || 3;
  const src = String(text || '');

  for (const size of sizes) {
    ctx.font = `700 ${size}px ${FONT_STACK}`;
    const two = balancedTwoLine(ctx, src, maxWidth);
    if (!two) continue;
    /*
     * 接受条件：要么切在了自然边界（标点 / 常见词之前），要么两行够均衡。
     *
     * 只看均衡度会误杀好切分：例如「…消防站运营」/「服务采购」，
     * 两行宽度 684:182 很悬殊，但「服务采购」是完整词，视觉上是对的；
     * 而贪心折行会给「…运营服」/「务采购」，把「服务」拆开，更糟。
     */
    if (two.bonus >= 1.0 || two.balance >= 0.5) {
      return { size, lines: two.lines };
    }
  }

  // 退回贪心
  for (const size of sizes) {
    ctx.font = `700 ${size}px ${FONT_STACK}`;
    const lines = wrapText(ctx, src, maxWidth, maxLines);
    if (lines.join('').length >= src.length) return { size, lines };
  }
  ctx.font = `700 ${sizes[sizes.length - 1]}px ${FONT_STACK}`;
  return { size: sizes[sizes.length - 1], lines: wrapText(ctx, src, maxWidth, maxLines) };
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

/* ------------------------------------------------------------------ */
/* 头条封面 900×383                                                    */
/* ------------------------------------------------------------------ */

export function drawHeadlineCover(canvas, article) {
  const W = 900;
  const H = 383;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const p = PALETTE[article.category] || PALETTE.project;
  const cat = article.categoryName || CAT_LABEL[article.category] || '信息';

  // 背景渐变
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, p.bg1);
  g.addColorStop(1, p.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 装饰：右上角大圆 + 左下角小圆
  ctx.save();
  ctx.globalAlpha = 0.13;
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.arc(W - 60, -70, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.08;
  ctx.beginPath();
  ctx.arc(90, H + 60, 190, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 左侧强调竖条
  ctx.fillStyle = p.accent;
  ctx.fillRect(0, 0, 7, H);

  // 类型徽章
  const badgeX = 62;
  const badgeY = 58;
  ctx.font = `600 22px ${FONT_STACK}`;
  const badgeText = cat;
  const badgeW = ctx.measureText(badgeText).width + 34;
  ctx.fillStyle = p.accent;
  roundRect(ctx, badgeX, badgeY, badgeW, 40, 8);
  ctx.fill();
  ctx.fillStyle = p.bg1;
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, badgeX + 17, badgeY + 21);

  // 标题
  const title = String(article.title || '')
    .replace(/^[^｜|]*[｜|]/, '') // 去掉「融资｜」这类前缀，标题更干净
    .trim() || article.title;

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  const maxW = W - 124;
  const fitted = fitTitle(ctx, title, maxW, { sizes: [46, 42, 38, 34, 30], maxLines: 3 });
  const lines = fitted.lines;
  const fontSize = fitted.size;
  ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
  const lineH = Math.round(fontSize * 1.42);
  const titleTop = badgeY + 40 + 34;
  lines.forEach((ln, i) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillText(ln, 62, titleTop + i * lineH);
  });

  // 底部品牌条
  const footY = H - 62;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(62, footY - 1, W - 124, 1);
  ctx.font = `500 20px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.textBaseline = 'middle';
  ctx.fillText('小鱼来了 · AI 产业信息与场景对接平台', 62, footY + 24);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `400 18px ${FONT_STACK}`;
  ctx.fillText(COMPANY.domain, W - 62, footY + 24);
  ctx.textAlign = 'left';

  return canvas;
}

/* ------------------------------------------------------------------ */
/* 次条封面 200×200                                                    */
/* ------------------------------------------------------------------ */

export function drawThumbCover(canvas, article) {
  const S = 200;
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const p = PALETTE[article.category] || PALETTE.project;
  const cat = article.categoryName || CAT_LABEL[article.category] || '信息';

  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, p.bg1);
  g.addColorStop(1, p.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  // 装饰
  ctx.save();
  ctx.globalAlpha = 0.15;
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.arc(S - 10, 10, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 类型徽章
  ctx.font = `600 15px ${FONT_STACK}`;
  const badgeW = ctx.measureText(cat).width + 20;
  ctx.fillStyle = p.accent;
  roundRect(ctx, 16, 16, badgeW, 26, 6);
  ctx.fill();
  ctx.fillStyle = p.bg1;
  ctx.textBaseline = 'middle';
  ctx.fillText(cat, 26, 30);

  // 标题（最多 3 行，短）
  const title = String(article.title || '')
    .replace(/^[^｜|]*[｜|]/, '')
    .trim() || article.title;

  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'top';
  const fitted = fitTitle(ctx, title, S - 32, { sizes: [22, 20, 18, 16], maxLines: 3 });
  const lines = fitted.lines;
  const fontSize = fitted.size;
  ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
  const lineH = Math.round(fontSize * 1.4);
  const top = 62;
  lines.forEach((ln, i) => {
    ctx.fillStyle = '#fff';
    ctx.fillText(ln, 16, top + i * lineH);
  });

  // 底部品牌
  ctx.font = `500 12px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.textBaseline = 'bottom';
  ctx.fillText('小鱼来了', 16, S - 14);

  return canvas;
}

/* ------------------------------------------------------------------ */
/* 下载                                                                */
/* ------------------------------------------------------------------ */

/** 把 canvas 存成 PNG 下载 */
export function downloadCanvas(canvas, filename) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'cover.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
}

/** 干净的文件名（公众号后台只能手动选文件，命名清楚点少翻半天） */
export function coverFilename(article, kind = 'headline') {
  const t = String(article.title || 'cover')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, '')
    .slice(0, 24);
  return `${kind === 'headline' ? '头条' : '次条'}_${t}.png`;
}

export default { drawHeadlineCover, drawThumbCover, downloadCanvas, coverFilename };
