/**
 * GEO 系统「⑦ 蚁小二」路由（管理员）
 *
 *   GET  /api/geo/yixiaoer/state   登录/连接状态 + 已授权平台账号
 *   POST /api/geo/yixiaoer/login   { apiKey } 保存并验证 API Key
 *   POST /api/geo/yixiaoer/logout  清除 API Key 配置
 */
import { httpError } from '../http/app.js';
import { data, fail, mustAuth, str } from './_util.js';
import yixiaoer from '../services/yixiaoer.js';

function mustAdmin(req) {
  const user = mustAuth(req);
  if (!user.isAdmin) throw httpError(403, '需要管理员权限');
  return user;
}

export default function registerYixiaoerRoutes(app) {
  app.get('/api/geo/yixiaoer/state', async (req, res) => {
    mustAdmin(req);
    try {
      return data(res, await yixiaoer.overview());
    } catch (e) {
      return fail(res, e.message || '读取蚁小二状态失败', 500, e.code || 'yixiaoer_state_failed');
    }
  });

  app.post('/api/geo/yixiaoer/login', async (req, res) => {
    mustAdmin(req);
    const apiKey = str(req.body && req.body.apiKey, 200).trim();
    try {
      const state = await yixiaoer.loginWithKey(apiKey);
      return data(res, state);
    } catch (e) {
      const status = e.code === 'bad_api_key' ? 400 : e.code === 'yixiaoer_not_installed' ? 503 : 400;
      return fail(res, e.message || '蚁小二登录失败', status, e.code || 'yixiaoer_login_failed');
    }
  });

  app.post('/api/geo/yixiaoer/logout', async (req, res) => {
    mustAdmin(req);
    try {
      return data(res, await yixiaoer.logout());
    } catch (e) {
      return fail(res, e.message || '清除蚁小二配置失败', 500, e.code || 'yixiaoer_logout_failed');
    }
  });

  return app;
}
