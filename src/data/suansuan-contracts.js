/**
 * 算力服务器投资 — 两份主合同（范本 & 自动生成）
 *
 * 文本来源：
 *   ① 《算力设备采购合同》样本（出卖人：海南中算域芯科技有限公司，合同编号 ZSGP-CG-____）
 *   ② 《算力芯片托管运营协议》样本（受托方：硅普科技（贵阳）有限公司，协议编号 GPKJ-TG-____）
 * 两份合同均为样本原文整理；自动生成时把变量替换为客户咨询信息与编号数据。
 *
 * 业务口径（2026-12-29 用户确认）：
 *   - 单价 15 万元/卡（不含税，模板原为空白，按推介口径填 150000）
 *   - 月租金 7,500 元/卡（设备租金 5,000 + 运营协作费 2,500）
 *   - 次月 20 号发放租金（填入托管协议 4.2「每月____日前支付」）
 *   - 3 年合同结束（托管期限三年）
 */

export const UNIT_PRICE = 150000; // 元 / 卡（合作投入）
export const MONTHLY_RENT = 7500; // 元 / 卡 / 月（设备租金 5000 + 运营协作费 2500）

/* ------------------------------ 中文大写金额 ------------------------------ */
const CN_NUM = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
const CN_UNIT = ['', '拾', '佰', '仟'];
const CN_SEC = ['', '万', '亿', '万亿'];
export function amountToChinese(num) {
  let n = Math.floor(Math.abs(Number(num) || 0));
  if (!Number.isFinite(n) || n === 0) return '零';
  const sections = [];
  while (n > 0) {
    sections.push(n % 10000);
    n = Math.floor(n / 10000);
  }
  let out = '';
  for (let i = sections.length - 1; i >= 0; i--) {
    const sec = sections[i];
    let s = '';
    let zero = false;
    for (let p = 3; p >= 0; p--) {
      const d = Math.floor(sec / Math.pow(10, p)) % 10;
      if (d === 0) {
        if (s) zero = true;
      } else {
        if (zero) {
          s += '零';
          zero = false;
        }
        s += CN_NUM[d] + CN_UNIT[p];
      }
    }
    if (s) out += s + CN_SEC[i];
    else if (out && i > 0 && !out.endsWith('零')) out += '零';
  }
  return out.replace(/零+$/, '') || '零';
}

/* ------------------------------ 合同模板 ------------------------------ */

const PURCHASE = {
  key: 'purchase',
  title: '设备采购合同',
  noLabel: '合同编号',
  noPrefix: 'ZSGP-CG-',
  preamble: '鉴于：甲方海南中算域芯科技有限公司具备算力设备集中采购与供应链能力；乙方自愿出资采购本合同项下算力设备，取得设备完整所有权。依据《中华人民共和国民法典》，甲乙双方平等自愿，订立本买卖合同。',
  parties: [
    ['出卖人（甲方）', '海南中算域芯科技有限公司'],
    ['统一社会信用代码', '91460000MAKM60LD66'],
    ['住所', '海南省澄迈县老城镇老城经济开发区南二环路 0.7 公里处北侧海南生态软件园 C 地块一期 II 段工程 C19 栋'],
    ['联系人 / 电话', '13958004101'],
    ['买受人（乙方）', '{{buyerName}}'],
    ['统一社会信用代码 / 身份证号', '{{buyerIdNo}}'],
    ['住所 / 住址', '{{buyerAddress}}'],
    ['联系人 / 电话', '{{buyerPhone}}'],
  ],
  articles: [
    {
      h: '第一条 标的与价格',
      ps: [
        '1.1 标的：显卡（以下简称「设备」），不含配套件。',
        '1.2 单价：人民币 {{unitPrice}} 元 / 张（不含税）。',
        '1.3 数量：{{qty}} 张。',
        '1.4 总价：人民币 {{totalPriceCn}} 元整（小写：¥{{totalPrice}}）。',
        '1.5 甲方保证所供设备为全新正品，来源合法，符合国家法律法规及出口管制相关规定。',
        '1.6 本合同项下设备以单卡为最小销售单位，每张卡设备的所有权完整、单独归属于乙方。乙方确认：（1）不与他人共同出资购买同一张卡，不拆分单卡所有权；（2）不要求将设备交付至本合同约定地点以外的场所；（3）不实施其他可能导致设备权属不清或违反监管规定的交易安排。',
      ],
    },
    {
      h: '第二条 付款方式',
      ps: [
        '2.1 乙方应于本合同签署后 ____ 个工作日内，将全部价款一次性支付至甲方指定账户：',
        '2.2 账户名称：海南中算域芯科技有限公司',
        '2.3 开户银行：中国银行股份有限公司老城开发区支行',
        '2.4 银行账号：267495026348',
        '2.5 甲方收到全部价款之日为「付款完成日」，甲方自付款完成日后 3 个工作日内向乙方书面确认。',
        '2.6 甲方应在收到价款后 60 个工作日内，向乙方开具税率为 13% 的增值税专用发票。',
      ],
    },
    {
      h: '第三条 交付与验收',
      ps: [
        '3.1 甲方应自付款完成日起 60 个工作日内，完成设备采购、到货，交付至约定地点完成上架部署，并向乙方出具《设备交付确认书》（载明设备型号、序列号、数量）。',
        '3.2 交付地点：{{deliverPlace}}。乙方可选择将采购所得设备继续交由甲方（海南中算域芯科技有限公司）机房托管运营；此种情形下甲方直接在自有机房完成接收、上架部署，在《设备交付确认书》中确认交付事实。设备买卖合同与后续托管服务为两份独立合同，互不约束。',
        '3.3 乙方应在收到《设备交付确认书》后 5 个工作日内完成验收；逾期未提出书面异议的，视为验收合格。甲方代为上架部署不免除乙方验收义务。',
        '3.4 因上游厂商产能、海关通关、物流等非甲方原因导致无法按期交付的，甲方应及时书面通知乙方，交付期限相应顺延，顺延最长不超过 30 个工作日。超过顺延期限仍未交付的，乙方有权解除合同，甲方应在 15 个工作日内全额退还已收款项。',
      ],
    },
    {
      h: '第四条 所有权与风险',
      ps: [
        '4.1 设备所有权自乙方付清全部价款且验收合格之日起归乙方所有。',
        '4.2 设备毁损、灭失的风险自交付并验收合格之日起转移至乙方；交付之前风险由甲方承担。若乙方后续委托甲方托管，托管期间设备毁损灭失风险按照双方另行签署的《算力芯片托管运营协议》约定执行。',
        '4.3 甲方发生解散、清算、破产等情形时，已交付并验收合格、所有权归属于乙方的设备不属于甲方清算财产，乙方有权取回。',
      ],
    },
    {
      h: '第五条 质量保证',
      ps: [
        '5.1 质保期 36 个月，自验收合格之日起算。',
        '5.2 质保期内非乙方原因发生故障，由甲方负责保修或更换，相关费用由甲方承担。若设备处于托管状态，甲方可直接在托管机房处理质保维修工作。',
        '5.3 属于原厂质保范围的，甲方协助乙方向设备厂商主张权利，并移交保修凭证。',
        '5.4 质保期届满之后的维修费用由乙方承担。',
      ],
    },
    {
      h: '第六条 违约责任',
      ps: [
        '6.1 甲方逾期交付的，每逾期一日按设备总价的 0.05% 向乙方支付违约金；逾期超过 30 个工作日的，乙方有权解除合同，甲方应在 15 个工作日内全额退款并支付对应违约金。',
        '6.2 乙方逾期付款的，每逾期一日按应付未付金额的 0.05% 向甲方支付违约金。',
        '6.3 甲方交付的设备型号、数量与合同约定不符或存在权利瑕疵，甲方应在收到乙方书面通知 5 个工作日内更换或者补足；无法更换补足的，乙方有权解除合同，要求全额退款并赔偿实际损失。',
      ],
    },
    {
      h: '第七条 争议解决',
      ps: [
        '7.1 本合同适用中华人民共和国法律。',
        '7.2 双方因本合同发生争议优先友好协商；协商不成，提交甲方所在地有管辖权的人民法院诉讼解决。',
      ],
    },
    {
      h: '第八条 乙方声明与确认',
      ps: [
        '8.1 乙方确认声明：（1）乙方完整阅读并理解本合同全部条款，知悉销售模式、付款、交付验收全部约定；（2）本合同属于设备买卖合同，乙方取得是硬件设备所有权，本合同不是理财产品、基金、债权、收益权凭证，不构成理财、集合投资、资金募集；（3）签署本合同时设备序列号尚未确定，设备序列号以甲方出具的《设备交付确认书》记载为准；（4）乙方基于自身独立判断采购设备，资金来源合法，不存在非法集资、代持、代他人募集资金情形；（5）乙方对合同价格、交易过程中获取到的甲方商业信息承担保密义务，未经甲方书面许可不得向第三方泄露；保密期限为本合同终止后 1 年，司法机关、监管机关依法要求披露除外。',
        '8.2 本条乙方需单独签署确认：乙方签字/盖章：______________　日期：______年____月____日',
      ],
    },
    {
      h: '第九条 其他',
      ps: [
        '9.1 本合同为设备买卖。乙方如需要机房托管、算力运营服务，需另行和甲方海南中算域芯科技有限公司签署《算力芯片托管运营协议》；两份合同相互独立，一份合同履行瑕疵不影响另一份合同效力。',
        '9.2 本合同经甲乙双方法定代表人或授权代表签字加盖公章生效；乙方为自然人的，签字并按手印生效。',
        '9.3 本合同一式两份，甲乙双方各执一份，具备同等法律效力。',
        '9.4 未尽事宜双方签署书面补充协议。',
      ],
    },
  ],
  sign: [
    '（以下无正文，签署页）',
    '甲方（盖章）：海南中算域芯科技有限公司　法定代表人/授权代表：______________　日期：______年____月____日',
    '乙方（盖章/签字）：______________　法定代表人/授权代表：______________　日期：______年____月____日',
  ],
  annexTitle: '附件：《设备交付确认书》',
  annexLines: [
    '对应合同编号：ZSGP-CG-{{contractNo}}',
    '序号 / 设备型号 / 序列号（SN） / 数量 / 备注',
    '交付日期：______年____月____日',
    '甲方确认（盖章）：______________　乙方确认（盖章/签字）：______________',
  ],
};

const HOSTING = {
  key: 'hosting',
  title: '算力芯片托管运营协议',
  noLabel: '协议编号',
  noPrefix: 'GPKJ-TG-',
  preamble: '鉴于：甲方通过与设备销售合作方签署的《算力设备采购合同》（合同编号：ZSGP-CG-{{contractNo}}）合法取得算力芯片硬件完整所有权；甲方自愿将自有芯片委托乙方提供机房托管、算力调度运营服务；乙方具备 IDC 机房、7×24 小时运维以及算力运营渠道，愿意接受委托。双方依据《民法典》订立本托管运营协议。说明：本托管协议与甲方与设备销售合作方签署的算力设备采购合同相互独立；设备买卖关系、托管服务关系分属两份合同，各自独立生效。',
  parties: [
    ['委托方（甲方）', '{{buyerName}}'],
    ['统一社会信用代码 / 身份证号', '{{buyerIdNo}}'],
    ['住所 / 住址', '{{buyerAddress}}'],
    ['联系人 / 电话', '{{buyerPhone}}'],
    ['受托方（乙方）', '硅普科技（贵阳）有限公司'],
    ['统一社会信用代码', '91520115MAKK129F23'],
    ['住所', '贵州省贵阳市云岩区中建大厦 40 楼 402 室'],
  ],
  articles: [
    {
      h: '第一条 托管标的',
      ps: [
        '1.1 甲方将自有算力芯片委托乙方托管运营；设备型号、数量、序列号、采购价格详见附件一《设备交付确认书》。',
        '1.2 托管期限内，芯片所有权归甲方所有。乙方为履行本协议享有占有、运维及算力调度使用权，不得对设备设置抵押、质押等担保物权。托管期限届满后的所有权归属及资产移交，按本协议第五条执行。',
      ],
    },
    {
      h: '第二条 托管期限',
      ps: [
        '2.1 托管期限为三年，自 {{startDate}} 起至 {{endDate}} 止。',
        '2.2 三年托管期限届满，芯片所有权按本协议第五条归属于附件一列明的对应子公司；尚未履行完毕的租金及运营协作费支付、保管及移交义务继续履行。',
      ],
    },
    {
      h: '第三条 双方权利义务',
      ps: [
        '（一）甲方权利义务',
        '（1）向乙方交付托管芯片，保证设备权属清晰、来源合法；',
        '（2）按照本协议约定按期收取设备租金及运营协作费；',
        '（3）同意三年托管期限届满后，芯片所有权归附件一列明的对应子公司所有，并配合办理资产移交及相关权属确认手续。',
        '（二）乙方权利义务',
        '（1）承担机房托管、设备日常运维、故障处理、算力调度，承担机房租金、电费、带宽、运维人力全部运营成本；',
        '（2）建立独立台账对甲方芯片单独登记管理，与乙方自有资产、其他客户资产区分，不发生资产混同；',
        '（3）除本协议算力调度业务需要之外，不得出售、转让、出租、抵押甲方托管芯片；',
        '（4）按月向甲方支付设备租金及运营协作费；三年托管期限届满后按第五条配合完成芯片向对应子公司的资产移交；',
        '（5）设备尚在质保期的，乙方负责设备故障报修对接，质保责任按照原采购合同约定执行。',
      ],
    },
    {
      h: '第四条 设备租金、运营协作费及支付',
      ps: [
        '4.1 托管期间，乙方就附件一所列全部芯片，每月向甲方支付人民币合计 {{monthlyTotal}} 元（大写：{{monthlyTotalCn}} 元整）；单卡每月人民币 7,500 元（柒仟伍佰元整），由以下两部分构成：（1）设备租金：人民币 5,000 元/月/卡（伍仟元整），为乙方按本协议约定占有、使用甲方芯片开展托管运营业务的对价；（2）运营协作费：人民币 2,500 元/月/卡（贰仟伍佰元整），为甲方交付芯片、配合托管运营、不擅自拆机及接受核验等义务的对价。上述两项费用按月一并结算支付，均不属于芯片回购价款；三年托管期限届满后的芯片归属及资产移交，按本协议第五条执行。',
        '4.2 按月结算，乙方于次月 20 日前支付至甲方指定账户：账户名称：________________　开户银行：________________　银行账号：________________',
        '4.3 甲方收到本条款项，应依法向乙方开具对应发票；甲方为自然人，由乙方依法代扣代缴个人所得税后支付净额。',
      ],
    },
    {
      h: '第五条 三年期满芯片归属及资产移交',
      ps: [
        '5.1 甲方明确同意：自本协议约定的三年托管期限届满之日起，附件一所列全部芯片的所有权归附件一明确列明的对应子公司所有，不归乙方所有。甲方及乙方应配合对应子公司完成芯片资产移交及相关权属确认手续。该项期满权属转移无需乙方或对应子公司另行向甲方支付芯片转让价款。',
        '5.2 乙方应于三年托管期限届满后 15 个工作日内，配合甲方及对应子公司办理芯片资产移交，并出具《资产移交确认书》，载明对应子公司名称、芯片型号、序列号、数量、采购原价、托管期满日期及设备现状等内容。',
        '5.3 三年托管期限届满前，芯片所有权仍归甲方；期限届满后，芯片所有权按第 5.1 条归对应子公司所有。乙方在移交完成前应继续妥善保管芯片，不得将该批芯片作为乙方自有资产处分。对应子公司的名称及统一社会信用代码，应由相关方在附件一书面确认。期满权属转移不免除乙方支付尚欠租金及运营协作费及承担其他已发生合同责任的义务。',
      ],
    },
    {
      h: '第六条 违约责任',
      ps: [
        '6.1 乙方逾期支付本协议第四条约定的应付款项，每逾期一日，按照应付未付金额 0.05% 计付违约金；逾期超过 30 日，甲方有权解除协议，要求返还芯片并主张损失赔偿。',
        '6.2 乙方未按第五条约定期限配合完成资产移交的，甲方及对应子公司可要求乙方继续履行移交义务；因乙方原因造成损失的，由乙方承担相应赔偿责任。',
        '6.3 乙方擅自出售、抵押、处分托管芯片，乙方应当按照芯片采购原价 100% 向甲方支付违约金，并赔偿甲方全部实际损失。',
        '6.4 因乙方保管、运维原因造成芯片毁损灭失，乙方按芯片采购原价向甲方承担赔偿责任。',
      ],
    },
    {
      h: '第七条 争议解决',
      ps: ['7.1 适用中华人民共和国法律。', '7.2 协商不成，任何一方可向乙方所在地人民法院提起诉讼。'],
    },
    {
      h: '第八条 其他',
      ps: [
        '8.1 本协议属于托管运营服务合同，和甲方与设备销售合作方签署的算力设备采购合同相互独立，一份合同违约，不当然导致另一份合同解除。',
        '8.2 本协议双方签字盖章生效；甲方为自然人签字按指印生效。',
        '8.3 本协议一式两份，甲乙双方各执一份。附件和本协议具备同等法律效力。',
        '8.4 未尽事宜签订书面补充协议。',
      ],
    },
  ],
  sign: [
    '（以下无正文，签署页）',
    '甲方（盖章/签字）：______________　日期：____年__月__日',
    '乙方（盖章）：硅普科技（贵阳）有限公司　法定代表人/授权代表：______________　日期：____年__月__日',
  ],
  annexTitle: '附件一：《设备交付确认书》',
  annexLines: [
    '对应合同编号：ZSGP-CG-{{contractNo}}',
    '芯片采购原价总额：人民币________元（大写：________________）。',
    '月付款对应设备范围：本附件所列全部芯片；双方确认每月合计人民币 {{monthlyTotal}} 元，其中设备租金人民币 5,000 元/卡、运营协作费人民币 2,500 元/卡。',
    '对应子公司名称：________________；统一社会信用代码：________________。',
    '甲方确认并同意：三年托管期限届满，以上芯片所有权归本附件列明的对应子公司所有，无需另付芯片转让价款。',
    '对应子公司确认（盖章）：________________。',
    '序号 / 设备型号 / 序列号（SN） / 数量 / 备注　交付日期：______年____月____日',
    '甲方确认（盖章）：______________　乙方确认（盖章/签字）：______________',
  ],
};

export const CONTRACT_TEMPLATES = { purchase: PURCHASE, hosting: HOSTING };

/* 范本（空白）时变量默认值 */
const BLANKS = {
  buyerName: '________________',
  buyerIdNo: '________________',
  buyerAddress: '________________',
  buyerPhone: '________________',
  contractNo: '________',
  signDate: '______年____月____日',
  startDate: '______年____月____日',
  endDate: '______年____月____日',
  unitPrice: '________________',
  qty: '________',
  totalPrice: '________________',
  totalPriceCn: '________________',
  monthlyTotal: '________________',
  monthlyTotalCn: '________________',
  deliverPlace: '________________',
};

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function fillVars(str, vars) {
  return String(str).replace(/\{\{(\w+)\}\}/g, (_, k) => {
    const v = vars && vars[k] !== undefined && vars[k] !== '' ? vars[k] : (BLANKS[k] ?? '________________');
    return esc(v);
  });
}

/** 把一份合同模板渲染成 HTML（供页面/邮件/附件使用） */
export function renderContractHtml(tpl, vars = {}, { sign = '' } = {}) {
  const no = fillVars('{{contractNo}}', vars);
  const html = [];
  html.push('<div class="ssdoc">');
  html.push(`<div class="ssdoc-title">${esc(tpl.title)}</div>`);
  html.push(
    `<div class="ssdoc-meta">${esc(tpl.noLabel)}：${tpl.noPrefix}${no}<br>签订日期：${fillVars('{{signDate}}', vars)}</div>`,
  );
  html.push('<div class="ssdoc-parties">');
  for (const [k, v] of tpl.parties) {
    html.push(`<div class="ssdoc-party"><span>${esc(k)}：</span><b>${fillVars(v, vars)}</b></div>`);
  }
  html.push('</div>');
  html.push(`<div class="ssdoc-preamble">${fillVars(tpl.preamble, vars)}</div>`);
  for (const a of tpl.articles) {
    html.push(`<div class="ssdoc-art"><div class="ssdoc-h">${esc(a.h)}</div>`);
    for (const p of a.ps) html.push(`<p class="ssdoc-p">${fillVars(p, vars)}</p>`);
    html.push('</div>');
  }
  html.push('<div class="ssdoc-sign">');
  for (const s of tpl.sign) html.push(`<div>${fillVars(s, vars)}</div>`);
  html.push('</div>');
  html.push(`<div class="ssdoc-annex"><div class="ssdoc-h">${esc(tpl.annexTitle)}</div>`);
  for (const l of tpl.annexLines) html.push(`<p class="ssdoc-p">${fillVars(l, vars)}</p>`);
  html.push('</div>');
  if (sign) html.push(`<div class="ssdoc-foot">${esc(sign)}</div>`);
  html.push('</div>');
  return html.join('\n');
}

/** 纯文本版本（邮件附件 .txt 用） */
export function renderContractText(tpl, vars = {}, { sign = '' } = {}) {
  const strip = (s) => String(s).replace(/\{\{(\w+)\}\}/g, (_, k) => {
    const v = vars && vars[k] !== undefined && vars[k] !== '' ? vars[k] : (BLANKS[k] ?? '________________');
    return v;
  });
  const lines = [];
  lines.push(tpl.title);
  lines.push(`${tpl.noLabel}：${tpl.noPrefix}${vars.contractNo || BLANKS.contractNo}`);
  lines.push(`签订日期：${strip('{{signDate}}')}`);
  lines.push('');
  for (const [k, v] of tpl.parties) lines.push(`${k}：${strip(v)}`);
  lines.push('');
  lines.push(strip(tpl.preamble));
  lines.push('');
  for (const a of tpl.articles) {
    lines.push(a.h);
    for (const p of a.ps) lines.push('  ' + strip(p));
    lines.push('');
  }
  for (const s of tpl.sign) lines.push(strip(s));
  lines.push('');
  lines.push(tpl.annexTitle);
  for (const l of tpl.annexLines) lines.push(strip(l));
  if (sign) lines.push('', sign);
  return lines.join('\n');
}

/** 范本：返回两份合同（空白模板） */
export function getTemplateHtml() {
  return {
    purchase: { title: PURCHASE.title, html: renderContractHtml(PURCHASE, BLANKS) },
    hosting: { title: HOSTING.title, html: renderContractHtml(HOSTING, BLANKS) },
  };
}

/* ------------------------------ 生成（自动填写） ------------------------------ */

function bjDate(d = new Date()) {
  const bj = new Date(d.getTime() + 8 * 3600_000);
  return { y: bj.getUTCFullYear(), m: bj.getUTCMonth() + 1, d: bj.getUTCDate() };
}
function cnDate(y, m, d) {
  return `${y}年${String(m).padStart(2, '0')}月${String(d).padStart(2, '0')}日`;
}

/**
 * 根据订单信息生成两份合同（已填写）。
 * @param {{contractNo:string, buyer:{name:string, phone:string, idNo?:string, address?:string}, qty:number, date?:Date}} order
 */
export function generateContractDocs(order) {
  const qty = Math.max(1, Math.floor(Number(order.qty) || 1));
  const date = order.date instanceof Date ? order.date : new Date();
  const s = bjDate(date);
  /* 结束日：签约日 + 3 个自然年（按北京日期对齐，避免闰年少一天） */
  const endUtc = new Date(Date.UTC(s.y + 3, s.m - 1, s.d));
  const e = { y: endUtc.getUTCFullYear(), m: endUtc.getUTCMonth() + 1, d: endUtc.getUTCDate() };
  const totalPrice = UNIT_PRICE * qty;
  const monthlyTotal = MONTHLY_RENT * qty;
  const buyer = order.buyer || {};
  const vars = {
    buyerName: buyer.name || '',
    buyerIdNo: buyer.idNo || '',
    buyerAddress: buyer.address || '',
    buyerPhone: buyer.phone || '',
    contractNo: order.contractNo || '',
    signDate: cnDate(s.y, s.m, s.d),
    startDate: cnDate(s.y, s.m, s.d),
    endDate: cnDate(e.y, e.m, e.d),
    unitPrice: String(UNIT_PRICE),
    qty: String(qty),
    totalPrice: String(totalPrice),
    totalPriceCn: amountToChinese(totalPrice),
    monthlyTotal: String(monthlyTotal),
    monthlyTotalCn: amountToChinese(monthlyTotal),
    deliverPlace: buyer.address ? `甲方机房（由甲方代为接收、上架部署）；通讯地址：${buyer.address}` : '甲方机房（由甲方代为接收、上架部署）',
  };
  const sign = `本合同由小鱼来了于 ${cnDate(s.y, s.m, s.d)} 根据用户提交的咨询信息自动生成（咨询编号 ${order.orderNo || ''}），最终以双方正式签署的书面合同为准。`;
  return {
    purchaseHtml: renderContractHtml(PURCHASE, vars, { sign }),
    hostingHtml: renderContractHtml(HOSTING, vars, { sign }),
    purchaseText: renderContractText(PURCHASE, vars, { sign }),
    hostingText: renderContractText(HOSTING, vars, { sign }),
    vars,
  };
}

export default { UNIT_PRICE, MONTHLY_RENT, amountToChinese, CONTRACT_TEMPLATES, renderContractHtml, renderContractText, getTemplateHtml, generateContractDocs };
