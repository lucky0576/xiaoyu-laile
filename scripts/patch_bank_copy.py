# -*- coding: utf-8 -*-
"""② 购买弹层：账户信息 + 复制按钮（修正锚点）"""
import io

p = 'public/static/views-services.js'
s = io.open(p, encoding='utf-8').read()

# 1) 银行信息渲染：加复制按钮与核准号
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
             ${
               bank.accountCode
                 ? `<div class="buy-bank-row"><span>基本户核准号</span><b class="buy-monos">${ui.esc(bank.accountCode)}</b></div>`
                 : ''
             }
             <div class="buy-bank-row buy-bank-act">
               <button class="buy-copy" type="button" id="buy-copy-acct">📋 复制账号</button>
               <button class="buy-copy buy-copy2" type="button" id="buy-copy-bank">📋 复制开户行</button>
             </div>
             <div class="buy-bank-note">${ui.esc(bank.note || '')}</div>
           </div>`"""
assert old_bank in s, 'bank render not found'
s = s.replace(old_bank, new_bank, 1)

# 2) 在 openSheet 之后绑定复制
old_tail = """      </div>`,
  });
}
"""
new_tail = """      </div>`,
  });

  /* 复制按钮 */
  setTimeout(() => {
    const bindCopy = (id, text, label) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('click', async () => {
        const ok = await ui.copyText(text);
        ui.toast(ok ? `${label}已复制` : '复制失败，请手动选择', ok ? 'success' : '');
      });
    };
    bindCopy('buy-copy-acct', bank.accountNo || '', '对公账号');
    bindCopy('buy-copy-bank', bank.bankName || '', '开户行');
  }, 0);
}
"""
assert old_tail in s, 'tail not found'
s = s.replace(old_tail, new_tail, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('② 复制按钮已加（账号 + 开户行）')
