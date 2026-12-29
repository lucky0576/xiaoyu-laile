/**
 * 算力服务器投资 — 合同查看页（#/suansuan-contract?id=…&k=…）与「我的合同」页（#/my-contracts）
 *
 * 访问控制：合同接口 /api/suansuan/contract/:id 允许
 *   - 邮件里的访问密钥 k
 *   - 登录的购买人本人（userId / 手机号 / 邮箱匹配）
 *   - 管理员
 */
import * as ui from './ui.js';
import { api, isLoggedIn } from './api.js';

function fmtTime(v) {
  if (!v) return '';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
const money = (n) => Number(n || 0).toLocaleString('zh-CN');

export async function renderSuansuanContract(ctx, query = {}) {
  const id = String(query.id || '');
  const k = String(query.k || '');
  if (!id) {
    return { title: '购买合同', content: `<div class="page">${ui.emptyState('📄', '缺少合同编号，请从邮件里的链接或「我的合同」进入')}</div>`, showBack: true };
  }
  let c = null;
  let err = '';
  try {
    const r = await api.get(`/api/suansuan/contract/${encodeURIComponent(id)}`, k ? { k } : undefined);
    c = r.contract;
  } catch (e) {
    err = e.message || '读取失败';
  }
  if (!c) {
    return {
      title: '购买合同',
      showBack: true,
      content: `<div class="page ssc-page">
        ${ui.emptyState('🔒', err || '无权查看该合同')}
        <div class="center mt12">
          <a class="btn" href="#/my-contracts">📄 我的合同</a>
          <a class="btn" href="#/suansuan">← 返回算力服务器投资</a>
        </div>
      </div>`,
    };
  }
  const mailLine = c.emailSent
    ? `✅ 合同已发送至邮箱 <b>${ui.esc(c.email)}</b>`
    : `⚠️ 邮件未发出${c.emailError ? '：' + ui.esc(c.emailError) : ''}`;
  const html = `<div class="page ssc-page">
    <div class="ssc-hero">
      <div class="ssc-hero-badge">📄 算力服务器投资 · 购买合同</div>
      <div class="ssc-hero-t">订单 ${ui.esc(c.orderNo || '')}</div>
      <div class="ssc-hero-s">${ui.esc(c.name || '')} · ${ui.esc(fmtTime(c.createdAt))}</div>
    </div>

    <div class="ssc-sum">
      <div class="ssc-sum-row"><span>购买数量</span><b>${ui.esc(String(c.cards || ''))} 张卡</b></div>
      <div class="ssc-sum-row"><span>购买金额</span><b>${money(c.amount)} 元（15 万元/卡）</b></div>
      <div class="ssc-sum-row"><span>每月回报</span><b class="ssc-gold">${money(c.monthlyReturn)} 元（7,500 元/卡/月）</b></div>
      <div class="ssc-sum-row"><span>租金发放</span><b>次月 20 号发放租金</b></div>
      <div class="ssc-sum-row"><span>合同期限</span><b>3 年合同结束</b></div>
      <div class="ssc-sum-row"><span>合同编号</span><b>ZSGP-CG-${ui.esc(c.contractNo || '')} / GPKJ-TG-${ui.esc(c.contractNo || '')}</b></div>
      <div class="ssc-sum-row"><span>接收邮箱</span><b>${ui.esc(c.email || '—')}</b></div>
      <div class="ssc-sum-row"><span>发送状态</span><b>${mailLine}</b></div>
    </div>

    <div class="ssc-actions">
      <button class="btn btn-primary btn-sm" id="ssc-print" type="button">🖨 打印 / 保存为 PDF</button>
      <button class="btn btn-sm" id="ssc-resend" type="button">✉️ 重新发送到邮箱</button>
      <a class="btn btn-sm" href="#/my-contracts">📄 我的合同</a>
      <a class="btn btn-sm" href="#/suansuan">← 返回项目</a>
    </div>

    <div class="ssc-docs">
      <div class="ssc-doc-h">《设备采购合同》要点提示：出卖人 海南中算域芯科技有限公司；买受人 ${ui.esc(c.name || '')}；数量 ${ui.esc(String(c.cards || ''))} 张；总价 ${money(c.amount)} 元。</div>
      <div class="ss-doc-read">${(c.contracts && c.contracts.purchaseHtml) || ''}</div>
      <div class="ssc-doc-h" style="margin-top:22px">《算力芯片托管运营协议》要点提示：受托方 硅普科技（贵阳）有限公司；托管期限 3 年；每月合计 ${money(c.monthlyReturn)} 元（设备租金 5,000 元/卡 + 运营协作费 2,500 元/卡）；次月 20 号发放租金。</div>
      <div class="ss-doc-read">${(c.contracts && c.contracts.hostingHtml) || ''}</div>
    </div>

    <div class="ss-note" style="margin-top:14px">
      本合同由小鱼来了根据购买信息自动生成，最终以双方正式签署的书面合同为准；设备序列号以《设备交付确认书》为准。
      本项目为算力设备买卖 + 托管运营服务，不是理财产品、基金、债权、收益权凭证，不构成保本保收益承诺。
    </div>
  </div>`;

  return {
    title: `购买合同 ${c.orderNo || ''}`,
    content: html,
    showBack: true,
    mount(root) {
      root.querySelector('#ssc-print')?.addEventListener('click', () => window.print());
      const btn = root.querySelector('#ssc-resend');
      btn?.addEventListener('click', async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        const old = btn.textContent;
        btn.textContent = '发送中…';
        try {
          const r = await api.post(`/api/suansuan/order/${encodeURIComponent(id)}/resend`, k ? { k } : {});
          if (r.emailSent) ui.toast('合同已重新发送至邮箱', 'ok');
          else ui.toast(r.emailNote || '邮件未发出', 'err');
        } catch (e) {
          ui.toast(e.message || '发送失败', 'err');
        } finally {
          btn.disabled = false;
          btn.textContent = old;
        }
      });
    },
  };
}

export async function renderMyContracts(ctx) {
  if (!isLoggedIn()) {
    return {
      title: '我的合同',
      showBack: true,
      content: `<div class="page">
        ${ui.emptyState('📄', '登录后查看我的购买合同')}
        <div class="center mt12"><a class="btn btn-primary" href="#/login?redirect=%23/my-contracts">去登录</a></div>
      </div>`,
    };
  }
  let items = [];
  let err = '';
  try {
    const r = await api.get('/api/suansuan/my-orders');
    items = r.items || [];
  } catch (e) {
    err = e.message || '读取失败';
  }
  const rows = items.map((x) => `<a class="ssc-item" href="#/suansuan-contract?id=${encodeURIComponent(x.id)}&k=${encodeURIComponent(x.accessKey || '')}">
      <div class="ssc-item-h">
        <b>订单 ${ui.esc(x.orderNo || '')}</b>
        <span class="ssc-item-badge">${x.emailSent ? '已发邮箱' : '未发邮箱'}</span>
      </div>
      <div class="ssc-item-l">${ui.esc(String(x.cards || ''))} 张卡 · 购买金额 ${money(x.amount)} 元 · 每月回报 ${money(x.monthlyReturn)} 元</div>
      <div class="ssc-item-l">次月 20 号发放租金 · 3 年合同结束</div>
      <div class="ssc-item-t">${ui.esc(fmtTime(x.createdAt))} · 邮箱 ${ui.esc(x.email || '—')} · 查看合同 ›</div>
    </a>`).join('');
  return {
    title: '我的合同',
    showBack: true,
    content: `<div class="page ssc-page">
      <div class="ssc-hero">
        <div class="ssc-hero-badge">📄 我的合同</div>
        <div class="ssc-hero-t">我的购买与合同</div>
        <div class="ssc-hero-s">算力服务器投资的购买记录与自动生成的合同</div>
      </div>
      ${err ? ui.emptyState('⚠️', err) : ''}
      <div class="ssc-list">
        ${rows || ui.emptyState('📄', '还没有购买合同')}
      </div>
      <div class="center mt16"><a class="btn" href="#/suansuan">← 返回算力服务器投资</a></div>
    </div>`,
  };
}

export default { renderSuansuanContract, renderMyContracts };
