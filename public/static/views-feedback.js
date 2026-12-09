/**
 * 小鱼来了 — 联系我
 *
 * 用户端：#/contact-us
 *   写下问题 → 管理员回复后在这里看到
 *   支持继续追加补充说明
 *
 * 管理端：#/admin-feedback
 *   按状态分栏，逐条回复 / 关闭 / 删除
 */

import { service, isLoggedIn } from './api.js';
import * as viewsServices from './views-services.js';
import * as ui from './ui.js';

/* 话题 id → 展示名 */
const TOPIC_NAMES = {
  invest: '投资 小鱼来了',
  system: '系统定制',
  event: '活动赛事策划',
  consult: '咨询',
  other: '其他',
  agency: '代理合作商',
  ad: '广告',
  promo: '宣传(全国行)',
};

function relTime(iso) {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!t) return '';
  const d = Date.now() - t;
  if (d < 60_000) return '刚刚';
  if (d < 3600_000) return `${Math.floor(d / 60_000)} 分钟前`;
  if (d < 86400_000) return `${Math.floor(d / 3600_000)} 小时前`;
  if (d < 7 * 86400_000) return `${Math.floor(d / 86400_000)} 天前`;
  return new Date(t).toLocaleDateString('zh-CN');
}

const STATUS_TEXT = {
  open: { text: '待回复', cls: 'fb-open' },
  replied: { text: '已回复', cls: 'fb-replied' },
  closed: { text: '已结束', cls: 'fb-closed' },
};

function threadHtml(item, { admin = false } = {}) {
  const st = STATUS_TEXT[item.status] || STATUS_TEXT.open;
  const msgs = [
    `<div class="fb-msg fb-msg-user">
      <div class="fb-avatar">${ui.esc((item.userName || '?').slice(0, 1))}</div>
      <div class="fb-bubble">
        <div class="fb-meta">${ui.esc(item.userName || '用户')} · ${relTime(item.createdAt)}</div>
        <div class="fb-text">${ui.esc(item.text)}</div>
      </div>
    </div>`,
    ...(item.replies || []).map(
      (r) => `<div class="fb-msg ${r.by === 'admin' ? 'fb-msg-admin' : 'fb-msg-user'}">
        <div class="fb-avatar ${r.by === 'admin' ? 'is-admin' : ''}">${r.by === 'admin' ? '🛡️' : ui.esc((r.name || '?').slice(0, 1))}</div>
        <div class="fb-bubble">
          <div class="fb-meta">${ui.esc(r.name || (r.by === 'admin' ? '管理员' : '用户'))} · ${relTime(r.at)}</div>
          <div class="fb-text">${ui.esc(r.text)}</div>
        </div>
      </div>`,
    ),
  ].join('');

  return `<div class="card card-pad mt12 fb-thread" data-thread="${ui.esc(item.id)}">
    <div class="row between mb8">
      <span class="fb-status ${st.cls}">${st.text}</span>
      <span class="tiny dim">${relTime(item.updatedAt)}</span>
    </div>
    ${
      (item.topics || []).length
        ? `<div class="chips mb8">${item.topics
            .map((id) => `<span class="chip active fb-topic">${ui.esc(TOPIC_NAMES[id] || id)}</span>`)
            .join('')}</div>`
        : ''
    }
    ${item.page ? `<div class="tiny dim mb8">来自：${ui.esc(item.page)}</div>` : ''}
    <div class="fb-msgs">${msgs}</div>
    ${
      admin
        ? `<div class="row gap8 mt12">
            <input class="input grow" data-reply-input="${ui.esc(item.id)}" maxlength="2000" placeholder="写下回复…">
            <button class="btn btn-sm btn-primary" data-reply="${ui.esc(item.id)}" type="button" style="flex:none">回复</button>
          </div>
          <div class="row gap8 mt8">
            ${item.status !== 'closed' ? `<button class="btn btn-sm btn-outline" data-close="${ui.esc(item.id)}" type="button">结束会话</button>` : ''}
            <button class="btn btn-sm btn-outline" data-del="${ui.esc(item.id)}" type="button" style="color:#c0392b">删除</button>
          </div>`
        : item.status !== 'closed'
          ? `<div class="row gap8 mt12">
              <input class="input grow" data-more-input="${ui.esc(item.id)}" maxlength="2000" placeholder="还有补充？继续写…">
              <button class="btn btn-sm btn-outline" data-more="${ui.esc(item.id)}" type="button" style="flex:none">发送</button>
            </div>`
          : ''
    }
  </div>`;
}

/* ================================================================== */
/* 用户端                                                              */
/* ================================================================== */

/**
 * 未登录访客的举报页。
 * 只有举报表单 + 联系方式 + 响应时限，不做登录跳转。
 */
function renderReportOnly(ctx) {
  return {
    title: '举报与投诉',
    showBack: true,
    noTab: true,
    content: `<div class="page contact-us-page">
      <div class="cu-hero">
        <div class="cu-hero-t">🛡 举报与投诉</div>
        <div class="cu-hero-d">发现违法有害信息、诈骗或侵权内容？写在这里。<b>无需注册即可提交</b>，平台对举报人身份保密。</div>
      </div>

      <div class="card card-pad mt12">
        <div class="field">
          <label>举报类型</label>
          <div class="chips" id="rp-topics">
            <label class="chip"><input type="checkbox" value="report_illegal" checked> 违法有害信息</label>
            <label class="chip"><input type="checkbox" value="report_fraud"> 诈骗或虚假信息</label>
            <label class="chip"><input type="checkbox" value="report_infringe"> 侵权内容</label>
            <label class="chip"><input type="checkbox" value="report_other"> 其他违规</label>
          </div>
        </div>
        <div class="field">
          <label>被举报内容或问题 <span class="tiny dim">（必填）</span></label>
          <textarea class="input" id="rp-text" rows="5" placeholder="请描述被举报的内容、所在页面或信息标题，便于我们定位。"></textarea>
        </div>
        <div class="field">
          <label>被举报页面链接 <span class="tiny dim">（选填）</span></label>
          <input class="input" id="rp-page" placeholder="如 https://xiaoyulaile.icu/#/detail/l_xxx">
        </div>
        <div class="field">
          <label>你的联系方式 <span class="tiny dim">（选填，便于回复）</span></label>
          <input class="input" id="rp-contact" placeholder="手机号或邮箱，不填即为完全匿名">
        </div>
        <button class="btn btn-primary btn-block mt12" id="rp-submit" type="button">提交举报</button>
        <div class="tiny dim mt8">提交后平台会在 <b>24 小时内</b>首次响应，<b>7 个自然日内</b>办结。</div>
      </div>

      <div class="card card-pad mt12">
        <div class="strong mb8">🛡 网络安全与举报</div>
        <div class="small muted" style="line-height:1.9">
          <div><b>网络安全负责人</b>：卢云</div>
          <div>电话 / 微信：<a href="tel:13456693544" style="font-weight:600">13456693544</a>（7×24 可达）</div>
          <div>邮箱：<a href="mailto:service@xiaoyulaile.icu">service@xiaoyulaile.icu</a></div>
        </div>
        <div class="small muted mt12" style="line-height:1.9;border-top:1px solid var(--line);padding-top:12px">
          <div>· 违法有害信息处置：<b>2 小时内</b>先行处置，<b>24 小时内</b>书面反馈</div>
          <div>· 数据调取：<b>24 小时内</b>（紧急 <b>4 小时内</b>）</div>
          <div>· 账号协查：<b>12 小时内</b></div>
          <div>· 举报工单：<b>24 小时</b>首响，<b>7 日</b>办结</div>
        </div>
      </div>
    </div>`,
    async mount() { bindReportForm(ctx); },
  };
}

/** 绑定匿名举报表单（未登录页与登录页共用） */
function bindReportForm(ctx) {
  const btn = document.getElementById('rp-submit');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const text = (document.getElementById('rp-text')?.value || '').trim();
    if (text.length < 2) {
      ui.toast('请描述被举报的内容', 'err');
      return;
    }
    const topics = Array.from(document.querySelectorAll('#rp-topics input:checked')).map((x) => x.value);
    btn.disabled = true;
    btn.textContent = '提交中…';
    try {
      await service.report({
        text,
        topics: topics.length ? topics : ['report_illegal'],
        page: (document.getElementById('rp-page')?.value || '').trim(),
        contact: (document.getElementById('rp-contact')?.value || '').trim(),
      });
      ui.toast('举报已提交，平台会尽快处理', 'ok');
      document.getElementById('rp-text').value = '';
      document.getElementById('rp-page').value = '';
      document.getElementById('rp-contact').value = '';
    } catch (err) {
      ui.toast((err && err.message) || '提交失败，请稍后重试', 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = '提交举报';
    }
  });
}

export async function renderContactUs(ctx) {
  /*
   * 未登录也能进这一页（公安安全评估第 5 项）。
   *
   * 原来未登录直接跳登录页 —— 加上 POST /api/report 匿名接口后，
   * 那样等于把匿名举报的入口藏起来了：越是怕被报复的举报人，
   * 越不该被要求先注册。所以这里改成「未登录只显示举报入口 + 联系方式」，
   * 留言（需回复的工单）仍要求登录。
   */
  const logged = isLoggedIn();
  if (!logged) return renderReportOnly(ctx);

  let items = [];
  let topics = [];
  try {
    const [r, t] = await Promise.all([
      service.feedbackMine(),
      service.feedbackTopics().catch(() => ({ topics: [] })),
    ]);
    items = r?.items || [];
    topics = t?.topics || [];
  } catch {
    items = [];
  }

  const listHtml = items.length
    ? items.map((it) => threadHtml(it)).join('')
    : '<div class="empty">还没有提问记录</div>';

  return {
    title: '联系我',
    showBack: true,
    content: `<div class="page contact-us-page">
      <div class="cu-hero">
        <div class="cu-hero-t">📮 联系我</div>
        <div class="cu-hero-d">有任何问题、建议或合作意向，写在这里，管理员会尽快回复你</div>
      </div>

      <div class="card card-pad mt12">
        <div class="field">
          <label>想聊哪方面 <span class="tiny dim">（可多选）</span></label>
          <div class="chips" id="cu-topics">
            ${topics.map((t) => `<a class="chip" data-topic="${ui.esc(t.id)}">${ui.esc(t.name)}</a>`).join('')}
          </div>
        </div>
        <div class="field">
          <label>你的问题 <span class="tiny dim">（必填）</span></label>
          <textarea class="textarea" id="cu-text" rows="4" maxlength="2000"
            placeholder="例如：我想发布一条项目信息，但上传文件一直失败，怎么处理？"></textarea>
        </div>
        <div class="field">
          <label>联系方式 <span class="tiny dim">（选填，方便管理员更快联系你）</span></label>
          <input class="input" id="cu-contact" maxlength="60" placeholder="手机号 / 微信号">
        </div>
        <button class="btn btn-primary btn-block" id="cu-submit" type="button">发送给管理员</button>
        <div class="tiny dim center mt8" id="cu-tip">通常 24 小时内回复，复杂问题可能需要更久</div>
      </div>

      <div class="row between mt16" style="align-items:baseline">
        <div class="strong">我的提问</div>
        <span class="tiny dim">${items.length} 条</span>
      </div>
      <div class="fb-list">${listHtml}</div>

      ${viewsServices.serviceEntryHtml({ expanded: true })}
    </div>`,
    mount(root) {
      /* 话题多选（支持 ?topic=xxx 预选） */
      const presetTopic = new URLSearchParams(location.hash.split('?')[1] || '').get('topic') || '';
      const about = new URLSearchParams(location.hash.split('?')[1] || '').get('about') || '';
      const pickedTopics = new Set(presetTopic ? [presetTopic] : []);
      root.querySelectorAll('#cu-topics [data-topic]').forEach((chip) => {
        chip.addEventListener('click', (e) => {
          e.preventDefault();
          const id = chip.dataset.topic;
          if (pickedTopics.has(id)) pickedTopics.delete(id);
          else pickedTopics.add(id);
          chip.classList.toggle('active', pickedTopics.has(id));
        });
        chip.classList.toggle('active', pickedTopics.has(chip.dataset.topic));
      });

      const btn = root.querySelector('#cu-submit');
      const textEl = root.querySelector('#cu-text');
      /* 从服务商详情带过来的说明，预填进输入框 */
      if (about && textEl && !textEl.value.trim()) {
        try { textEl.value = decodeURIComponent(about) + '\n'; } catch { textEl.value = about + '\n'; }
      }
      const contactEl = root.querySelector('#cu-contact');
      const tip = root.querySelector('#cu-tip');

      const submit = async () => {
        const text = (textEl?.value || '').trim();
        if (!text) {
          if (tip) { tip.textContent = '请先写下你的问题'; tip.style.color = '#c0392b'; }
          return;
        }
        btn.disabled = true;
        btn.textContent = '发送中…';
        try {
          await service.feedbackSubmit({
            text,
            contact: (contactEl?.value || '').trim(),
            topics: [...pickedTopics],
            page: location.hash,
          });
          ui.toast('已发送给管理员', 'ok');
          ctx.nav('#/contact-us?t=' + Date.now());
        } catch (err) {
          ui.toast(err.message || '发送失败', 'err');
          btn.disabled = false;
          btn.textContent = '发送给管理员';
        }
      };
      btn?.addEventListener('click', submit);

      // 追加补充
      root.querySelectorAll('[data-more]').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = b.dataset.more;
          const inp = root.querySelector(`[data-more-input="${id}"]`);
          const v = (inp?.value || '').trim();
          if (!v) return;
          b.disabled = true;
          try {
            await service.feedbackAppend(id, v);
            ui.toast('已发送', 'ok');
            ctx.nav('#/contact-us?t=' + Date.now());
          } catch (err) {
            ui.toast(err.message || '发送失败', 'err');
            b.disabled = false;
          }
        });
      });
    },
  };
}

/* ================================================================== */
/* 管理端                                                              */
/* ================================================================== */

export async function renderAdminFeedback(ctx) {
  const [res, stats] = await Promise.all([
    service.adminFeedback({}).catch(() => ({ items: [] })),
    service.adminFeedbackStats().catch(() => ({})),
  ]);

  const items = res?.items || [];
  const cur = ctx.query?.status || '';
  const tabs = [
    ['', `全部 ${stats.total || 0}`],
    ['open', `待回复 ${stats.open || 0}`],
    ['replied', `已回复 ${stats.replied || 0}`],
    ['closed', `已结束 ${stats.closed || 0}`],
  ];
  const shown = cur ? items.filter((i) => i.status === cur) : items;

  return {
    title: '留言管理',
    showBack: true,
    content: `<div class="page admin-feedback-page">
      <div class="card card-pad">
        <div class="row between">
          <div class="strong">📮 留言管理</div>
          <span class="tiny dim">${stats.unread ? `${stats.unread} 条未读` : ''}</span>
        </div>
        <div class="news-tabs mt8">
          ${tabs.map(([k, label]) => `<a class="news-tab ${cur === k ? 'active' : ''}" href="#/admin-feedback${k ? `?status=${k}` : ''}">${ui.esc(label)}</a>`).join('')}
        </div>
      </div>
      <div class="fb-list">
        ${shown.length ? shown.map((it) => threadHtml(it, { admin: true })).join('') : '<div class="empty">暂无留言</div>'}
      </div>
    </div>`,
    mount(root) {
      root.querySelectorAll('[data-reply]').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = b.dataset.reply;
          const inp = root.querySelector(`[data-reply-input="${id}"]`);
          const v = (inp?.value || '').trim();
          if (!v) return ui.toast('请先写回复内容', 'err');
          b.disabled = true;
          b.textContent = '发送中…';
          try {
            await service.adminFeedbackReply(id, v);
            ui.toast('已回复，用户会收到通知', 'ok');
            ctx.nav('#/admin-feedback?t=' + Date.now());
          } catch (err) {
            ui.toast(err.message || '回复失败', 'err');
            b.disabled = false;
            b.textContent = '回复';
          }
        });
      });

      root.querySelectorAll('[data-close]').forEach((b) => {
        b.addEventListener('click', async () => {
          try {
            await service.adminFeedbackClose(b.dataset.close);
            ui.toast('已结束会话', 'ok');
            ctx.nav('#/admin-feedback?t=' + Date.now());
          } catch (err) {
            ui.toast(err.message || '操作失败', 'err');
          }
        });
      });

      root.querySelectorAll('[data-del]').forEach((b) => {
        b.addEventListener('click', async () => {
          const ok = await ui.confirmDialog({
            title: '删除留言',
            message: '删除后不可恢复，确定吗？',
            danger: true,
            okText: '删除',
          });
          if (!ok) return;
          try {
            await service.adminFeedbackDelete(b.dataset.del);
            ui.toast('已删除', 'ok');
            ctx.nav('#/admin-feedback?t=' + Date.now());
          } catch (err) {
            ui.toast(err.message || '删除失败', 'err');
          }
        });
      });
    },
  };
}

export default { renderContactUs, renderAdminFeedback };
