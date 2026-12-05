# -*- coding: utf-8 -*-
"""
首页主入口宫格调整

1) 贸易采供 → 电商贸易
2) 群聊 / 会议 合并成一个入口（会议本来就在 #/chat 里）
3) GEO 描述改成「产品推广让客户找你」
"""
import io

p = 'public/static/views-home.js'
s = io.open(p, encoding='utf-8').read()

old = """    { t: '活动赛事', d: '报名 · 赛事 · 课程', art: '🎪', href: '#/list/event', i: 1 },
    { t: '贸易采供', d: '采购 · 供应 · 租赁 · 委托加工', art: '🤝', href: '#/list/trade', i: 2 },
    { t: '群聊', d: '项目群 · 讨论群', art: '💬', href: '#/chat', i: 3, auth: true },
    { t: '会议', d: '9 位会议号入会', art: '📹', href: '#/join', i: 4 },
    { t: '科技成果转化', d: '专利 · 技术 · 产学研', art: '🔬', href: '#/list/tech', i: 5 },
    { t: '招投标', d: '招标公告 · 中标结果 · 变更', art: '📑', href: '#/list/bidding', i: 6 },"""

new = """    { t: '活动赛事', d: '报名 · 赛事 · 课程', art: '🎪', href: '#/list/event', i: 1 },
    { t: '电商贸易', d: '采购 · 供应 · 店铺 · 商品卡', art: '🤝', href: '#/list/trade', i: 2 },
    /*
     * 群聊 / 会议 合并成一个入口：
     * #/chat 页面本身就是「群聊与线上会议」，进来后在同一个页面里
     * 发起会议、输入会议号入会、看我的会议，所以拆两个入口是重复的。
     */
    { t: '群聊会议', d: '项目群 · 讨论群 · 视频会议', art: '💬', href: '#/chat', i: 3, auth: true },
    { t: '科技成果转化', d: '专利 · 技术 · 产学研', art: '🔬', href: '#/list/tech', i: 5 },
    { t: '招投标', d: '招标公告 · 中标结果 · 变更', art: '📑', href: '#/list/bidding', i: 6 },"""

assert old in s, 'grid entries block not found'
s = s.replace(old, new, 1)

old_geo = "{ t: 'GEO 推广', d: '让 AI 首先推荐你的品牌', art: '🤖', href: '#/geo', i: 11 },"
new_geo = "{ t: 'GEO 推广', d: '产品推广让客户找你', art: '🤖', href: '#/geo', i: 11 },"
assert old_geo in s, 'geo grid entry not found'
s = s.replace(old_geo, new_geo, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  views-home.js 宫格已改：电商贸易 / 群聊会议合并 / GEO 描述')
