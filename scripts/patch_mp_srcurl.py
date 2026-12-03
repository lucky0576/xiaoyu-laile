# -*- coding: utf-8 -*-
"""#/mp-article 加「阅读原文 URL」输入框，可指定指向具体公告

微信正文里的站外链接会被去掉 href，唯一合规出口是 content_source_url（阅读原文）。
之前它固定指向列表页；现在允许在页面上手动指定，比如指向某条验收公告的详情页。
"""
import io

# ---------- ① 页面：加输入框 ----------
p = 'public/static/views-mp-article.js'
s = io.open(p, encoding='utf-8').read()

old_block = """        <div class="mp-block">
          <div class="mp-label">阅读原文链接</div>
          <div class="mp-digest" style="word-break:break-all">${ui.esc(art.content_source_url || '')}</div>
        </div>"""

new_block = """        <div class="mp-block">
          <div class="mp-label">阅读原文链接（微信正文里的链接不可点，只能用这个出口）</div>
          <input class="mp-date" id="mp-src-url" type="url" style="width:100%;box-sizing:border-box"
            placeholder="留空则用默认列表页"
            value="${ui.esc(art.content_source_url || '')}">
          <div class="tiny dim mt6" style="line-height:1.7">
            想让读者直接看某条公告，就把那条公告的地址填这里。
            正文里插入的站外链接会被微信去掉 href，只有这一处能点。
          </div>
          <div class="row gap8 mt8">
            <button class="btn btn-outline btn-sm" type="button" id="mp-src-reset">恢复默认</button>
          </div>
        </div>"""

assert old_block in s, 'source url block not found'
s = s.replace(old_block, new_block, 1)
print('① 阅读原文输入框已加')

# ---------- ② 推送时把输入框的值带上 ----------
old_push = """          const r = await service.mpPushDraft({ date: art.date, article: art });"""
new_push = """          const srcInput = document.getElementById('mp-src-url');
          const srcUrl = (srcInput?.value || '').trim();
          const payload = { date: art.date, article: { ...art } };
          if (srcUrl) payload.article.content_source_url = srcUrl;
          const r = await service.mpPushDraft(payload);"""

assert old_push in s, 'push call not found'
s = s.replace(old_push, new_push, 1)
print('② 推送时带上自定义 URL')

# ---------- ③ 「恢复默认」按钮 ----------
old_all = """    const all = document.getElementById('mp-copy-all');"""
new_all = """    /* 恢复默认阅读原文 */
    const srcReset = document.getElementById('mp-src-reset');
    if (srcReset) {
      srcReset.addEventListener('click', () => {
        const el = document.getElementById('mp-src-url');
        if (el) el.value = art.content_source_url || '';
        ui.toast('已恢复默认链接', 'success');
      });
    }

    const all = document.getElementById('mp-copy-all');"""
assert old_all in s
s = s.replace(old_all, new_all, 1)
print('③ 恢复默认按钮已加')

io.open(p, 'w', encoding='utf-8', newline='').write(s)

# ---------- ④ 备份确认：路由已支持 article 直传，无需改 ----------
print()
print('路由 /api/mp/push-draft 已支持传 article 对象，content_source_url 会被带进去')
