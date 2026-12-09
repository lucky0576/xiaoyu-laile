/**
 * 实名核验（真实身份核验）
 *
 * 背景（2026-12，公安安全评估第 1 项）：
 *   评估要求「用户真实身份核验」。原来的实现只做**格式与校验位核对**
 *   （18 位、出生日期真实性、GB 11643-1999 校验位），代码里也如实写着
 *   「当前未对接公安实名核验接口」。
 *   格式校验 ≠ 实名核验 —— 它只能证明号码合法，不能证明「这个人真实存在、
 *   且号码与姓名一致」。本模块补上这一环。
 *
 * 设计原则（沿用项目一贯做法）：
 *   · 零依赖：TC3 签名自己算，不引第三方 SDK
 *   · 不配置就不拦人：没有密钥时自动退回「仅格式校验」，功能不挂，
 *     但会在审核结论里明确写出「未启用实名核验」，避免申报时说不清
 *   · provider 可换：腾讯云慧眼 / 阿里云 / 自建，都走同一个 verify() 接口
 *
 * 配置（.env，任选其一）：
 *   REALNAME_PROVIDER=tencent|mock|off      默认 off
 *   REALNAME_SECRET_ID / REALNAME_SECRET_KEY  腾讯云 API 密钥
 *   REALNAME_REGION=ap-guangzhou             可选
 *
 * 腾讯云接口（慧眼 faceid，version 2018-03-01）：
 *   IdCardVerification   身份证二要素（姓名 + 身份证号）
 *   PhoneVerification    手机号三要素（姓名 + 身份证号 + 手机号）
 */

import crypto from 'node:crypto';
import https from 'node:https';

/* ------------------------------------------------------------------ */
/* 配置                                                                */
/* ------------------------------------------------------------------ */

function envOf(k, d = '') {
  const v = process.env[k];
  return v === undefined || v === null ? d : String(v).trim();
}

export const REALNAME_PROVIDER = envOf('REALNAME_PROVIDER', 'off');
export const REALNAME_SECRET_ID =
  envOf('REALNAME_SECRET_ID') || envOf('COS_SECRET_ID');
export const REALNAME_SECRET_KEY =
  envOf('REALNAME_SECRET_KEY') || envOf('COS_SECRET_KEY');
export const REALNAME_REGION = envOf('REALNAME_REGION', 'ap-guangzhou');

/** 是否启用了真实身份核验（false 时调用方应退回格式校验） */
export function realNameVerifyEnabled() {
  if (REALNAME_PROVIDER === 'mock') return true;
  if (REALNAME_PROVIDER !== 'tencent') return false;
  return Boolean(REALNAME_SECRET_ID && REALNAME_SECRET_KEY);
}

/** 给审核结论用的说明文字 */
export function realNameVerifyNote() {
  if (!realNameVerifyEnabled()) {
    return '当前未启用实名核验（未配置 REALNAME_PROVIDER），仅做证件格式与校验位核对。';
  }
  if (REALNAME_PROVIDER === 'mock') {
    return '当前为实名核验演示模式（REALNAME_PROVIDER=mock），不发起真实核验。';
  }
  return '已启用实名核验：姓名与身份证号已通过实名接口比对。';
}

/* ------------------------------------------------------------------ */
/* 腾讯云 TC3-HMAC-SHA256 签名                                         */
/*                                                                     */
/* 算法与官方 SDK tencentcloud-sdk-nodejs 的 sign3() 逐行一致：         */
/*   SignedHeaders 只含 content-type;host（**不含 x-tc-action**）       */
/*   CanonicalRequest 的 headers 段自带结尾换行，因此 signedHeaders 前   */
/*   会多一个空行 —— 这是规范要求的，不是笔误。                          */
/* ------------------------------------------------------------------ */

const sha256Hex = (m) => crypto.createHash('sha256').update(m).digest('hex');
const hmac = (msg, key, encoding) => crypto.createHmac('sha256', key).update(msg).digest(encoding);

function tc3Authorization({ host, service, payload, timestamp, secretId, secretKey }) {
  const contentType = 'application/json; charset=utf-8';
  const headers = `content-type:${contentType}\nhost:${host}\n`;
  const signedHeaders = 'content-type;host';
  const body = JSON.stringify(payload);
  const payloadHash = sha256Hex(body);

  const canonicalRequest = [
    'POST', '/', '', headers, signedHeaders, payloadHash,
  ].join('\n');

  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const stringToSign = [
    'TC3-HMAC-SHA256', String(timestamp), `${date}/${service}/tc3_request`,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmac(date, `TC3${secretKey}`);
  const kService = hmac(service, kDate);
  const kSigning = hmac('tc3_request', kService);
  const signature = hmac(stringToSign, kSigning, 'hex');

  return {
    body,
    contentType,
    authorization:
      `TC3-HMAC-SHA256 Credential=${secretId}/${date}/${service}/tc3_request, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/** 调一次腾讯云 API */
function callTencent({ host, service, action, version, region, payload }) {
  return new Promise((resolve) => {
    const timestamp = Math.floor(Date.now() / 1000);
    const signed = tc3Authorization({
      host, service, payload, timestamp,
      secretId: REALNAME_SECRET_ID, secretKey: REALNAME_SECRET_KEY,
    });
    const headers = {
      Authorization: signed.authorization,
      'Content-Type': signed.contentType,
      Host: host,
      'X-TC-Action': action,
      'X-TC-Version': version,
      'X-TC-Timestamp': String(timestamp),
    };
    if (region) headers['X-TC-Region'] = region;

    const req = https.request(
      { host, port: 443, method: 'POST', path: '/', headers, servername: host },
      (res) => {
        let buf = '';
        res.on('data', (c) => { buf += c; });
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(buf); } catch { /* 保留原文 */ }
          if (!json || !json.Response) {
            resolve({ ok: false, code: 'BadResponse', message: buf.slice(0, 200) });
            return;
          }
          const r = json.Response;
          if (r.Error) {
            resolve({ ok: false, code: r.Error.Code, message: r.Error.Message, requestId: r.RequestId });
            return;
          }
          resolve({ ok: true, data: r, requestId: r.RequestId });
        });
      },
    );
    req.on('error', (e) => resolve({ ok: false, code: 'NetworkError', message: e.message }));
    req.setTimeout(15000, () => { req.destroy(); resolve({ ok: false, code: 'Timeout', message: '核验接口超时' }); });
    req.write(signed.body);
    req.end();
  });
}

/* ------------------------------------------------------------------ */
/* 对外接口                                                            */
/* ------------------------------------------------------------------ */

/**
 * 核验真实身份。
 *
 * @param {object} o
 * @param {string} o.realName  真实姓名
 * @param {string} o.idNumber  身份证号
 * @param {string} [o.phone]   手机号（传了就走三要素，否则二要素）
 * @returns {Promise<{ok:boolean, verified:boolean, provider:string, level:string,
 *                    code:string, message:string, requestId?:string, at:string}>}
 */
export async function verifyRealName({ realName, idNumber, phone = '' }) {
  const at = new Date().toISOString();
  const name = String(realName || '').trim();
  const id = String(idNumber || '').trim().toUpperCase();
  const ph = String(phone || '').replace(/\D/g, '');

  if (!realNameVerifyEnabled()) {
    return {
      ok: true, verified: false, provider: REALNAME_PROVIDER || 'off', level: 'none',
      code: 'NotConfigured',
      message: realNameVerifyNote(), at,
    };
  }

  const three = /^1[3-9]\d{9}$/.test(ph);
  const level = three ? 'phone3' : 'idcard2';

  // 演示模式：不发起真实核验，只回一个确定的结论供联调
  if (REALNAME_PROVIDER === 'mock') {
    const pass = name.length >= 2 && /^\d{17}[\dX]$/.test(id);
    return {
      ok: true, verified: pass, provider: 'mock', level, code: pass ? 'OK' : 'MockReject',
      message: pass ? '演示模式：核验通过' : '演示模式：姓名或身份证号格式不符', at,
    };
  }

  const action = three ? 'PhoneVerification' : 'IdCardVerification';
  const payload = three
    ? { Name: name, IdCard: id, Phone: ph }
    : { Name: name, IdCard: id };

  const r = await callTencent({
    host: 'faceid.tencentcloudapi.com',
    service: 'faceid',
    action,
    version: '2018-03-01',
    region: REALNAME_REGION,
    payload,
  });

  if (!r.ok) {
    /*
     * 关键：接口失败**不能当成核验通过**，也不能直接拒绝用户 ——
     * 网络抖动或余额不足时把用户挡在门外是不合理的。
     * 这里返回 verified:false 并把错误原样带出，由调用方决定：
     * 我们是「先放行但标记未核验」，并在审核结论里写明失败原因。
     */
    return {
      ok: false, verified: false, provider: 'tencent', level, code: r.code,
      message: `实名核验接口调用失败：${r.message}`, requestId: r.requestId, at,
    };
  }

  const d = r.data || {};
  // 腾讯云返回 Result（'0' 表示一致）与 Description
  const pass = String(d.Result) === '0';
  return {
    ok: true,
    verified: pass,
    provider: 'tencent',
    level,
    code: pass ? 'OK' : String(d.Result || 'Mismatch'),
    message: pass
      ? (three ? '姓名、身份证号与手机号三者一致' : '姓名与身份证号一致')
      : (d.Description || '姓名与证件号码不一致'),
    requestId: r.requestId,
    at,
  };
}

export default { verifyRealName, realNameVerifyEnabled, realNameVerifyNote, REALNAME_PROVIDER };
