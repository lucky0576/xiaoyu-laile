# -*- coding: utf-8 -*-
"""
GEO 页按产品通案重排

通案顺序 → 页面顺序：
  Hero（新文案 + 登录入口）
  ① 大变局：AI 搜索重构流量入口          ← 新增（通案 p2-p4）
  ② 三次货架迁移（原有，保留）
  ③ 四个缺口（原有，保留）
  ④ 正规 GEO 的实现逻辑 4 步              ← 新增（p5）
  ⑤ 行业乱象 + 负面案例                  ← 新增（p6-p7）
  ⑥ 如何选择靠谱供应商                    ← 新增（p8）
  ⑦ 资产化构建 → 场景化匹配               ← 新增（p9）
  ⑧ 能力边界（原有）
  ⑨ CREATE / D.A.R.T（原有）
  ⑩ 四大核心能力                         ← 上移（p14）
  ⑪ 服务包（原有）
  ⑫ 五步流程（原有，p15-p21）
  ⑬ 客户案例（原有，p22-p29）
  ⑭ 售卖政策 / 报价单（含通案原图）        ← 新增（p30）
  ⑮ 媒体矩阵（含原图 + 平台偏好）          ← 扩展（p31）
  ⑯ 合规立场 / 方法论 / FAQ / 留资（原有）
"""
import io

p = 'public/static/views-geo.js'
s = io.open(p, encoding='utf-8').read()

# ---------- ① 读新数据 ----------
old_read = """  const login = meta.login || {};"""
new_read = """  const login = meta.login || {};
  /* 通案 p2~p9 / p30 / p31 */
  const shift = d.shift || null;
  const logic = d.logic || null;
  const chaos = d.chaos || null;
  const choose = d.choose || null;
  const asset = d.asset || null;
  const sell = d.sell || null;"""
assert old_read in s, 'read anchor not found'
s = s.replace(old_read, new_read, 1)

# ---------- ② 大变局（插在 ② 三次货架迁移 之前）----------
anchor_evo = "    <!-- ② 三次货架迁移 -->"
assert anchor_evo in s, 'evo anchor not found'

shift_block = """    <!-- ①.5 大变局：AI 搜索重构流量入口（通案 p2-p4） -->
    ${
      shift
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">${ui.esc(shift.tag || '大变局')}</div>
      <h2 class="geo-sec-t">${ui.esc(shift.title)}</h2>
      <div class="geo-sec-d">${ui.esc(shift.sub || '')}</div>

      <div class="geo-shift-points">
        ${(shift.points || [])
          .map(
            (x) => `<div class="geo-shift-point">
            <div class="geo-shift-k">${ui.esc(x.k)}</div>
            <div class="geo-shift-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>

      <div class="geo-shift-cmp">
        <div class="geo-shift-col win">
          <div class="geo-shift-t">✓ ${ui.esc(shift.win?.t || '')}</div>
          ${(shift.win?.items || []).map((x) => `<div class="geo-shift-li">${ui.esc(x)}</div>`).join('')}
        </div>
        <div class="geo-shift-col lose">
          <div class="geo-shift-t">✕ ${ui.esc(shift.lose?.t || '')}</div>
          ${(shift.lose?.items || []).map((x) => `<div class="geo-shift-li">${ui.esc(x)}</div>`).join('')}
        </div>
      </div>
    </section>`
        : ''
    }

""" + anchor_evo

s = s.replace(anchor_evo, shift_block, 1)

# ---------- ③ 实现逻辑 / 乱象 / 选型 / 资产化（插在 ④ 能力边界 之前）----------
anchor_cap = "    <!-- ④ 能力边界（如实分界） -->"
assert anchor_cap in s, 'capability anchor not found'

mid_block = """    <!-- ③.5 正规 GEO 的实现逻辑（通案 p5） -->
    ${
      logic
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">${ui.esc(logic.tag || '实现逻辑')}</div>
      <h2 class="geo-sec-t">${ui.esc(logic.title)}</h2>
      <div class="geo-logic">
        ${(logic.steps || [])
          .map(
            (x) => `<div class="geo-logic-step">
            <div class="geo-logic-no">${ui.esc(x.no)}</div>
            <div class="geo-logic-t">${ui.esc(x.t)}</div>
            <div class="geo-logic-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

    <!-- ③.6 行业乱象与负面案例（通案 p6-p7） -->
    ${
      chaos
        ? `<section class="geo-sec geo-sec-dark">
      <div class="geo-sec-tag">${ui.esc(chaos.tag || '行业乱象')}</div>
      <h2 class="geo-sec-t">${ui.esc(chaos.title)}</h2>
      <div class="geo-chaos">
        ${(chaos.items || [])
          .map(
            (x) => `<div class="geo-chaos-item">
            <span class="geo-chaos-x">✕</span>
            <div><b>${ui.esc(x.t)}</b><span>${ui.esc(x.d)}</span></div>
          </div>`,
          )
          .join('')}
      </div>

      <div class="geo-col-t" style="margin-top:18px">负面案例：违规 GEO 会给品牌带来不可逆的伤害</div>
      <div class="geo-chaos-cases">
        ${(chaos.cases || [])
          .map(
            (x, i) => `<div class="geo-chaos-case">
            <div class="geo-chaos-case-no">案例 ${i + 1}</div>
            <div class="geo-chaos-case-t">${ui.esc(x.t)}</div>
            <div class="geo-chaos-case-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
      ${chaos.note ? `<div class="geo-shift-warn">⚠️ ${ui.esc(chaos.note)}</div>` : ''}
    </section>`
        : ''
    }

    <!-- ③.7 如何选择靠谱供应商（通案 p8） -->
    ${
      choose
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">${ui.esc(choose.tag || '怎么选')}</div>
      <h2 class="geo-sec-t">${ui.esc(choose.title)}</h2>
      <div class="geo-choose">
        ${(choose.items || [])
          .map(
            (x, i) => `<div class="geo-choose-card">
            <div class="geo-choose-no">0${i + 1}</div>
            <div class="geo-choose-t">${ui.esc(x.t)}</div>
            <div class="geo-choose-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
      ${choose.note ? `<div class="geo-note">${ui.esc(choose.note)}</div>` : ''}
    </section>`
        : ''
    }

    <!-- ③.8 资产化构建 → 场景化匹配（通案 p9） -->
    ${
      asset
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">${ui.esc(asset.tag || '中台定位')}</div>
      <h2 class="geo-sec-t">${ui.esc(asset.title)}</h2>
      <div class="geo-asset">
        ${(asset.blocks || [])
          .map(
            (x) => `<div class="geo-asset-card">
            <div class="geo-asset-sub">${ui.esc(x.sub)}</div>
            <div class="geo-asset-t">${ui.esc(x.t)}</div>
            <div class="geo-asset-d">${ui.esc(x.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

""" + anchor_cap

s = s.replace(anchor_cap, mid_block, 1)

# ---------- ④ 把 ⑤.5 / ⑤.6 / ⑤.7 整段换成「四大核心能力」----------
start_marker = "    <!-- ⑤.5 权威信源矩阵 -->"
end_marker = "    <!-- ⑥ 五步流程 -->"
i0 = s.find(start_marker)
i1 = s.find(end_marker)
assert i0 > 0 and i1 > i0, 'block markers not found'

replacement = """    <!-- ⑤.5 四大核心能力（通案 p14） -->
    ${
      core.length
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">能力</div>
      <h2 class="geo-sec-t">四大核心能力，助力品牌构建 AI 时代的可信资产</h2>
      <div class="geo-core">
        ${core
          .map(
            (c, i) => `<div class="geo-core-card">
            <div class="geo-core-no">0${i + 1}</div>
            <div class="geo-core-t">${ui.esc(c.t)}</div>
            <div class="geo-core-d">${ui.esc(c.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
    </section>`
        : ''
    }

"""

s = s[:i0] + replacement + s[i1:]

# ---------- ⑤ 售卖政策（报价单图片）+ 媒体矩阵（插在 ⑧ 合规立场 之前）----------
anchor_compliance = "    <!-- ⑧ 合规立场 -->"
assert anchor_compliance in s, 'compliance anchor not found'

sell_block = """    <!-- ⑦.5 售卖政策 / 报价单（通案 p30，放原图 + 可读表格） -->
    ${
      sell
        ? `<section class="geo-sec" id="geo-quote">
      <div class="geo-sec-tag">${ui.esc(sell.tag || '报价单')}</div>
      <h2 class="geo-sec-t">${ui.esc(sell.title)}</h2>
      <div class="geo-sec-d">${ui.esc(sell.sub || '')}</div>

      ${
        sell.image?.src
          ? `<div class="geo-shot">
        <a href="${ui.esc(sell.image.src)}" target="_blank" rel="noopener">
          <img src="${ui.esc(sell.image.src)}" alt="${ui.esc(sell.image.alt || '')}" loading="lazy">
        </a>
        <div class="geo-shot-cap">${ui.esc(sell.image.caption || '')}</div>
      </div>`
          : ''
      }

      <div class="geo-quote-wrap">
        <table class="geo-quote">
          <thead>
            <tr>${(sell.columns || []).map((c) => `<th>${ui.esc(c)}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${(sell.rows || [])
              .map(
                (r) => `<tr>
              <td><div class="geo-q-item">${ui.esc(r.word)}</div></td>
              <td class="geo-q-scope">${ui.esc(r.keywords)}</td>
              <td class="geo-q-scope">${ui.esc(r.platforms)}</td>
              <td class="geo-q-scope">${ui.esc(r.period)}</td>
              <td class="geo-q-deliver">${(r.effect || []).map((e) => `<div>${ui.esc(e)}</div>`).join('')}</td>
            </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>

      ${
        sell.ecom
          ? `<div class="geo-ecom">
        <div class="geo-ecom-head">
          <div class="geo-ecom-t">${ui.esc(sell.ecom.title)}</div>
          <div class="geo-ecom-d">${ui.esc(sell.ecom.sub || '')}</div>
        </div>
        <div class="geo-ecom-body">
          ${(sell.ecom.rows || [])
            .map(
              (x) => `<div class="geo-ecom-row">
              <span class="geo-ecom-k">${ui.esc(x.k)}</span>
              <b class="geo-ecom-v">${ui.esc(x.v)}</b>
            </div>`,
            )
            .join('')}
        </div>
        ${sell.ecom.note ? `<div class="geo-ecom-note">${ui.esc(sell.ecom.note)}</div>` : ''}
      </div>`
          : ''
      }

      <div class="geo-note">${ui.esc(sell.note || '')}</div>
    </section>`
        : ''
    }

    <!-- ⑦.6 媒体矩阵（通案 p31，含原图与平台偏好） -->
    ${
      media.groups
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">信源</div>
      <h2 class="geo-sec-t">${ui.esc(media.title || '权威信源矩阵')}</h2>
      <div class="geo-sec-d">${ui.esc(media.desc || '')}</div>

      <div class="geo-media">
        ${(media.groups || [])
          .map(
            (g) => `<div class="geo-media-card">
            <div class="geo-media-n">${ui.esc(g.n)}</div>
            <div class="geo-media-t">${ui.esc(g.t)}</div>
            <div class="geo-media-d">${ui.esc(g.d)}</div>
          </div>`,
          )
          .join('')}
      </div>
      <div class="geo-media-total">
        可触达 <b>${ui.esc(media.total || '')}</b> 权威媒体 · ${ui.esc(media.totalNote || '')}
      </div>

      ${
        media.prefs
          ? `<div class="geo-prefs">
        <div class="geo-prefs-t">基于不同大模型引用媒体偏好精准布局</div>
        ${(media.prefs || [])
          .map(
            (x) => `<div class="geo-pref-row">
            <span class="geo-pref-k">${ui.esc(x.platform)}</span>
            <span class="geo-pref-d">${ui.esc(x.d)}</span>
          </div>`,
          )
          .join('')}
      </div>`
          : ''
      }

      ${
        media.image?.src
          ? `<div class="geo-shot">
        <a href="${ui.esc(media.image.src)}" target="_blank" rel="noopener">
          <img src="${ui.esc(media.image.src)}" alt="${ui.esc(media.image.alt || '')}" loading="lazy">
        </a>
      </div>`
          : ''
      }
      <div class="geo-note">${ui.esc(media.note || '')}</div>
    </section>`
        : ''
    }

""" + anchor_compliance

s = s.replace(anchor_compliance, sell_block, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  views-geo.js 已按通案重排：大变局/实现逻辑/乱象/选型/资产化/售卖政策/媒体矩阵')
