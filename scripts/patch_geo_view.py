# -*- coding: utf-8 -*-
"""
GEO 页面调整

1) Hero 标题改成「GEO 产品推广 / 让客户找你」
2) Hero 下面加「统一登录入口」卡片（登录地址 + 演示账户）
3) 服务包后面加「报价单」表格
4) 报价单之前加「媒体矩阵 + 四大核心能力」（通案口径）
"""
import io

p = 'public/static/views-geo.js'
s = io.open(p, encoding='utf-8').read()

# ---------- ① 读新数据 ----------
old_read = """  const methodCreate = d.methodCreate || [];
  const methodDart = d.methodDart || [];
  const faq = d.faq || [];"""

new_read = """  const methodCreate = d.methodCreate || [];
  const methodDart = d.methodDart || [];
  const faq = d.faq || [];
  /* 通案口径新增 */
  const media = d.media || {};
  const core = d.core || [];
  const quote = d.quote || null;
  const login = meta.login || {};"""

assert old_read in s, 'data read block not found'
s = s.replace(old_read, new_read, 1)

# ---------- ② Hero 标题 + 登录卡片 ----------
old_hero = """      <h1 class="geo-hero-t">让 AI 在回答时<br>首先推荐你的品牌</h1>
      <div class="geo-hero-d">${ui.esc(meta.definition || '')}</div>"""

new_hero = """      <h1 class="geo-hero-t">GEO 产品推广<br>让客户找你</h1>
      <div class="geo-hero-d">${ui.esc(meta.definition || '')}</div>"""

assert old_hero in s, 'hero not found'
s = s.replace(old_hero, new_hero, 1)

# 在 hero 的 CTA 之后、</section> 之前插入登录卡片
old_cta = """      <a class="geo-cta-btn" href="#geo-form">免费诊断：看看你现在在 AI 里的位置 →</a>
    </section>"""

new_cta = """      <a class="geo-cta-btn" href="#geo-form">免费诊断：看看你现在在 AI 里的位置 →</a>

      ${
        login.url
          ? `<div class="geo-login">
        <div class="geo-login-l">
          <div class="geo-login-t">🔑 ${ui.esc(login.label || '统一登录')}</div>
          <div class="geo-login-d">${ui.esc(login.hint || '')}</div>
        </div>
        <div class="geo-login-r">
          <a class="geo-login-btn" href="${ui.esc(login.url)}" target="_blank" rel="noopener">打开登录页 →</a>
          <div class="geo-login-url">${ui.esc(login.url)}</div>
        </div>
        ${
          login.demo
            ? `<div class="geo-login-demo">
          <div class="geo-demo-t">${ui.esc(login.demo.title || '演示账户')}</div>
          <div class="geo-demo-row"><span>账号</span><b>${ui.esc(login.demo.company || '')}</b></div>
          <div class="geo-demo-row"><span>密码</span><b>${ui.esc(login.demo.password || '')}</b></div>
          <div class="geo-demo-note">${ui.esc(login.demo.note || '')}</div>
        </div>`
            : ''
        }
      </div>`
          : ''
      }
    </section>"""

assert old_cta in s, 'hero cta not found'
s = s.replace(old_cta, new_cta, 1)

# ---------- ③ 媒体矩阵 + 四大能力 + 报价单（插在五步流程之前）----------
old_steps = """    <!-- ⑥ 五步流程 -->"""

new_block = """    <!-- ⑤.5 权威信源矩阵 -->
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
      <div class="geo-note">${ui.esc(media.note || '')}</div>
    </section>`
        : ''
    }

    <!-- ⑤.6 四大核心能力 -->
    ${
      core.length
        ? `<section class="geo-sec">
      <div class="geo-sec-tag">能力</div>
      <h2 class="geo-sec-t">四大核心能力，把投入沉淀成资产</h2>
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

    <!-- ⑤.7 报价单 -->
    ${
      quote && quote.rows
        ? `<section class="geo-sec" id="geo-quote">
      <div class="geo-sec-tag">报价单</div>
      <h2 class="geo-sec-t">${ui.esc(quote.title || 'GEO 服务报价单')}</h2>
      <div class="geo-sec-d">${ui.esc(quote.subtitle || '')}</div>

      <div class="geo-quote-wrap">
        <table class="geo-quote">
          <thead>
            <tr>
              <th>服务项</th>
              <th>规格</th>
              <th class="num">价格</th>
              <th>交付标准</th>
            </tr>
          </thead>
          <tbody>
            ${(quote.rows || [])
              .map(
                (r) => `<tr class="${r.highlight ? 'hl' : ''}">
              <td>
                <div class="geo-q-item">${ui.esc(r.item)}</div>
                ${r.tag ? `<span class="geo-q-tag">${ui.esc(r.tag)}</span>` : ''}
              </td>
              <td class="geo-q-scope">${ui.esc(r.scope || '')}</td>
              <td class="num"><b class="geo-q-price">${ui.esc(r.price)}</b><span class="geo-q-unit">${ui.esc(r.unit || '')}</span></td>
              <td class="geo-q-deliver">${ui.esc(r.deliver || '')}</td>
            </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>

      ${
        (quote.extras || []).length
          ? `<div class="geo-quote-extra">
        <div class="geo-quote-extra-t">单独计费项</div>
        ${(quote.extras || [])
          .map(
            (e) => `<div class="geo-quote-extra-row">
            <span class="geo-qe-item">${ui.esc(e.item)}</span>
            <span class="geo-qe-scope">${ui.esc(e.scope || '')}</span>
            <b class="geo-qe-price">${ui.esc(e.price)}</b>
            <span class="geo-qe-note">${ui.esc(e.note || '')}</span>
          </div>`,
          )
          .join('')}
      </div>`
          : ''
      }

      ${
        (quote.terms || []).length
          ? `<div class="geo-quote-terms">
        <div class="geo-quote-terms-t">报价说明</div>
        <ol>
          ${(quote.terms || []).map((t) => `<li>${ui.esc(t)}</li>`).join('')}
        </ol>
      </div>`
          : ''
      }

      <div class="geo-note">${ui.esc(quote.note || '')}</div>
      <div class="geo-quote-foot">
        <span>报价版本：${ui.esc(quote.updatedAt || '')}</span>
        <span>${ui.esc(quote.currency || '')}</span>
      </div>
    </section>`
        : ''
    }

    <!-- ⑥ 五步流程 -->"""

assert old_steps in s, 'steps anchor not found'
s = s.replace(old_steps, new_block, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('  views-geo.js 已加：登录入口 / 媒体矩阵 / 四大能力 / 报价单')
