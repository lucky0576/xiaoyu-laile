/**
 * 小鱼来了 — 前端 API 客户端
 */
const TOKEN_KEY = 'xyl_token';
const USER_KEY = 'xyl_user';

export const store = {
  get token() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  },
  set token(v) {
    try { v ? localStorage.setItem(TOKEN_KEY, v) : localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
  },
  get user() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch { return null; }
  },
  set user(v) {
    try { v ? localStorage.setItem(USER_KEY, JSON.stringify(v)) : localStorage.removeItem(USER_KEY); } catch { /* ignore */ }
  },
  clear() {
    this.token = '';
    this.user = null;
  },
};

export function isLoggedIn() {
  return Boolean(store.token);
}

function authHeaders() {
  const t = store.token;
  return t ? { Authorization: `Bearer ${t}` } : {};
}

function qs(query) {
  if (!query) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue;
    p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function request(method, path, opts = {}) {
  const { body, form, query, headers = {}, signal } = opts;
  const init = {
    method,
    headers: { ...authHeaders(), ...headers },
    credentials: 'same-origin',
    signal,
  };
  if (form) init.body = form;
  else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(path + qs(query), init);
  } catch (err) {
    if (err && err.name === 'AbortError') throw err;
    throw new ApiError('网络连接失败，请检查网络后重试', 0, 'network');
  }

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  const failed = !res.ok || (json && json.ok === false);
  if (failed) {
    const message = (json && (json.error || json.message)) || `请求失败（${res.status}）`;
    const err = new ApiError(message, res.status, json && json.code);
    if (res.status === 401) {
      store.clear();
      window.dispatchEvent(new CustomEvent('xyl:unauthorized', { detail: err }));
    }
    throw err;
  }
  return json && Object.prototype.hasOwnProperty.call(json, 'data') ? json.data : json;
}

export const api = {
  get: (path, query, opts) => request('GET', path, { ...opts, query }),
  post: (path, body, opts) => request('POST', path, { ...opts, body }),
  put: (path, body, opts) => request('PUT', path, { ...opts, body }),
  del: (path, query, opts) => request('DELETE', path, { ...opts, query }),

  /**
   * 带进度的文件上传。
   *
   * 关键：必须保证 Promise **一定会 settle**。
   * 原来没有 timeout、没有 onabort / ontimeout，服务端一旦不响应
   * （例如超限时直接掐断连接），这个 Promise 就永远挂着 ——
   * 用户看到的现象就是「上传 100% 后无反应」。
   *
   * @param {number} timeoutMs 从「字节发完」开始算的等待上限
   */
  upload(path, formData, { onProgress, onPhase, timeoutMs = 180000 } = {}) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let settled = false;
      let sent = false;
      let timer = null;

      const finish = (fn, arg) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        fn(arg);
      };
      const arm = () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          try {
            xhr.abort();
          } catch {
            /* ignore */
          }
          finish(reject, new ApiError('服务端处理超时，请重试或换小一点的文件', 0, 'timeout'));
        }, timeoutMs);
      };

      xhr.open('POST', path, true);
      xhr.withCredentials = true;
      const t = store.token;
      if (t) xhr.setRequestHeader('Authorization', `Bearer ${t}`);

      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable) return;
        const pct = Math.round((e.loaded / e.total) * 100);
        if (onProgress) onProgress(pct);
        // 每收到一次进度就续期：只有真正卡住不动才超时，
        // 慢网传大视频不该因为「传得久」被判失败
        if (!sent) arm();
        // 字节发完了，但服务端还要解析文档（PDF/Word 提取文字），
        // 这段时间界面不能只停在 100% 不动 —— 会让人以为卡死
        if (pct >= 100 && !sent) {
          sent = true;
          if (onPhase) onPhase('parsing');
        }
      };
      xhr.upload.onload = () => {
        if (!sent) {
          sent = true;
          if (onPhase) onPhase('parsing');
        }
        arm();
      };

      xhr.onload = () => {
        let json = null;
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          /* ignore */
        }
        if (xhr.status >= 200 && xhr.status < 300 && json && json.ok !== false) {
          finish(resolve, json && Object.prototype.hasOwnProperty.call(json, 'data') ? json.data : json);
        } else {
          const msg = (json && json.error) || `上传失败（${xhr.status}）`;
          if (xhr.status === 401) store.clear();
          finish(reject, new ApiError(msg, xhr.status, json && json.code));
        }
      };
      xhr.onerror = () => finish(reject, new ApiError('上传失败，请检查网络', 0, 'network'));
      xhr.ontimeout = () => finish(reject, new ApiError('上传超时', 0, 'timeout'));
      xhr.onabort = () => finish(reject, new ApiError('上传已取消', 0, 'aborted'));

      // 兜底：即使 onprogress 一次都没触发（例如 0 字节或浏览器不支持），也不能永远挂着
      arm();
      xhr.send(formData);
    });
  },

  /* ---------------------------------------------------------------- */
  /* 上传单个文件：小文件一次传，大文件自动分片                          */
  /* ---------------------------------------------------------------- */

  /**
   * Cloudflare 隧道对单个请求有 100 秒等待上限，超时回报 524。
   * 12MB 的资料在 1Mbps 上行下正好约 100 秒 —— 用户看到的就是
   * 「进度 100%，上传失败（524）」。
   * 超过阈值的文件自动切成 2MB 分片，每片远低于上限。
   */
  CHUNK_THRESHOLD: 2 * 1024 * 1024,

  /** 上传一个分片（原始二进制），带进度 */
  _putChunk(uploadId, index, blob, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let settled = false;
      const done = (fn, arg) => {
        if (settled) return;
        settled = true;
        fn(arg);
      };
      xhr.open('POST', `/api/files/chunk/${uploadId}/${index}`, true);
      xhr.withCredentials = true;
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      const t = store.token;
      if (t) xhr.setRequestHeader('Authorization', `Bearer ${t}`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        let json = null;
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          /* ignore */
        }
        if (xhr.status >= 200 && xhr.status < 300 && json && json.ok !== false) {
          done(resolve, json.data || json);
        } else {
          done(reject, new ApiError((json && json.error) || `分片上传失败（${xhr.status}）`, xhr.status, json && json.code));
        }
      };
      xhr.onerror = () => done(reject, new ApiError('分片上传失败，请检查网络', 0, 'network'));
      xhr.ontimeout = () => done(reject, new ApiError('分片上传超时', 0, 'timeout'));
      xhr.onabort = () => done(reject, new ApiError('分片上传已取消', 0, 'aborted'));
      xhr.send(blob);
    });
  },

  /**
   * 上传单个文件（自动选择直传或分片）。
   * @returns {Promise<{files:Array}>} 与 /api/files 一致
   */
  async uploadFile(file, { onProgress, onPhase } = {}) {
    const threshold = this.CHUNK_THRESHOLD;
    if (!file || file.size <= threshold) {
      const fd = new FormData();
      fd.append('file', file, file.name);
      return this.upload('/api/files', fd, { onProgress, onPhase });
    }

    // ---- 分片 ----
    let init = null;
    try {
      init = await this.post('/api/files/chunk/init', {
        name: file.name,
        size: file.size,
        mime: file.type || 'application/octet-stream',
      });
    } catch (err) {
      // 服务端不支持分片时退回直传，别让用户卡死
      const fd = new FormData();
      fd.append('file', file, file.name);
      return this.upload('/api/files', fd, { onProgress, onPhase });
    }

    const { uploadId, chunkSize } = init;
    const total = Math.max(1, Math.ceil(file.size / chunkSize));

    /*
     * 并行上传分片。
     *
     * 为什么要并行：服务器到大陆的链路丢包严重（实测单连接只有 1–4 KB/s），
     * 单条 TCP 连接在丢包下会被拥塞控制压到极低吞吐。
     * 开 3 条连接一起传，吞吐通常能到单条的 2–3 倍。
     * 并发数不宜再高：手机上行带宽有限，太多连接反而互相抢。
     */
    const CONCURRENCY = Math.min(3, total);
    const chunkPercent = new Array(total).fill(0);
    let finished = 0;

    const report = () => {
      if (!onProgress) return;
      let sum = 0;
      for (let i = 0; i < total; i++) {
        const size = Math.min(chunkSize, file.size - i * chunkSize);
        sum += (size * chunkPercent[i]) / 100;
      }
      onProgress(Math.min(99, Math.round((sum / file.size) * 100)));
    };

    const uploadChunk = async (i) => {
      const start = i * chunkSize;
      const blob = file.slice(start, Math.min(start + chunkSize, file.size));
      let lastErr = null;
      // 单片失败自动重试 3 次（丢包链路上很常见）
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          await this._putChunk(uploadId, i, blob, (pct) => {
            chunkPercent[i] = pct;
            report();
          });
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          await new Promise((r) => setTimeout(r, 600 * (attempt + 1) * 2));
        }
      }
      if (lastErr) throw lastErr;
      chunkPercent[i] = 100;
      finished += 1;
      report();
    };

    try {
      let next = 0;
      let failed = null;
      const worker = async () => {
        for (;;) {
          if (failed) return;
          const i = next++;
          if (i >= total) return;
          try {
            await uploadChunk(i);
          } catch (err) {
            failed = err;
            return;
          }
        }
      };
      await Promise.all(Array.from({ length: CONCURRENCY }, worker));
      if (failed) throw failed;
      void finished;

      // 字节都到了，接下来是服务端合并 + 解析
      if (onPhase) onPhase('parsing');
      const res = await this.post(`/api/files/chunk/${uploadId}/complete`, {});
      if (onProgress) onProgress(100);
      return res;
    } catch (err) {
      // 失败就清掉服务端分片，避免残留占空间
      try {
        await this.del(`/api/files/chunk/${uploadId}`);
      } catch {
        /* ignore */
      }
      throw err;
    }
  },

  /** 把对象转成 FormData（数组自动 JSON 化，文件单独 append） */  form(fields = {}, files = []) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) {
      if (v === undefined || v === null) continue;
      if (Array.isArray(v) || typeof v === 'object') fd.append(k, JSON.stringify(v));
      else fd.append(k, String(v));
    }
    for (const f of files) {
      if (!f) continue;
      if (f.file) fd.append(f.field || 'file', f.file, f.file.name);
      else fd.append(f.field || 'file', f);
    }
    return fd;
  },
};

/* ------------------------------------------------------------------ */
/* 业务接口封装                                                        */
/* ------------------------------------------------------------------ */
export const service = {
  health: () => api.get('/api/health'),
  site: () => api.get('/api/site'),
  stats: () => api.get('/api/stats'),
  listingsCategoryCounts: () => api.get('/api/listings/category-counts'),
  taxonomy: () => api.get('/api/taxonomy'),
  taxonomySearch: (q) => api.get('/api/taxonomy/search', { q }),
  suggest: (q) => api.get('/api/search/suggest', { q }),
  cases: () => api.get('/api/cases'),

  me: () => api.get('/api/auth/me'),
  // 本地缓存的当前用户（不发请求）。用于渲染时判断「这条内容是不是我发的」，
  // 需要最新资料时用 me()/myProfile() 重新拉。
  meCached: () => store.user,
  myProfile: () => api.get('/api/users/me'),
  updateProfile: (body) => api.put('/api/users/me', body),
  user: (id) => api.get(`/api/users/${encodeURIComponent(id)}`),
  users: (query) => api.get('/api/users', query),
  uploadAssets: (fd, opts) => api.upload('/api/users/me/assets', fd, opts),
  myShortVideoSettings: () => api.get('/api/users/me/short-video-settings'),
  saveShortVideoSettings: (fd, opts) => api.upload('/api/users/me/short-video-settings', fd, { timeoutMs: 240000, ...(opts || {}) }),
  deleteShortVideoSettings: () => api.del('/api/users/me/short-video-settings'),
  submitMyQualification: (fd, opts) => api.upload('/api/users/me/qualification', fd, opts),
  myQualification: () => api.get('/api/users/me/qualification'),

  // 实名认证：个人身份证 / 企业营业执照 + AI 征信审核
  verificationMeta: () => api.get('/api/verification/meta'),
  myVerification: () => api.get('/api/users/me/verification'),
  submitVerification: (fd, opts) => api.upload('/api/users/me/verification', fd, opts),
  reviewVerification: (userId, body) => api.post(`/api/users/${userId}/verification/review`, body),
  adminVerifications: (status) => api.get('/api/admin/verifications', { status }),

  smsSend: (phone, purpose) => api.post('/api/auth/sms/send', { phone, purpose }),
  smsLogin: (body) => api.post('/api/auth/sms/login', body),
  captcha: () => api.get('/api/auth/captcha'),
  authExists: (account, captcha) =>
    api.post('/api/auth/exists', {
      account,
      captchaId: captcha?.id || '',
      captchaCode: captcha?.code || '',
    }),
  phoneRegister: (body) => api.post('/api/auth/phone/register', body),
  phoneLogin: (body) => api.post('/api/auth/phone/login', body),
  mailSend: (email, purpose) => api.post('/api/auth/email/send-code', { email, purpose }),
  mailRegister: (body) => api.post('/api/auth/email/register', body),
  mailLogin: (body) => api.post('/api/auth/email/login', body),
  wechatUrl: (mode) => api.get('/api/auth/wechat/url', { mode }),
  wechatLogin: (body) => api.post('/api/auth/wechat/login', body),
  wechatDemo: (body) => api.post('/api/auth/wechat/demo', body),

  /* 抖音登录 / 注册：未配置开放平台应用时走 demo */
  douyinUrl: (redirect) => api.get('/api/auth/douyin/url', redirect ? { redirect } : undefined),
  douyinLogin: (body) => api.post('/api/auth/douyin/login', body),
  douyinDemo: (body) => api.post('/api/auth/douyin/demo', body),

  // 绑定微信（已有账号挂上微信，不用重新注册）
  wechatBindStatus: () => api.get('/api/users/me/wechat'),
  wechatBindUrl: (mode, redirect) => api.get('/api/auth/wechat/bind/url', { mode, redirect }),
  wechatBind: (body) => api.post('/api/auth/wechat/bind', body),
  wechatBindDemo: (body) => api.post('/api/auth/wechat/bind/demo', body),
  wechatUnbind: () => api.post('/api/auth/wechat/unbind', {}),

  /* ---------------- 账号绑定 / 通讯地址 ---------------- */
  bindings: () => api.get('/api/users/me/bindings'),
  emailBindSendCode: (email) => api.post('/api/users/me/email/send-code', { email }),
  // 管理员：发一封测试邮件确认 SMTP 通道是否真的通
  adminMailTest: (body) => api.post('/api/admin/mail/test', body || {}),
  emailBind: (body) => api.post('/api/users/me/email/bind', body),
  emailUnbind: () => api.post('/api/users/me/email/unbind', {}),
  saveAddress: (body) => api.put('/api/users/me/address', body),
  clearAddress: () => api.post('/api/users/me/address/clear', {}),
  bindMp: (body) => api.post('/api/users/me/bind/mp', body || {}),
  bindDouyin: (body) => api.post('/api/users/me/bind/douyin', body || {}),
  unbind: (type) => api.post(`/api/users/me/bind/${encodeURIComponent(type)}/unbind`, {}),

  logout: () => api.post('/api/auth/logout', {}),
  // 注销账号（公安安全评估第 4 项「删除权」）：需传 confirm: '注销' 二次确认
  closeAccount: (body) => api.post('/api/users/me/close', body || { confirm: '注销' }),

  listings: (query) => api.get('/api/listings', query),
  listing: (id) => api.get(`/api/listings/${id}`),
  requestFileAccess: (id) => api.post(`/api/listings/${id}/file-access/request`, {}),
  fileAccessStatus: (id) => api.get(`/api/listings/${id}/file-access`),
  fileAccessRequests: (id) => api.get(`/api/listings/${id}/file-access/requests`),
  respondFileAccess: (id, userId, body) => api.post(`/api/listings/${id}/file-access/${encodeURIComponent(userId)}/respond`, body),
  revokeFileAccess: (id, userId) => api.post(`/api/listings/${id}/file-access/${encodeURIComponent(userId)}/revoke`, {}),
  requestAiAccess: (id) => api.post(`/api/listings/${id}/ai-access/request`, {}),
  aiAccessStatus: (id) => api.get(`/api/listings/${id}/ai-access`),
  aiAccessRequests: (id) => api.get(`/api/listings/${id}/ai-access/requests`),
  respondAiAccess: (id, userId, body) => api.post(`/api/listings/${id}/ai-access/${encodeURIComponent(userId)}/respond`, body),
  revokeAiAccess: (id, userId) => api.post(`/api/listings/${id}/ai-access/${encodeURIComponent(userId)}/revoke`, {}),
  myListings: (query) => api.get('/api/my/listings', query),
  mySummary: () => api.get('/api/my/listings/summary'),
  myOverview: () => api.get('/api/my/overview'),
  myRegistrations: () => api.get('/api/my/registrations'),
  createListing: (fd, opts) => api.upload('/api/listings', fd, opts),
  updateListing: (id, body) => api.put(`/api/listings/${id}`, body),
  deleteListing: (id) => api.del(`/api/listings/${id}`),
  publishListing: (id, days) => api.post(`/api/listings/${id}/publish`, { days }),
  renewListing: (id, days) => api.post(`/api/listings/${id}/renew`, { days }),
  makeShort: (id, body) => api.post('/api/listings/' + id + '/make-short', body || {}),
  /* 单条信息 → 公众号图文 / 视频号文案 */
  mpListingArticle: (id, body) => api.post('/api/listings/' + id + '/mp-article', body || {}),
  mpListingPush: (id, body) => api.post('/api/listings/' + id + '/mp-push', body || {}),
  shortCaption: (id) => api.get('/api/listings/' + id + '/short-caption'),
  closeListing: (id, reason) => api.post(`/api/listings/${id}/close`, { reason }),
  likeListing: (id) => api.post(`/api/listings/${id}/like`, {}),
  regenerate: (id, body) => api.post(`/api/listings/${id}/regenerate`, body || {}),
  aiSummarize: (fd, opts) => api.upload('/api/ai/summarize', fd, opts),
  aiPreview: (fd, opts) => api.upload('/api/ai/preview', fd, opts),

  comments: (id, query) => api.get(`/api/listings/${id}/comments`, query),
  addComment: (id, fd, opts) => api.upload(`/api/listings/${id}/comments`, fd, opts),
  deleteComment: (id) => api.del(`/api/comments/${id}`),
  addFollowUp: (id, fd, opts) => api.upload(`/api/listings/${id}/follow-ups`, fd, opts),
  pipeline: (id) => api.get(`/api/listings/${id}/pipeline`),
  advancePipeline: (id, fd, opts) => api.upload(`/api/listings/${id}/pipeline`, fd, opts),
  confirmStage: (id, body) => api.post(`/api/listings/${id}/pipeline/confirm`, body),

  // 阶段 2：上传资质审核
  listingQualification: (id) => api.get(`/api/listings/${id}/qualification`),
  submitListingQualification: (id, fd, opts) => api.upload(`/api/listings/${id}/qualification`, fd, opts),
  reviewListingQualification: (id, body) => api.post(`/api/listings/${id}/qualification/review`, body),

  // 阶段 4/5/7：邀请函 / 居间协议 / 合同要点
  document: (id, kind, query) => api.get(`/api/listings/${id}/document/${kind}`, query),

  // 案例参考（联网检索，未配置时回退内置行业基准）
  listingCases: (id) => api.get(`/api/listings/${id}/cases`),
  refreshCases: (id) => api.post(`/api/listings/${id}/cases/refresh`, {}),
  searchStatus: () => api.get('/api/search-status'),
  // 前端版本号（排查浏览器是否在用旧缓存）
  version: () => api.get('/api/version'),
  // AI 设置（管理端在线配置 DeepSeek 等）
  adminAi: () => api.get('/api/admin/ai'),
  saveAdminAi: (body) => api.put('/api/admin/ai', body),
  clearAdminAi: () => api.del('/api/admin/ai'),
  testAdminAi: (body) => api.post('/api/admin/ai/test', body),
  // 保密附件：用查看密码换取短时效令牌
  unlockFiles: (id, password) => api.post(`/api/listings/${id}/files/unlock`, { password }),
  fileAccess: (id, token) => api.get(`/api/listings/${id}/files/access`, token ? { t: token } : undefined),
  dock: (id, note) => api.post(`/api/listings/${id}/dock`, { note }),
  registerEvent: (id, body) => api.post(`/api/listings/${id}/register`, body),
  auditRegistration: (id, regId, action, note) =>
    api.post(`/api/listings/${id}/registrations/${regId}/audit`, { action, note }),
  registrations: (id) => api.get(`/api/listings/${id}/registrations`),
  share: (id) => api.get(`/api/listings/${id}/share`),
  recordShare: (id, channel) => api.post(`/api/listings/${id}/share`, { channel }),
  wechatShare: (id, url) => api.get('/api/wechat/share-config', { id, url }),
  wechatStatus: () => api.get('/api/wechat/status'),
  wechatJsConfig: (url) => api.get('/api/wechat/jsconfig', { url }),

  /* 公众号双号凭据（后台可填，不用改服务器 .env） */
  mpAccounts: () => api.get('/api/mp/accounts'),
  adminMpAccounts: () => api.get('/api/admin/mp/accounts'),
  saveAdminMpAccount: (account, body) => api.put(`/api/admin/mp/accounts/${account}`, body),
  clearAdminMpAccount: (account) => api.del(`/api/admin/mp/accounts/${account}`),
  testAdminMpAccount: (account) => api.post(`/api/admin/mp/accounts/${account}/test`, {}),
  qrUrl: (text, size) => `/api/share/qrcode?text=${encodeURIComponent(text)}&size=${size || 320}`,

  follow: (targetType, targetId, meta) => api.post('/api/follow', { targetType, targetId, meta }),
  unfollow: (targetType, targetId) => api.del('/api/follow', { targetType, targetId }),
  follows: (type) => api.get('/api/follows', { type }),
  notifications: (query) => api.get('/api/notifications', query),
  unread: () => api.get('/api/notifications/unread'),
  readNotifications: (ids) => api.post('/api/notifications/read', { ids }),

  contacts: (query) => api.get('/api/contacts', query),
  createContact: (body) => api.post('/api/contacts', body),
  importContacts: (source, contacts) => api.post('/api/contacts/import', { source, contacts }),
  inviteContact: (id, message) => api.post(`/api/contacts/${id}/invite`, { message }),
  inviteBatch: (ids, message) => api.post('/api/contacts/invite-batch', { ids, message }),
  deleteContact: (id) => api.del(`/api/contacts/${id}`),

  rooms: () => api.get('/api/chat/rooms'),
  room: (id) => api.get(`/api/chat/rooms/${id}`),
  createRoom: (body) => api.post('/api/chat/rooms', body),
  messages: (id, query) => api.get(`/api/chat/rooms/${id}/messages`, query),
  sendMessage: (id, fd, opts) => api.upload(`/api/chat/rooms/${id}/messages`, fd, opts),
  addMembers: (id, userIds) => api.post(`/api/chat/rooms/${id}/members`, { userIds }),
  readRoom: (id) => api.post(`/api/chat/rooms/${id}/read`, {}),

  meetings: () => api.get('/api/meetings'),
  createMeeting: (body) => api.post('/api/meetings', body),
  meeting: (id) => api.get(`/api/meetings/${id}`),
  joinMeeting: (id, body) => api.post(`/api/meetings/${id}/join`, body || {}),
  leaveMeeting: (id) => api.post(`/api/meetings/${id}/leave`, {}),
  endMeeting: (id) => api.post(`/api/meetings/${id}/end`, {}),
  transcript: (id, chunks) => api.post(`/api/meetings/${id}/transcript`, { chunks }),
  minutes: (id) => api.post(`/api/meetings/${id}/minutes`, {}),
  confirmMinutes: (id, body) => api.post(`/api/meetings/${id}/minutes/confirm`, body),
  signal: (id, payload) => api.post(`/api/meetings/${id}/signal`, payload),
  uploadRecording: (id, fd, opts) => api.upload(`/api/meetings/${id}/recording`, fd, opts),

  // --- 会议号 / 邀请 / 主持人控制 ---
  lookupMeeting: (number) => api.get('/api/meetings/lookup', { number }),
  joinByNumber: (body) => api.post('/api/meetings/join', body),
  meetingInvite: (id) => api.get(`/api/meetings/${id}/invite`),
  meetingState: (id, patch) => api.post(`/api/meetings/${id}/state`, patch),
  meetingSettings: (id, patch) => api.post(`/api/meetings/${id}/settings`, patch),
  meetingMuteAll: (id) => api.post(`/api/meetings/${id}/mute-all`, {}),
  meetingKick: (id, userId) => api.post(`/api/meetings/${id}/kick`, { userId }),
  meetingChat: (id, query) => api.get(`/api/meetings/${id}/chat`, query),
  sendMeetingChat: (id, text) => api.post(`/api/meetings/${id}/chat`, { text }),

  // --- 群聊邀请 / 公告 ---
  roomInvite: (id) => api.get(`/api/chat/rooms/${id}/invite`),
  roomPreview: (id) => api.get(`/api/chat/rooms/${id}/preview`),
  roomJoin: (id, invite) => api.post(`/api/chat/rooms/${id}/join`, { invite: invite || '' }),
  setAnnouncement: (id, text) => api.post(`/api/chat/rooms/${id}/announcement`, { text }),

  // --- 短视频 / 直播 ---
  feeds: (query) => api.get('/api/feeds', query),
  myFeeds: () => api.get('/api/my/feeds'),
  /** 我的视频：所有已发布的短视频（scope=all）或我发布的（scope=mine） */
  myVideos: (query) => api.get('/api/my/videos', query),
  feed: (id) => api.get(`/api/feeds/${id}`),
  createFeed: (fd, opts) => api.upload('/api/feeds', fd, { timeoutMs: 600000, ...(opts || {}) }),
  /**
   * 建短视频/直播：文件先走分片上传拿到 fileId，再用这个 JSON 接口建记录。
   * 原来的做法是把视频塞进 multipart 一次性 POST ——
   * 几十 MB 的视频在手机上行下必然超时（nginx 30 秒无数据就 408）。
   */
  createFeedJson: (body) => api.post('/api/feeds', body),
  updateFeed: (id, body) => api.put(`/api/feeds/${id}`, body),
  removeFeed: (id) => api.del(`/api/feeds/${id}`),
  likeFeed: (id) => api.post(`/api/feeds/${id}/like`, {}),
  viewFeed: (id) => api.post(`/api/feeds/${id}/view`, {}),
  liveInfo: (id) => api.get(`/api/feeds/${id}/live`),
  liveHeartbeat: (id) => api.get(`/api/feeds/${id}/live/heartbeat`),
  startLive: (id, body) => api.post(`/api/feeds/${id}/live/start`, body || {}),
  endLive: (id) => api.post(`/api/feeds/${id}/live/end`, {}),
  feedShare: (id) => api.get(`/api/feeds/${id}/share`),
  feedAiTitle: (body) => api.post('/api/feeds/ai-title', body),
  aiContact: (text) => api.post('/api/ai/contact', { text }),
  aiContactImage: (images) => api.post('/api/ai/contact-image', { images }),
  broadcastText: (body) => api.post('/api/broadcast/text', body),
  broadcastWecomStatus: () => api.get('/api/broadcast/wecom'),
  broadcastWecom: (body) => api.post('/api/broadcast/wecom', body),
  broadcastPick: (body) => api.post('/api/broadcast/pick', body),
  broadcastImage: (payload) => api.post('/api/broadcast/image', payload),
  adminAlerts: () => api.get('/api/admin/alerts'),
  broadcastSaved: () => api.get('/api/broadcast/saved'),
  contestList: () => api.get('/api/contest/list'),
  fundsList: () => api.get('/api/funds/list'),
  contestFollows: () => api.get('/api/contest/follows'),
  contestFollow: (id, on) => api.post('/api/contest/follow', { id, on }),

  /* ---------------- 杭州 AI+X 场景供需对接 ---------------- */
  hangzhouMeta: () => api.get('/api/hangzhou/meta'),
  hangzhouNeeds: (query) => api.get('/api/hangzhou/needs', query),
  hangzhouNeed: (id) => api.get(`/api/hangzhou/needs/${encodeURIComponent(id)}`),
  hangzhouNeedMatch: (id) => api.get(`/api/hangzhou/needs/${encodeURIComponent(id)}/match`),
  hangzhouCaps: (query) => api.get('/api/hangzhou/caps', query),
  hangzhouCap: (id) => api.get(`/api/hangzhou/caps/${encodeURIComponent(id)}`),
  hangzhouCapMatch: (id) => api.get(`/api/hangzhou/caps/${encodeURIComponent(id)}/match`),
  hangzhouBaiduScenes: () => api.get('/api/hangzhou/baidu-scenes'),
  hangzhouScenesRecent: (query) => api.get('/api/hangzhou/scenes-recent', query),
  robotPatents: (query) => api.get('/api/robot-patents', query),
  adminBaiduScenesSave: (body) => api.post('/api/admin/hangzhou/baidu-scenes', body),
  hangzhouBaiduQuote: (body) => api.post('/api/hangzhou/baidu-quote', body),
  zjtechTransact: (query) => api.get('/api/zjtech/transact', query),
  hangzhouMyBaiduQuotes: () => api.get('/api/hangzhou/baidu-quote/mine'),
  hangzhouIntent: (body) => api.post('/api/hangzhou/intent', body),
  hangzhouMyIntents: () => api.get('/api/hangzhou/my-intents'),

  /* ---------------- 杭州政策通 ---------------- */
  hzPolicyMeta: () => api.get('/api/hz-policy/meta'),
  hzPolicyPortals: () => api.get('/api/hz-policy/portals'),
  hzPolicyPolicies: (query) => api.get('/api/hz-policy/policies', query),
  hzPolicyPolicy: (id) => api.get(`/api/hz-policy/policies/${encodeURIComponent(id)}`),
  hzPolicyNotices: (query) => api.get('/api/hz-policy/notices', query),
  adminHzPolicyPolicies: (query) => api.get('/api/admin/hz-policy/policies', query),
  adminHzPolicyNotices: (query) => api.get('/api/admin/hz-policy/notices', query),
  adminHzPolicyImport: (kind, text) => api.post('/api/admin/hz-policy/import', { kind, text }),
  adminHzPolicyClearImported: (kind) => api.post('/api/admin/hz-policy/clear-imported', { kind }),
  adminHzPolicyCreate: (body) => api.post('/api/admin/hz-policy/policies', body),
  adminHzPolicyUpdate: (id, body) => api.put(`/api/admin/hz-policy/policies/${encodeURIComponent(id)}`, body),
  adminHzPolicyDelete: (id) => api.del(`/api/admin/hz-policy/policies/${encodeURIComponent(id)}`),
  adminHzNoticeCreate: (body) => api.post('/api/admin/hz-policy/notices', body),
  adminHzNoticeUpdate: (id, body) => api.put(`/api/admin/hz-policy/notices/${encodeURIComponent(id)}`, body),
  adminHzNoticeDelete: (id) => api.del(`/api/admin/hz-policy/notices/${encodeURIComponent(id)}`),
  adminHzCrawlLogs: (query) => api.get('/api/admin/hz-policy/crawl-logs', query),
  adminHzCrawlNow: () => api.post('/api/admin/hz-policy/crawl', {}),
  hzPolicyCrawlStatus: () => api.get('/api/hz-policy/crawl-status'),

  /* ---------------- 公众号内容排产 ---------------- */
  wechatPublishLimits: () => api.get('/api/wechat/publish-limits'),
  adminWechatIssue: (query) => api.get('/api/admin/wechat/issue', query),
  adminWechatIssuePreview: (query) => api.get('/api/admin/wechat/issue/preview', query),
  adminWechatArticle: (id) => api.get(`/api/admin/wechat/article/${encodeURIComponent(id)}`),
  adminWechatMark: (body) => api.post('/api/admin/wechat/issue/mark', body),
  adminWechatIssues: (query) => api.get('/api/admin/wechat/issues', query),
  adminWechatPlan: (query) => api.get('/api/admin/wechat/plan', query),
  adminWechatThemes: () => api.get('/api/admin/wechat/themes'),
  adminWechatDailyPlan: (query) => api.get('/api/admin/wechat/daily-plan', query),
  wechatAccounts: () => api.get('/api/wechat/accounts'),

  /* ---------------- AI 培训（中甲AI 授权招生） ---------------- */
  trainingMeta: () => api.get('/api/training/meta'),
  /* 机构合作（产学融合，主入口） */
  trainingPartner: (body) => api.post('/api/training/partner', body || {}),
  adminTrainingPartners: (q = {}) => {
    const qs = Object.entries(q)
      .filter(([, v]) => v !== '' && v !== undefined && v !== null)
      .map(([k, v]) => k + '=' + encodeURIComponent(v))
      .join('&');
    return api.get('/api/admin/training/partners' + (qs ? '?' + qs : ''));
  },
  adminTrainingPartnerUpdate: (id, body) => api.put('/api/admin/training/partners/' + id, body || {}),
  adminTrainingPartnerRemove: (id) => api.del('/api/admin/training/partners/' + id),
  trainingEnroll: (body) => api.post('/api/training/enroll', body || {}),
  adminTrainingList: (q = {}) => {
    const qs = Object.entries(q)
      .filter(([, v]) => v !== '' && v !== undefined && v !== null)
      .map(([k, v]) => k + '=' + encodeURIComponent(v))
      .join('&');
    return api.get('/api/admin/training/enrollments' + (qs ? '?' + qs : ''));
  },
  adminTrainingUpdate: (id, body) => api.put('/api/admin/training/enrollments/' + id, body || {}),
  adminTrainingRemove: (id) => api.del('/api/admin/training/enrollments/' + id),

  /* ---------------- 大厂供应商入库 ---------------- */
  supplierMeta: () => api.get('/api/suppliers/meta'),
  supplierList: (q = {}) => {
    const qs = Object.entries(q)
      .filter(([, v]) => v !== '' && v !== undefined && v !== null)
      .map(([k, v]) => k + '=' + encodeURIComponent(v))
      .join('&');
    return api.get('/api/suppliers' + (qs ? '?' + qs : ''));
  },
  supplierGet: (id) => api.get('/api/suppliers/' + id),
  adminSupplierList: () => api.get('/api/admin/suppliers'),
  adminSupplierCreate: (body) => api.post('/api/admin/suppliers', body || {}),
  adminSupplierUpdate: (id, body) => api.put('/api/admin/suppliers/' + id, body || {}),
  adminSupplierRemove: (id) => api.del('/api/admin/suppliers/' + id),
  adminSupplierImport: (text) => api.post('/api/admin/suppliers/import', { text }),
  adminSupplierClear: () => api.post('/api/admin/suppliers/clear-imported', {}),

  /* ---------------- GEO 推广 ---------------- */
  geoMeta: () => api.get('/api/geo/meta'),
  geoLead: (body) => api.post('/api/geo/lead', body),
  adminGeoLeads: () => api.get('/api/admin/geo/leads'),
  adminGeoLeadStatus: (id, status) => api.put(`/api/admin/geo/leads/${encodeURIComponent(id)}/status`, { status }),

  /* 管理端：场景广场交易 */
  adminHzNeeds: (query) => api.get('/api/admin/hangzhou/needs', query),
  adminHzNeedCreate: (body) => api.post('/api/admin/hangzhou/needs', body),
  adminHzNeedUpdate: (id, body) => api.put(`/api/admin/hangzhou/needs/${encodeURIComponent(id)}`, body),
  adminHzNeedDelete: (id) => api.del(`/api/admin/hangzhou/needs/${encodeURIComponent(id)}`),
  adminHzCaps: (query) => api.get('/api/admin/hangzhou/caps', query),
  adminHzCapCreate: (body) => api.post('/api/admin/hangzhou/caps', body),
  adminHzCapUpdate: (id, body) => api.put(`/api/admin/hangzhou/caps/${encodeURIComponent(id)}`, body),
  adminHzCapDelete: (id) => api.del(`/api/admin/hangzhou/caps/${encodeURIComponent(id)}`),
  adminHzImport: (kind, text) => api.post('/api/admin/hangzhou/import', { kind, text }),
  adminHzClearImported: (kind) => api.post('/api/admin/hangzhou/clear-imported', { kind }),
  adminBaiduQuotes: (query) => api.get('/api/admin/hangzhou/baidu-quotes', query),
  adminBaiduQuoteReview: (id, body) => api.post('/api/admin/hangzhou/baidu-quotes/' + id + '/review', body || {}),

  /* ---------------- 浙江省政策申报 ---------------- */
  zhejiangMeta: () => api.get('/api/zhejiang/meta'),
  zhejiangPolicies: (query) => api.get('/api/zhejiang/policies', query),
  zhejiangPolicy: (id) => api.get(`/api/zhejiang/policies/${encodeURIComponent(id)}`),
  zhejiangApply: (body) => api.post('/api/zhejiang/apply', body),
  zhejiangMyApplications: () => api.get('/api/zhejiang/my-applications'),
  zhejiangMatch: (body) => api.post('/api/zhejiang/match', body),

  /* 管理端：政策 CRUD */
  adminZhejiangPolicies: (query) => api.get('/api/admin/zhejiang/policies', query),
  adminZhejiangPolicy: (id) => api.get(`/api/admin/zhejiang/policies/${encodeURIComponent(id)}`),
  adminZhejiangCreate: (body) => api.post('/api/admin/zhejiang/policies', body),
  adminZhejiangUpdate: (id, body) => api.put(`/api/admin/zhejiang/policies/${encodeURIComponent(id)}`, body),
  adminZhejiangDelete: (id) => api.del(`/api/admin/zhejiang/policies/${encodeURIComponent(id)}`),
  adminZhejiangToggle: (id, enabled) => api.post(`/api/admin/zhejiang/policies/${encodeURIComponent(id)}/toggle`, { enabled }),
  adminZhejiangReset: () => api.post('/api/admin/zhejiang/reset', {}),
  adminZhejiangApplications: (query) => api.get('/api/admin/zhejiang/applications', query),
  broadcastSavedSave: (list) => api.put('/api/broadcast/saved', { list }),
  docPreview: (fileId) => api.get(`/api/preview/${fileId}`),
  /*
   * 预览页图片是 <img> 加载的，发不了 Authorization 头，
   * 所以把登录 token 拼在 query 上（后端 readToken 支持 ?token=）。
   */
  previewPageUrl: (fileId, page) => {
    const t = store.token;
    return `/api/preview/${fileId}/${page}${t ? `?token=${encodeURIComponent(t)}` : ''}`;
  },
  geocode: (q) => api.get(`/api/geo/search?q=${encodeURIComponent(q)}`),
  reverseGeocode: (lat, lng) => api.get(`/api/geo/reverse?lat=${lat}&lng=${lng}`),
  aiSearch: (q) => api.post('/api/ai/search', { q }),
  coverCandidates: () => api.get('/api/admin/covers/candidates'),
  coverQueries: () => api.get('/api/admin/covers/queries'),
  coverWarm: (query) => api.post('/api/admin/covers/warm', { query }),
  coverPhoto: (listingId, force = true) => api.post('/api/admin/covers/photo', { listingId, force }),
  aiFetchUrl: (url) => api.post('/api/ai/fetch-url', { url }),
  aiSplit: (fd, opts) => api.upload('/api/ai/split', fd, opts),
  newsAiSearch: (body) => api.post('/api/news/ai-search', body),
  searchPhotos: (q) => api.get('/api/media/photo-search', { q }),
  mirrorImage: (url) => api.post('/api/media/remote-image', { url }),
  listingsAiSearch: (body) => api.post('/api/listings/ai-search', body),
  newsList: (query) => api.get('/api/news', query),
  newsCreate: (body) => api.post('/api/news', body),
  newsBatchCreate: (items) => api.post('/api/news/batch', { items }),
  newsWrite: (body) => api.post('/api/ai/news-write', body),
  referralMe: () => api.get('/api/referral/me'),
  adminFeeds: (q = {}) => api.get('/api/admin/feeds', q),
  adminFeedTakedown: (id) => api.post('/api/admin/feeds/' + id + '/takedown'),
  adminFeedRestore: (id) => api.post('/api/admin/feeds/' + id + '/restore'),
  adminAigcLogs: (q = {}) => api.get('/api/admin/aigc-logs', q),
  adminFeedImport: (payload) => api.post('/api/admin/feeds/import', payload),
  logReferralShare: (channel) => api.post('/api/referral/share', { channel }),
  referralStats: () => api.get('/api/referral/stats'),
  toggleFavorite: (id) => api.post(`/api/feeds/${id}/favorite`, {}),
  favorites: (query) => api.get('/api/favorites', query),
  feedbackSubmit: (body) => api.post('/api/feedback', body),
  // 匿名举报（公安安全评估第 5 项）：无需登录，未登录访客也能提交违法信息举报
  report: (body) => api.post('/api/report', body),
  feedbackTopics: () => api.get('/api/feedback/topics'),
  feedbackMine: () => api.get('/api/feedback/mine'),
  feedbackAppend: (id, text) => api.post(`/api/feedback/${id}/messages`, { text }),
  feedbackUnread: () => api.get('/api/feedback/unread'),
  adminFeedback: (query) => api.get('/api/admin/feedback', query),
  adminFeedbackStats: () => api.get('/api/admin/feedback/stats'),
  adminFeedbackReply: (id, text) => api.post(`/api/admin/feedback/${id}/reply`, { text }),
  adminFeedbackClose: (id) => api.post(`/api/admin/feedback/${id}/close`, {}),
  adminFeedbackDelete: (id) => api.del(`/api/admin/feedback/${id}`),
  referralCheck: (code) => api.get('/api/referral/check', { code }),
  newsMeta: () => api.get('/api/news/meta'),
  newsDetail: (id) => api.get(`/api/news/${id}`),
  makeNewsShort: (id, body) => api.post('/api/news/' + id + '/make-short', body || {}),
  /* ---- 短剧 ---- */
  dramas: (query) => api.get('/api/dramas', query),
  dramaMeta: () => api.get('/api/dramas/meta'),
  dramaDetail: (id) => api.get('/api/dramas/' + id),
  dramaEpisodes: (query) => api.get('/api/dramas/episodes', query),
  adminDramas: (query) => api.get('/api/admin/dramas', query),
  adminCreateDrama: (body) => api.post('/api/admin/dramas', body),
  adminDramaFromVideos: (body) => api.post('/api/admin/dramas/from-videos', body),
  adminUpdateDrama: (id, body) => api.put('/api/admin/dramas/' + id, body),
  adminAddEpisode: (id, body) => api.post('/api/admin/dramas/' + id + '/episodes', body),
  adminReviewDrama: (id, body) => api.post('/api/admin/dramas/' + id + '/review', body),
  adminOfflineDrama: (id) => api.post('/api/admin/dramas/' + id + '/offline', {}),
  adminDramaSlices: (id) => api.post('/api/admin/dramas/' + id + '/slices', {}),
  adminDeleteDrama: (id) => api.del('/api/admin/dramas/' + id),
  adminNewsRefresh: () => api.post('/api/admin/news/refresh', {}),
  productName: (body) => api.post('/api/ai/product-name', body),
  biddingFields: (body) => api.post('/api/ai/bidding-fields', body),
  aiTradeItems: (fd, opts) => api.upload('/api/ai/trade-items', fd, opts),
  feedTranscribe: (fd, opts) => api.upload('/api/feeds/transcribe', fd, opts),

  /* 主理人 */
  stewardMeta: () => api.get('/api/stewards/meta'),
  stewards: (query) => api.get('/api/stewards', query),
  stewardMine: () => api.get('/api/stewards/mine'),
  stewardApply: (body) => api.post('/api/stewards/apply', body),
  stewardClaimPaid: (id) => api.post('/api/stewards/' + id + '/paid-claim', {}),
  adminStewards: (query) => api.get('/api/admin/stewards', query),
  adminStewardReview: (id, body) => api.post('/api/admin/stewards/' + id + '/review', body || {}),
  adminStewardPay: (id, body) => api.post('/api/admin/stewards/' + id + '/pay', body || {}),
  providers: (query) => api.get('/api/providers', query),
  providerMeta: () => api.get('/api/providers/meta'),
  myProvider: () => api.get('/api/providers/me'),
  provider: (id) => api.get(`/api/providers/${id}`),
  providerApply: (body) => api.post('/api/providers/apply', body),
  adminProviders: (query) => api.get('/api/admin/providers', query),
  adminReviewProvider: (id, body) => api.post(`/api/admin/providers/${id}/review`, body),

  adminVision: () => api.get('/api/admin/vision'),
  saveAdminVision: (body) => api.put('/api/admin/vision', body),
  testAdminVision: (body) => api.post('/api/admin/vision/test', body || {}),
  adminAsr: () => api.get('/api/admin/asr'),
  saveAdminAsr: (body) => api.put('/api/admin/asr', body),
  testAdminAsr: (body) => api.post('/api/admin/asr/test', body || {}),

  adminOverview: () => api.get('/api/admin/overview'),
  adminQualifications: (status) => api.get('/api/admin/qualifications', { status }),
  adminReviewQualification: (userId, body) => api.post(`/api/admin/qualifications/${userId}`, body),
  adminUsers: (query) => api.get('/api/admin/users', query),
  adminSetUserStatus: (id, status) => api.post(`/api/admin/users/${id}/status`, { status }),
  adminSetAnnualMember: (id, payload) => api.post(`/api/admin/users/${id}/annual-member`, payload),
  /** 开通 / 关闭某个客户的 GEO 推广（管理员） */
  adminSetGeo: (id, enabled) => api.post(`/api/admin/users/${id}/geo`, { enabled }),
  mpDaily: (query) => api.get('/api/mp/daily', query),
  mpList: () => api.get('/api/mp/list'),
  mpPushDraft: (payload) => api.post('/api/mp/push-draft', payload),
  autoPublishOverview: () => api.get('/api/auto-publish/overview'),
  autoPublishChannelsPublish: (body) => api.post('/api/auto-publish/channels/publish', body || {}),
  autoPublishSocialLogin: (platform) => api.post('/api/auto-publish/social/login', { platform }),
  autoPublishSocialPublish: (body) => api.post('/api/auto-publish/social/publish', body || {}),
  autoPublishArticlePublish: (body) => api.post('/api/auto-publish/article/publish', body || {}),
  adminListings: (query) => api.get('/api/admin/listings', query),
  adminModerate: (id, action, note) => api.post(`/api/admin/listings/${id}/moderate`, { action, note }),

  /* ---------------- 论坛 ---------------- */
  forums: () => api.get('/api/forums'),
  forumOverview: () => api.get('/api/forums/overview'),
  forumPosts: (slug, query) => api.get(`/api/forums/${encodeURIComponent(slug)}/posts`, query),
  post: (id) => api.get(`/api/posts/${id}`),
  createPost: (formData, opts) => api.upload('/api/posts', formData, opts),
  likePost: (id) => api.post(`/api/posts/${id}/like`, {}),
  postComments: (id) => api.get(`/api/posts/${id}/comments`),
  addPostComment: (id, content) => api.post(`/api/posts/${id}/comments`, { content }),
  deletePost: (id) => api.del(`/api/posts/${id}`),

  /* ---------------- 融资 ---------------- */
  investPlan: () => api.get('/api/invest/plan'),
  investInterest: (body) => api.post('/api/invest/interest', body),
  myInvestInterests: () => api.get('/api/invest/my'),
  investDetail: (id) => api.get(`/api/invest/${id}`),
  confirmInvest: (id) => api.post(`/api/invest/${id}/confirm`, {}),
  uploadProof: (id, formData, opts) => api.upload(`/api/invest/${id}/proof`, formData, opts),
  adminInvest: (status) => api.get('/api/admin/invest', { status }),
  adminVerifyInvest: (id, body) => api.post(`/api/admin/invest/${id}/verify`, body),

  /* ---------------- 标签 / 会员 ---------------- */
  tagsMeta: () => api.get('/api/tags/meta'),
  myTags: () => api.get('/api/users/me/tags'),
  saveTags: (body) => api.put('/api/users/me/tags', body),
  userTags: (id) => api.get(`/api/users/${id}/tags`),
  levels: () => api.get('/api/levels'),
  setLevel: (body) => api.post('/api/users/me/level', body),
  cancelLevel: () => api.post('/api/users/me/level/cancel', {}),
  submitLevelOrder: (body) => api.post('/api/users/me/level/order', body),
  myLevelOrders: () => api.get('/api/users/me/level/orders'),
  adminLevelOrders: (query) => api.get('/api/admin/level-orders', query),
  adminLevelConfirm: (id) => api.post(`/api/admin/level-orders/${id}/confirm`, {}),
  adminLevelReject: (id, reason) => api.post(`/api/admin/level-orders/${id}/reject`, { reason }),
  adminPaymentGet: () => api.get('/api/admin/payment'),
  adminPaymentSave: (body) => api.put('/api/admin/payment', body),
  levelOrders: () => api.get('/api/users/me/level/orders'),
};

export default api;
