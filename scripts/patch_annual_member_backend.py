# -*- coding: utf-8 -*-
"""
任务 2：服务商拿货价不公开，仅「年度会员」可见
1. 用户模型加 annualMember / annualMemberUntil
2. 管理员端点：设置年度会员
3. 前端 api 客户端
4. 企业服务页按身份显隐拿货价
5. 新增管理员「年度会员管理」页
"""
import io

# ============ ① 用户模型 ============
p = 'src/services/auth.js'
s = io.open(p, encoding='utf-8').read()

old = """    verified: false,
    level: 'free',
      levelExpiresAt: '',"""
new = """    verified: false,
    level: 'free',
      levelExpiresAt: '',
    // 年度会员：购买任意一档年付订阅后由管理员开通，可查看服务商拿货价
    annualMember: false,
    annualMemberUntil: '',
    annualPlan: '',"""
assert old in s, 'createUser fields not found'
s = s.replace(old, new, 1)

# 白名单加 annualMember（管理员列表要用）
old2 = """  'verified',
  'level',
  'createdAt',"""
new2 = """  'verified',
  'level',
  'annualMember',
  'annualMemberUntil',
  'annualPlan',
  'createdAt',"""
assert old2 in s, 'PUBLIC_USER_FIELDS not found'
s = s.replace(old2, new2, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('① 用户模型已加 annualMember')

# ============ ② 管理员端点 ============
p = 'src/routes/admin.js'
s = io.open(p, encoding='utf-8').read()

old = """  app.get('/api/admin/listings', (req, res) => {"""
new = """  app.post('/api/admin/users/:id/annual-member', (req, res) => {
    requireAdmin(req);
    const user = users().get(req.params.id);
    if (!user) throw httpError(404, '用户不存在');
    const on = bool(req.body?.annualMember);
    const plan = String(req.body?.annualPlan || '').trim();
    const until = String(req.body?.annualMemberUntil || '').trim();
    const patch = {
      annualMember: on,
      annualPlan: on ? plan : '',
      annualMemberUntil: on ? until : '',
    };
    const updated = users().update(user.id, patch);
    return data(res, {
      user: publicUser(updated),
      annualMember: Boolean(updated.annualMember),
      annualMemberUntil: updated.annualMemberUntil || '',
      annualPlan: updated.annualPlan || '',
    });
  });

  app.get('/api/admin/listings', (req, res) => {"""
assert old in s, 'admin listings anchor not found'
s = s.replace(old, new, 1)

# 用户列表带上年度会员字段
old2 = "items: items.slice((page - 1) * pageSize, page * pageSize).map((u) => ({ ...publicUser(u), phone: u.phone, email: u.email, status: u.status, isAdmin: Boolean(u.isAdmin) })),"
new2 = "items: items.slice((page - 1) * pageSize, page * pageSize).map((u) => ({ ...publicUser(u), phone: u.phone, email: u.email, status: u.status, isAdmin: Boolean(u.isAdmin), annualMember: Boolean(u.annualMember), annualMemberUntil: u.annualMemberUntil || '', annualPlan: u.annualPlan || '' })),"
assert old2 in s, 'user list map not found'
s = s.replace(old2, new2, 1)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('② 管理员端点已加')

# ============ ③ 前端 api 客户端 ============
p = 'public/static/api.js'
s = io.open(p, encoding='utf-8').read()
old = "  adminSetUserStatus: (id, status) => api.post(`/api/admin/users/${id}/status`, { status }),"
new = """  adminSetUserStatus: (id, status) => api.post(`/api/admin/users/${id}/status`, { status }),
  adminSetAnnualMember: (id, payload) => api.post(`/api/admin/users/${id}/annual-member`, payload),"""
assert old in s, 'api adminSetUserStatus not found'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('③ api 客户端已加')
