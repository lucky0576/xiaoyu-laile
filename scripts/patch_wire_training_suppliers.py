# -*- coding: utf-8 -*-
"""
把 AI 培训 / 大厂供应商入库 接进站点

1) app.js 加 lazyView + 路由分发（#/training、#/suppliers、#/suppliers/:id、#/admin-suppliers）
2) 首页宫格加入口
3) 首页加「AI 培训」横栏的 SECTIONS 注册（可选，先只做宫格入口）
"""
import io

# ---------- ① app.js ----------
p = 'public/static/app.js'
s = io.open(p, encoding='utf-8').read()

if 'viewsTraining' in s:
    print('  app.js 已接入')
else:
    # lazyView 声明：挂在 viewsGeo 后面
    anchor = "const viewsGeo = lazyView(() => import('./views-geo.js'));"
    assert anchor in s, 'viewsGeo anchor not found'
    s = s.replace(
        anchor,
        anchor
        + "\nconst viewsTraining = lazyView(() => import('./views-training.js'));"
        + "\nconst viewsSuppliers = lazyView(() => import('./views-suppliers.js'));"
        + "\nconst viewsAdminSuppliers = lazyView(() => import('./views-admin-suppliers.js'));",
        1,
    )

    # 路由分发：插在 geo 分支后面
    anchor2 = "    case 'geo':\n      return viewsGeo.renderGeo(ctx, query);"
    assert anchor2 in s, 'geo case anchor not found'
    s = s.replace(
        anchor2,
        anchor2
        + "\n    case 'training':\n      return viewsTraining.renderTraining(ctx, query);"
        + "\n    case 'suppliers':\n"
        + "      /* #/suppliers/:id 走详情页，其余走列表页 */\n"
        + "      return p1\n"
        + "        ? viewsSuppliers.renderSupplierDetail(ctx, p1)\n"
        + "        : viewsSuppliers.renderSuppliers(ctx, query);"
        + "\n    case 'admin-suppliers':\n      return viewsAdminSuppliers.renderAdminSuppliers(ctx, query);",
        1,
    )
    print('  app.js 已加 lazyView + 4 个路由')

# 分享信息（SEO / 分享卡片）也补上
if 'training:' not in s.split('const SHARE_PAGES')[1][:2000] if 'const SHARE_PAGES' in s else True:
    pass

io.open(p, 'w', encoding='utf-8', newline='').write(s)

# ---------- ② 首页宫格 ----------
p2 = 'public/static/views-home.js'
t = io.open(p2, encoding='utf-8').read()

old_geo = "    { t: 'GEO 推广', d: '产品推广让客户找你', art: '🤖', href: '#/geo', i: 11 },"
new_geo = """    { t: 'GEO 推广', d: '产品推广让客户找你', art: '🤖', href: '#/geo', i: 11 },
    { t: 'AI 培训', d: '中甲AI 授权招生 · AIGC / 大模型', art: '🎓', href: '#/training', i: 12 },
    { t: '大厂入库', d: '供应商准入条件 · 材料 · 入口', art: '🏢', href: '#/suppliers', i: 13 },"""

assert old_geo in t, 'geo grid entry not found'
t = t.replace(old_geo, new_geo, 1)

io.open(p2, 'w', encoding='utf-8', newline='').write(t)
print('  首页宫格已加 AI 培训 / 大厂入库')
