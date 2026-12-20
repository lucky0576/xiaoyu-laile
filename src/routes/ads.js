/**
 * 广告位路由
 *
 * GET  /api/ads/config    公开：前端读取已开启的广告位配置
 * GET  /api/admin/ads     管理员：读取全部广告位配置
 * PUT  /api/admin/ads     管理员：保存广告位配置
 */
import { data, fail } from './_util.js';
import { requireAdmin } from '../services/auth.js';
import adsSvc from '../services/ads.js';

export default function registerAdsRoutes(app) {
  app.get('/api/ads/config', (req, res) => data(res, adsSvc.adsConfigPublic()));

  app.get('/api/admin/ads', (req, res) => {
    requireAdmin(req);
    return data(res, adsSvc.adminAdsSettings());
  });

  app.put('/api/admin/ads', (req, res) => {
    requireAdmin(req);
    try {
      return data(res, adsSvc.saveAdsSettings(req.body || {}));
    } catch (err) {
      return fail(res, err?.message || '保存失败', 400, 'bad_request');
    }
  });
}
