# -*- coding: utf-8 -*-
"""详情页两个弹层：公众号图文 + 视频号文案"""
import io

p = 'public/static/views-home.js'
s = io.open(p, encoding='utf-8').read()

if 'function showMpArticleSheet' in s:
    print('  已存在')
    raise SystemExit(0)

# 插到文件末尾（这些是模块级函数，不依赖 render 内部变量）
block = r'''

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
function showMpArticleSheet(art, listing) {
  const isAdmin = Boolean(window.__xyllUser?.isAdmin);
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
function showWxCaptionSheet(cap, listing) {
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
'''

s = s.rstrip('\n') + '\n' + block
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  已加 showMpArticleSheet / showWxCaptionSheet')
