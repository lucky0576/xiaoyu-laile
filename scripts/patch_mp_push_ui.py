# -*- coding: utf-8 -*-
"""#/mp-article 页面加「推送公众号草稿箱」按钮（仅管理员可见）"""
import io

p = 'public/static/views-mp-article.js'
s = io.open(p, encoding='utf-8').read()

# ① 顶部说明补一句
old_intro = """        生成是全自动的，<b>发出去要你点</b>（复制正文到公众号编辑器，或用 API 建草稿）。"""
new_intro = """        生成是全自动的。<b>管理员可以一键推到公众号草稿箱</b>，
        但「发表」永远要你到公众号后台点——订阅号一天只能群发一次，发出去收不回。"""
if old_intro in s:
    s = s.replace(old_intro, new_intro, 1)
    print('① 说明文案已更新')

# ② 按钮：在「复制正文」下面加推送按钮
old_btn = """        <button class="btn btn-primary btn-block mt12" type="button" id="mp-copy-all">
          📋 复制正文（去公众号编辑器粘贴）
        </button>"""
new_btn = """        <button class="btn btn-primary btn-block mt12" type="button" id="mp-copy-all">
          📋 复制正文（去公众号编辑器粘贴）
        </button>
        <button class="btn btn-outline btn-block mt8" type="button" id="mp-push-draft">
          📤 推送到公众号草稿箱（管理员）
        </button>
        <div class="tiny dim mt8" style="line-height:1.7">
          推送后到公众号后台「草稿箱」检查排版、预览、点发表。
          封面会自动生成 900×383。
        </div>"""
assert old_btn in s, 'copy-all button not found'
s = s.replace(old_btn, new_btn, 1)
print('② 推送按钮已加')

# ③ 事件绑定：在复制按钮之后追加
old_bind = """    const all = document.getElementById('mp-copy-all');
    if (all) {
      all.addEventListener('click', async () => {
        const ok = await ui.copyText(art.html || '');
        ui.toast(ok ? '正文已复制，去公众号粘贴即可' : '复制失败', ok ? 'success' : '');
      });
    }"""
new_bind = """    const all = document.getElementById('mp-copy-all');
    if (all) {
      all.addEventListener('click', async () => {
        const ok = await ui.copyText(art.html || '');
        ui.toast(ok ? '正文已复制，去公众号粘贴即可' : '复制失败', ok ? 'success' : '');
      });
    }

    /* 推送到公众号草稿箱 */
    const pushBtn = document.getElementById('mp-push-draft');
    if (pushBtn) {
      pushBtn.addEventListener('click', async () => {
        const okGo = await ui.confirmDialog({
          title: '推送到公众号草稿箱',
          message: `会把「${art.title}」推到公众号草稿箱（不会直接群发，发表要你去后台点）。继续？`,
          okText: '推送',
        });
        if (!okGo) return;
        pushBtn.disabled = true;
        const origin = pushBtn.textContent;
        pushBtn.textContent = '推送中，通常 10—30 秒…';
        try {
          const r = await service.mpPushDraft({ date: art.date, article: art });
          ui.toast('已进草稿箱，去公众号后台预览发表', 'success');
          pushBtn.textContent = '✅ 已在草稿箱';
        } catch (e) {
          ui.toast(e?.message || '推送失败', 'error');
          pushBtn.textContent = origin;
          pushBtn.disabled = false;
        }
      });
    }"""
assert old_bind in s, 'copy bind block not found'
s = s.replace(old_bind, new_bind, 1)
print('③ 推送按钮事件已绑定')

io.open(p, 'w', encoding='utf-8', newline='').write(s)
