# -*- coding: utf-8 -*-
"""接入「一键推草稿箱」：路由 + 前端客户端 + 页面按钮"""
import io
import re

# ---------- ① mp.js 加推送端点 ----------
p = 'src/routes/mp.js'
s = io.open(p, encoding='utf-8').read()

if 'push-draft' not in s:
    if "from '../services/mp-push.js'" not in s:
        s = s.replace(
            "import mpArticle from '../services/mp-article.js';",
            "import mpArticle from '../services/mp-article.js';\nimport mpPush from '../services/mp-push.js';",
            1,
        )
    if "from '../config.js'" not in s:
        ms = list(re.finditer(r'^import\s+[^\n]*?;\s*$', s, re.M))
        line = "import { config } from '../config.js';"
        if ms:
            s = s[:ms[-1].end()] + '\n' + line + s[ms[-1].end():]
        else:
            s = line + '\n' + s

    route = """  /** 一键把文章推到公众号草稿箱（发表仍要人去后台点） */
  app.post('/api/mp/push-draft', async (req, res) => {
    const user = currentUser(req);
    if (!user) return fail(res, '请先登录', 401, 'unauthorized');
    if (!user.isAdmin) return fail(res, '只有管理员可以推送公众号', 403, 'forbidden');

    const body = req.body || {};
    const host = String(req.headers?.host || config.siteDomain).split(':')[0];
    try {
      const art =
        body.article && body.article.html
          ? body.article
          : await mpArticle.getDailyArticle({ date: body.date, siteHost: host });
      const r = await mpPush.pushToDraft(art);
      return data(res, { pushed: true, mediaId: r.mediaId, date: art.date, title: art.title });
    } catch (e) {
      return fail(res, e.message || '推送失败', 500, e.code || 'mp_push_failed');
    }
  });

"""
    anchor = "  app.get('/api/mp/list'"
    assert anchor in s, 'mp list anchor not found'
    s = s.replace(anchor, route + anchor, 1)
    io.open(p, 'w', encoding='utf-8', newline='').write(s)
    print('① mp.js 已加 POST /api/mp/push-draft')
else:
    print('① mp.js 已有推送端点')

# ---------- ② api.js 客户端 ----------
p = 'public/static/api.js'
s = io.open(p, encoding='utf-8').read()
if 'mpPushDraft' not in s:
    anchor = "  mpList: () => api.get('/api/mp/list'),"
    assert anchor in s, 'mpList anchor not found'
    s = s.replace(anchor, anchor + "\n  mpPushDraft: (payload) => api.post('/api/mp/push-draft', payload),", 1)
    io.open(p, 'w', encoding='utf-8', newline='').write(s)
    print('② api.js 已加 mpPushDraft')
else:
    print('② api.js 已有 mpPushDraft')
