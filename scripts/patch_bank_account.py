# -*- coding: utf-8 -*-
"""
填入真实对公账户（杭州银行基本存款账户），
并在购买弹层加一键复制按钮。
"""
import io

# ============ ① company.js 填入账户 ============
p = 'public/static/company.js'
s = io.open(p, encoding='utf-8').read()

old = """    /** 对公银行转账 */
    bank: {
      enabled: true,
      bankName: '',        // 开户行，例：中国工商银行杭州滨江支行
      accountName: '杭州硕鱼科技有限公司',
      accountNo: '',       // 对公账号
      note: '转账时请在附言注明「单位名称 + 购买版本」',
    },"""
new = """    /** 对公银行转账（杭州银行基本存款账户，2026-11-30 开户） */
    bank: {
      enabled: true,
      bankName: '杭州银行股份有限公司杭州白马湖小微综合支行',
      accountName: '杭州硕鱼科技有限公司',
      accountNo: '3301041060010513343',
      /** 基本存款账户编号（银行核准号，对公转账可用） */
      accountCode: 'J9034228022101',
      note: '转账时请在附言注明「单位名称 + 购买版本」',
    },"""
assert old in s, 'bank block not found'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① 对公账户已填入')

# ============ ② 购买弹层：账户信息 + 复制按钮 ============
p = 'public/static/views-services.js'
s = io.open(p, encoding='utf-8').read()

old_bank = """        ? `<div class="buy-bank">
             <div class="buy-bank-row"><span>户名</span><b>${ui.esc(bank.accountName || COMPANY.name)}</b></div>
             <div class="buy-bank-row"><span>开户行</span><b>${ui.esc(bank.bankName)}</b></div>
             <div class="buy-bank-row"><span>账号</span><b class="buy-monos">${ui.esc(bank.accountNo)}</b></div>
             <div class="buy-bank-note">${ui.esc(bank.note || '')}</div>
           </div>`"""
new_bank = """        ? `<div class="buy-bank">
             <div class="buy-bank-row"><span>户名</span><b>${ui.esc(bank.accountName || COMPANY.name)}</b></div>
             <div class="buy-bank-row"><span>开户行</span><b>${ui.esc(bank.bankName)}</b></div>
             <div class="buy-bank-row">
               <span>账号</span>
               <b class="buy-monos">${ui.esc(bank.accountNo)}</b>
             </div>
             <div class="buy-bank-row">
               <span>操作</span>
               <button class="buy-copy" type="button" id="buy-copy-acct">📋 复制账号</button>
             </div>
             ${
               bank.accountCode
                 ? `<div class="buy-bank-row"><span>基本户核准号</span><b class="buy-monos">${ui.esc(bank.accountCode)}</b></div>`
                 : ''
             }
             <div class="buy-bank-note">${ui.esc(bank.note || '')}</div>
           </div>`"""
assert old_bank in s, 'bank render not found'
s = s.replace(old_bank, new_bank, 1)

# 在 openSheet 之后绑定复制按钮
old_sheet_tail = """        </div>`,
  });
}

"""
new_sheet_tail = """        </div>`,
  });

  /* 复制账号 */
  setTimeout(() => {
    const btn = document.getElementById('buy-copy-acct');
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const ok = await ui.copyText(bank.accountNo);
      ui.toast(ok ? '对公账号已复制' : '复制失败，请手动选择', ok ? 'success' : '');
    });
  }, 0);
}

"""
assert old_sheet_tail in s, 'openSheet tail not found'
s = s.replace(old_sheet_tail, new_sheet_tail, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('② 复制按钮已加')
