# -*- coding: utf-8 -*-
"""详情页加「公众号图文 / 视频号文案」入口"""
import io

# ---------- ① api.js ----------
p = 'public/static/api.js'
s = io.open(p, encoding='utf-8').read()
if 'mpListingArticle' not in s:
    old = "  makeShort: (id, body) => api.post('/api/listings/' + id + '/make-short', body || {}),"
    assert old in s
    new = old + """
  /* 单条信息 → 公众号图文 / 视频号文案 */
  mpListingArticle: (id, body) => api.post('/api/listings/' + id + '/mp-article', body || {}),
  mpListingPush: (id, body) => api.post('/api/listings/' + id + '/mp-push', body || {}),
  shortCaption: (id) => api.get('/api/listings/' + id + '/short-caption'),"""
    s = s.replace(old, new, 1)
    io.open(p, 'w', encoding='utf-8', newline='').write(s)
    print('  api.js 已加 3 个方法')

# ---------- ② views-home.js 按钮 ----------
p = 'public/static/views-home.js'
s = io.open(p, encoding='utf-8').read()

old = """            ${isOwner || isAdmin ? `<button class="btn btn-block mt8" id="btn-make-short">🎬 生成短视频</button>
            <div class="tiny dim center mt4">把这条信息做成 15 秒竖版短视频（图文也能生成）</div>` : ''}"""

new = """            ${isOwner || isAdmin ? `<button class="btn btn-block mt8" id="btn-make-short">🎬 生成短视频</button>
            <div class="tiny dim center mt4">把这条信息做成 15 秒竖版短视频（图文也能生成）</div>
            <div class="btn-group mt8">
              <button class="btn grow" id="btn-mp-article">📄 公众号图文</button>
              <button class="btn grow" id="btn-wx-caption">📱 视频号文案</button>
            </div>` : ''}"""

assert old in s, 'button block not found'
s = s.replace(old, new, 1)
print('  views-home.js 按钮已加')

# ---------- ③ 事件绑定 ----------
anchor = """      root.querySelector('#btn-renew')?.addEventListener('click', async () => {"""
assert anchor in s, 'renew anchor not found'

handlers = """      /* 生成公众号图文（预览 + 可推草稿箱） */
      root.querySelector('#btn-mp-article')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const old = btn.textContent;
        btn.disabled = true;
        btn.textContent = '生成中…';
        try {
          const r = await service.mpListingArticle(listing.id);
          const a = r?.data || r;
          showMpArticleSheet(a, listing);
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

"""

s = s.replace(anchor, handlers + anchor, 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  views-home.js 事件已加')
