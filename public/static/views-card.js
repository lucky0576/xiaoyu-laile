/**
 * 卢云 · 电子名片
 * 路由：#/card
 */

import * as ui from './ui.js';

import { COMPANY } from './company.js';
import { setupWechatTopicShare, isWechatBrowser } from './share.js';
/* 惰性取值，避免模块加载时把域名固化 */
/*
 * 用路径式短链 /card，不用 /#/card ——
 * 微信转发和二维码扫描器经常把 # 后面的内容丢掉，
 * 别人扫出来只看到首页，看不到名片。
 * /card 由服务端渲染带 og 标签的落地页（微信里显示成一张卡片），
 * 点按钮再进到完整名片。
 */
const cardUrl = () => `https://${COMPANY.domain}/card`;
const TEL = '15606768989';
const EMAIL = 'service@xiaoyulaile.icu';

function vcardText() {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    'N:卢;云;;;',
    'FN:卢云',
    'ORG:杭州硕鱼科技有限公司',
    'TITLE:创始人兼 CEO',
    `TEL;TYPE=CELL:${TEL}`,
    `EMAIL;TYPE=WORK:${EMAIL}`,
    `URL:https://${COMPANY.domain}`,
    'NOTE:AI 驱动的产业互联网 B2B/B2G 平台',
    'END:VCARD',
  ].join('\r\n');
}

function downloadVcard() {
  const blob = new Blob([vcardText()], { type: 'text/vcard;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = '卢云-小鱼来了.vcf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  ui.toast('名片已保存，打开文件可添加到通讯录');
}

async function copyEmail() {
  try {
    await navigator.clipboard.writeText(EMAIL);
    ui.toast('邮箱已复制');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = EMAIL;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    ui.toast('邮箱已复制');
  }
}

async function shareCard() {
  if (navigator.share) {
    try {
      await navigator.share({ title: '卢云 · 小鱼来了', text: '小鱼来了 · AI 驱动的产业互联网平台', url: cardUrl() });
      return;
    } catch {}
  }
  try {
    await navigator.clipboard.writeText(cardUrl());
    ui.toast('名片链接已复制，可发给微信好友');
  } catch {
    ui.toast('请复制浏览器地址分享');
  }
}

export async function renderCard() {
  /*
   * 微信内转发时把分享卡片配好：
   * 标题、描述、缩略图都是这张名片的信息，链接指向 /card。
   * 不配的话微信只会抓通用标题和首图，转发出去看不出是谁的名片。
   */
  if (isWechatBrowser()) {
    setupWechatTopicShare({
      title: '卢云 · 小鱼来了',
      desc: '小鱼来了创始人兼 CEO · AI 驱动的产业互联网 B2B / B2G 平台',
      url: cardUrl(),
      image: `${location.origin}/static/logo@2x.png`,
    }).catch(() => {});
  }

  const html = `<div class="page bcd-page">
    <div class="bcd-stage">
      <div class="bcd-card" id="business-card">
        <div class="bcd-glow"></div>
        <div class="bcd-head">
          <img class="bcd-logo" src="/static/logo-white@2x.png" alt="小鱼来了">
          <div class="bcd-chip">AI · 产业互联网</div>
        </div>
        <div class="bcd-person">
          <div class="bcd-avatar">卢</div>
          <div class="bcd-person-info">
            <div class="bcd-name">卢云</div>
            <div class="bcd-role">创始人兼 CEO</div>
            <div class="bcd-company">杭州硕鱼科技有限公司</div>
          </div>
        </div>
        <div class="bcd-tagline">AI 驱动的产业互联网 B2B / B2G 平台</div>
        <div class="bcd-slogan">让每一条好项目，都被对的人看见</div>
        <div class="bcd-bio">专注产业互联网与 AI 应用，连接项目、资金、服务商与政府园区。</div>
        <div class="bcd-foot">
          <div class="bcd-contacts">
            <a href="tel:${TEL}"><span class="bcd-ci">电话</span>${TEL}</a>
            <a href="mailto:${EMAIL}"><span class="bcd-ci">邮箱</span>${EMAIL}</a>
            <a href="https://${COMPANY.domain}" target="_blank" rel="noopener"><span class="bcd-ci">网址</span>${COMPANY.domain}</a>
          </div>
          <div class="bcd-qr">
            <img src="/api/share/qrcode?text=${encodeURIComponent(cardUrl())}&size=240" alt="扫码打开电子名片">
            <span>扫码看名片</span>
          </div>
        </div>
        <div class="bcd-strip">杭州　|　产业信息 · AI 内容 · 项目对接</div>
      </div>

      <div class="bcd-actions">
        <a class="bcd-btn bcd-btn-main" href="/">打开小鱼来了</a>
        <a class="bcd-btn" href="tel:${TEL}">打电话</a>
        <button class="bcd-btn" type="button" data-card="copy">复制邮箱</button>
        <button class="bcd-btn" type="button" data-card="vcard">保存到通讯录</button>
        <button class="bcd-btn" type="button" data-card="share">分享名片</button>
      </div>
      <div class="bcd-hint">保存到通讯录后，微信/手机通讯录可直接拨号、发邮件。</div>
    </div>
  </div>`;

  return {
    title: '卢云 · 小鱼来了',
    content: html,
    activeTab: '',
    showBack: true,
    noTab: true,
    afterRender() {
      document.querySelectorAll('[data-card]').forEach((el) => {
        el.addEventListener('click', () => {
          const action = el.getAttribute('data-card');
          if (action === 'copy') copyEmail();
          else if (action === 'vcard') downloadVcard();
          else if (action === 'share') shareCard();
        });
      });
    },
  };
}

// 页面内容由 app.js 插入，按钮用全局事件委托，避免依赖路由生命周期钩子
document.addEventListener('click', (e) => {
  const el = e.target && e.target.closest ? e.target.closest('[data-card]') : null;
  if (!el) return;
  const action = el.getAttribute('data-card');
  if (action === 'copy') copyEmail();
  else if (action === 'vcard') downloadVcard();
  else if (action === 'share') shareCard();
});

export default { renderCard };
