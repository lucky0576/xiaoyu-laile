# GEO 自建平台方案（借鉴 360，不复用 360）

> 决策：**2026-12-08**
> 参照 360智见 GEO 工具版 3.0 的产品结构与指标口径，**自己实现**；
> 不采购、不代理、不依赖第三方 GEO 工具；部署在现有腾讯云服务器上。

## 一、为什么这么定

| 选项 | 问题 |
|---|---|
| 直接用 360 智见 | 数据在别人手里；账号是发布端（`user_type=2`），报告端要另外申请；客户看到的是别人的品牌 |
| 代理/转售 | 服务变成别人的交付，我们只挣差价；口径受制于人 |
| **自建（选这个）** | 每题回答留档、指标可逐条复查、品牌是我们自己的；边际成本只有 AI 调用的钱 |

借鉴的是**信息架构与指标定义**（行业通行口径），不是代码也不是产品。

## 二、借鉴了什么 / 没借鉴什么

**借鉴（用来自建）**

- 指标词表：提及率、平均排名、引用数/引用份额、出卡率、曝光、情感倾向、收录平台、信源占比
- 问题集思路：用「客户真的会问的决策类问题」而不是品牌词
- 模块划分：诊断 → 内容 → 分发 → 监测，四段闭环
- 报告结构：总览 + 逐题明细 + 竞品对比

**不借鉴**

- 他们的发布端（自媒体授权 / RPA 分发）——这属于账号代运营，我们先用合作渠道
- 他们的媒体矩阵数字与案例——那是公开材料，不是我们的交付记录
- 具体实现与私有接口

## 三、已实现：M1 诊断引擎

代码：`src/services/geo-probe.js`（纯 Node，无新依赖）

```
问题集生成  buildQuestionSet({industry, city, count})   → 20 个决策类问题（不含品牌名）
真实提问    askModel(question)                          → 固定模型，不走降级链
判定        analyzeAnswer(answer, {brand, aliases, competitors})
汇总        summarize(rows)                              → 提及率/平均名次/情感/竞品
跑一次      runDiagnose({brand, industry, city, ...})   → 落盘 data/geo/diagnoses/<id>.json
```

接口（`src/routes/geo.js`）：

| 方法 | 路径 | 权限 | 说明 |
|---|---|---|---|
| POST | `/api/geo/diagnose` | 登录 | 跑一次诊断（普通用户 ≤8 题，管理员 ≤20 题，限流） |
| GET | `/api/geo/diagnoses` | 登录 | 诊断历史（摘要） |
| GET | `/api/geo/diagnose/:id` | 登录 | 单份报告（逐题明细 + 回答摘要） |

命令行（给客户出报告 / 定时复跑）：

```bash
node scripts/geo-diagnose.mjs --brand=杭州博引科技有限公司 --industry=污水处理设备 --city=杭州
node scripts/geo-diagnose.mjs --list
node scripts/geo-diagnose.mjs --show=geo_xxxx
```

## 四、指标怎么算（以及它们的边界）

| 指标 | 算法 | 边界（必须跟客户讲清） |
|---|---|---|
| 提及率 | 提到品牌的题数 ÷ **有效**题数 | 调用失败不计入分母；换模型数字不可比 |
| 相对名次 | 在「品牌+别名+竞品」这个已知名单里，按首次出现顺序排 | 只衡量已知名单内的先后，不是全网排名 |
| 情感倾向 | 品牌首次出现处 ±150 字内的正负向词计数 | 规则判定，不做语义理解；极端含蓄的表述可能判中性 |
| 竞品对比 | 同一批问题里各竞品的提及率 | 竞品由用户提供，不是自动发现 |

**三条铁律**

1. **固定模型**：`config.ai.model` 变了，历史数据就不可比，报告里必须记模型名
2. **不走降级**：`ai.js` 的 `chat()` 主接口挂了会切免费通道——诊断**不能**用那条路
3. **问题集固定**：同一个客户每次跑同一批问题，否则数字没有可比性

## 五、部署（腾讯云）

现有站点已经在腾讯云（`110.40.188.37` / `www.xiaoyulaile.icu`），**不需要新服务**：
诊断引擎就跑在同一个 Node 进程里，数据落 `data/geo/diagnoses/`（已被 `.gitignore` 忽略）。

### 1. 上线代码

```bash
cd /opt/xiaoyu-laile
git fetch origin main -q
git reset --hard FETCH_HEAD        # 注意：不要用 reset --hard origin/main，不会更新
systemctl restart xiaoyu-laile
```

### 2. 环境变量

只需要 `AI_API_KEY`（站点 AI 功能本来就在用，已配）。没有它诊断会明确报
`ai_not_configured` 并拒绝跑——**不会**偷偷换免费通道糊弄一份报告。

### 3. 验证

```bash
curl -s http://127.0.0.1:8787/api/health | head -c 200        # 站点活着
node scripts/geo-diagnose.mjs --brand=杭州博引科技有限公司 \
  --industry=污水处理设备 --city=杭州 --limit=3               # 跑一次真诊断
node scripts/geo-diagnose.mjs --list                          # 应该看到刚才那份
```

### 4. 定时复跑（可选）

```bash
# crontab -e  每月 1 号 06:00 给重点客户复跑一次，留档做趋势
0 6 1 * * cd /opt/xiaoyu-laile && AI_API_KEY=$(grep ^AI_API_KEY .env | cut -d= -f2) \
  node scripts/geo-diagnose.mjs --brand=杭州博引科技有限公司 --industry=污水处理设备 --limit=20 >> data/geo/cron.log 2>&1
```

### 5. 数据在哪

`data/geo/diagnoses/<id>.json`，一份一个文件，直接 `cat`/`jq` 就能看，备份跟着站点备份走。

## 六、还没做（M2/M3）

| 阶段 | 内容 | 依赖 |
|---|---|---|
| M2 | 多模型并测（豆包/元宝/通义）：每家一个 key，指标按平台分开算 | 各平台 API 权限 |
| M2 | 引用来源分析：答案里引用了哪些站点，算信源占比 | 需要解析回答里的链接/来源 |
| M3 | 内容生产闭环：诊断出的缺口 → 选题 → 结构化内容 → 分发 | 内容模板 + 分发渠道 |
| M3 | 客户自助看板：`#/geo` 页面里登录看历史诊断与趋势 | 前端页面 + 现有报告接口 |

## 七、和公众号的关系

GEO 公众号（`scripts/mp-geo-article.mjs`）是这套服务的获客入口：
文章里讲的指标就是这里算的指标，CTA 指向的免费诊断就是 `POST /api/geo/diagnose`。

**文案口径**：服务是我们自己的，不提任何第三方工具；行业数据标注来源，不冒充交付记录。
