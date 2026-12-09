/**
 * 腾讯云 API 公共调用（TC3-HMAC-SHA256 签名）
 *
 * 为什么要单独抽出来：
 *   项目是零依赖的，用不起官方 SDK，所以签名得自己算。
 *   而签名算法只该有一份 —— 实名核验（faceid）与内容安全（tms）
 *   都要用，复制两份迟早改出不一致。
 *
 * 算法与官方 SDK tencentcloud-sdk-nodejs 的 sign3() 一致：
 *   · SignedHeaders 只含 content-type;host（**不含 x-tc-action**）
 *   · CanonicalRequest 的 headers 段自带结尾换行，因此 signedHeaders
 *     前会多一个空行 —— 这是规范要求的，不是笔误
 *
 * 注意：签名正确 ≠ 有权限。若返回 AuthFailure.SignatureFailure，
 * 先确认密钥是否配对；若签名算法有疑问，用本文件的 verifySigning()
 * 对着一个免费接口（cvm:DescribeRegions）实测。
 */

import crypto from 'node:crypto';
import https from 'node:https';

const sha256Hex = (m) => crypto.createHash('sha256').update(m).digest('hex');
const hmac = (msg, key, encoding) => crypto.createHmac('sha256', key).update(msg).digest(encoding);

const CONTENT_TYPE = 'application/json; charset=utf-8';

/**
 * 生成 TC3 Authorization 头。
 * @returns {{authorization:string, body:string, contentType:string}}
 */
export function tc3Authorization({ host, service, payload, timestamp, secretId, secretKey }) {
  const headers = `content-type:${CONTENT_TYPE}\nhost:${host}\n`;
  const signedHeaders = 'content-type;host';
  const body = JSON.stringify(payload);

  const canonicalRequest = [
    'POST', '/', '', headers, signedHeaders, sha256Hex(body),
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
    contentType: CONTENT_TYPE,
    authorization:
      `TC3-HMAC-SHA256 Credential=${secretId}/${date}/${service}/tc3_request, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/**
 * 调一次腾讯云 API。
 * @returns {Promise<{ok:boolean, data?:object, code?:string, message?:string, requestId?:string}>}
 */
export function callTencent({
  host, service, action, version, region = '', payload = {},
  secretId, secretKey, timeoutMs = 15000,
}) {
  return new Promise((resolve) => {
    if (!secretId || !secretKey) {
      resolve({ ok: false, code: 'NoCredential', message: '未配置腾讯云密钥' });
      return;
    }
    const timestamp = Math.floor(Date.now() / 1000);
    let signed;
    try {
      signed = tc3Authorization({ host, service, payload, timestamp, secretId, secretKey });
    } catch (err) {
      resolve({ ok: false, code: 'SignError', message: err.message });
      return;
    }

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
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve({ ok: false, code: 'Timeout', message: '接口超时' });
    });
    req.write(signed.body);
    req.end();
  });
}

/**
 * 签名自检：调一个免费接口验证签名算法与密钥是否可用。
 * 排查问题时用，不做业务调用。
 */
export async function verifySigning({ secretId, secretKey }) {
  const r = await callTencent({
    host: 'cvm.tencentcloudapi.com',
    service: 'cvm',
    action: 'DescribeRegions',
    version: '2017-03-12',
    region: 'ap-guangzhou',
    payload: {},
    secretId, secretKey,
  });
  if (r.ok) return { ok: true, message: '签名通过，密钥可用于腾讯云 API' };
  if (r.code === 'AuthFailure.SignatureFailure') {
    return { ok: false, code: r.code, message: '签名算法无误但密钥未通过校验：密钥与 SecretId 不配对，或该密钥无此产品权限' };
  }
  return { ok: false, code: r.code, message: r.message };
}

export default { tc3Authorization, callTencent, verifySigning };
