# 更新说明（CHANGELOG）

本文件记录 `dsh-connect-dumate-pro` 的版本变更。上游 `danniod/dsh-connect-dumate` 的原始记录见原仓库。

## v1.2.3 — 2026-12-22

### 签到/抽奖操作反馈更准确

- 手动签到现在区分：`already`（今日已签到）、`done`（签到成功）、`pending`（签到处理中）；
  界面分别显示「今日已签到」「签到成功」「签到处理中，请稍后刷新。」；失败显示「签到失败，请重试。」
  （不再用含糊的“签到未确认”）。
- 手动抽奖点击后即显示「抽奖中…」；当天次数已用完时显示「今日抽奖次数已用完」；
  抽中后继续显示「最近抽奖：抽到 N 积分」或奖品名称。
- 抽奖不再被 `consoleCookieVerified` 挡住：v1.2.2 已支持自动抓取账号的 console Cookie，
  本版补齐操作状态反馈。

## v1.2.2 — 2026-12-22

### 修复自动抽奖被 consoleCookieVerified 误挡

- 现象：自动抓取的桌面端账号 `consoleCookieVerified` 没有写入，`draw()` / `createDrawFlow` 会直接返回
  `loginRequired`，自动抽奖永远不真正请求上游；账号页显示“抽奖需重新登录”。
- 修复：抽奖判定改为 `consoleCookieVerified === true` **或** Cookie 已含 console 会话
  （`BDUSS` + `bce-long-term-sessionid` 双 cookie）；自动导入、手动粘贴 Cookie 满足条件时也写上该标记。
  已有自动抓取账号无需重新登录即可通过。
- 实测：用本机当前客户端版本（1.0.102.652）调用 `growth-plan/draw` POST 成功，抽中 50 积分，
  `remaining_draws` 从 1 变为 0；同一请求使用该账号 Cookie（不带 `consoleCookieVerified` 标记）。

## v1.2.1 — 2026-12-22

### 修复积分签到 / 抽奖被上游版本校验拒绝（410105）

- 现象：设置页点「立即签到」失败；直接调用上游 `POST /api/dumate/points/loginBonus` 返回
  HTTP 200 但 `{"code":410105,"success":false,"result":false}`，message 为
  「您当前版本无法参加此活动，请更新成最新版本」。`loginBonusInfo` 能正常返回，`hasIssued` 一直为 false。
- 原因：`dumate-pro` 签到请求没有带客户端版本头；抽奖请求里的 `dumate-version` 仍写死为 1.0.92。
  上游活动接口已要求较新版本，本机搭子客户端当前为 1.0.102.652。
- 修复：
  - 新增 `readDumateClientVersion()`：读取本机 `%APPDATA%/qianfan-desktop-app/app.json` 的版本
    （优先取 `pendingLaunchReports[].version` / `fileAssociationSyncVersion` 中最高者），
    读不到回退到 `1.0.102.652`。
  - `checkInRequest()` 补齐 `dumate-version`、`x-dumate-client-type: desktop`、`x-dumate-channel: default`、
    对应 User-Agent 与 `content-type: application/json`。
  - `drawRequest()` 不再写死 1.0.92，统一使用 `readDumateClientVersion()` 与同一 UA。
- 实测（2026-12-22）：用本机版本 1.0.102 调用签到接口成功，响应 `code:0 / success:true`，
  `loginBonusInfo.hasIssued` 由 false 变 true，余额从 4500 增至 5000。

## v1.2.0 — 2026-12-19

### 设置页模型列表显示识图能力

- `lib/client.js`：模型表格新增「识图」列（英文为 `Vision`），逐模型显示上游声明的图片输入能力
  （`multimodalFlag`，来自云端目录 `modalities.input` 是否含 `image`）：支持 / 不支持 / 未知，
  并在提示里说明判定依据。`multimodalFlag` 为 `null` 的旧缓存或未声明输入模态的条目显示「未知」。
- `lib/index.js`：修复普通模型（`qwen4-max` 等）的 `inputModalities` 被错误地固定成仅 `text` 的问题。
  `toDiscoveredModels` 与 `resolveModel` 现在按模型自身 `multimodalFlag` 声明 `["text","image"]`
  （自动组仍只有 `mm` 通道声明图片）。此前 DSH 宿主会因此把普通识图模型判为“当前模型不支持图片”，
  粘贴图片时直接被拦截、请求发不出去。

## v1.1.2 — 2026-12-16

### 429 限流：记录预计恢复时间与错误码，并按「账号 + 模型」冷却

**现象（实测）**：一个账号在某个模型上返回 `HTTP 429 user_rate_limit_exceeded` 时，同账号的其它模型仍正常；
429 的响应头里真实恢复期放在非标准毫秒头 `Guard-Retry-After-Ms`（如 939211ms ≈ 15.6 分钟），没有标准
`Retry-After`；并且每次被拒请求会重置/延长惩罚窗口——所以「失败后立刻重试」只会让冷却更久。

**改动**：
- `lib/index.js`
  - `failureFromResponse`：429 文案改为只含 HTTP 状态、上游错误码与预计恢复时间（例如
    `HTTP 429 user_rate_limit_exceeded，预计约 16 分钟后恢复`）；恢复时间依次取 `Guard-Retry-After-Ms`（毫秒）→
    `Retry-After`（秒）。
  - `DumateAdapter`：按 `账号 + 模型` 记录限流冷却（`noteRateLimit` / `rateLimitOf`），冷却期内对该组合直接返回
    同样的 429 错误码与剩余时间，不再打到上游；**其它模型、其它账号不受影响**；到期自动清除。
  - 429 不触发重试：插件不内置重试循环；返回的 `providerRetryAfterMs` 超过宿主默认最大退避时会放弃本次重试。
  - `statusExtras` 暴露 `rateLimits`（仅含模型、错误码、预计恢复毫秒数，不含凭据与请求内容）。
- `lib/client.js`
  - 模型列表的模型行显示限流提示（`限流中 · 约 N 分钟后恢复 · 错误码`），只展示错误码与预计恢复时间，不写来源出处。

**来源与出处（不写入插件设置页）**：
- [yetone/magpie#9250](https://github.com/yetone/magpie/issues/9250)——实测 429 响应头含
  `Guard-Retry-After-Ms`（真实恢复期），无标准 `Retry-After`；每次被拒请求会重置/延长惩罚窗口。
- [yetone/magpie#9310](https://github.com/yetone/magpie/issues/9310)——部分厂商按**模型/通道级**独立限流池；
  同一账号下某模型 429 时，官方客户端调其它通道仍 200。
- [MYCF711/magpie-dumate-plus PR #11](https://github.com/MYCF711/magpie-dumate-plus/pull/11)——按
  `(accountId, model)` 的模型级 429 隔离实现（429→404，默认关），避免冻结同账号其它模型。
- [R227BOUT/magpie-dumate#19](https://github.com/R227BOUT/magpie-dumate/issues/19)——模型/通道限流与请求头差异的实测记录。
- 本插件实测：同账号下 `deepseek-v41-flash` 返回 429 时 `model-text`、`deepseek-v4-flash-0731` 正常；
  429 响应带 `Guard-Retry-After-Ms`；成功响应头含 `x-dumate-gw-realmodel`（别名 → 真实模型映射）。

**影响**：选中的模型若被限流，模型列表行会显示错误码与预计恢复时间；会话内 429 的错误文本改为
`HTTP 429 <错误码>，预计约 N 分钟后恢复`。

## v1.1.1 及更早

- v1.1.1：账号池说明文案加入邀请码提示（zh/en）。
- v1.1.0：更名 `dsh-connect-dumate-pro`；自动抓取本机 DuMate 登录态；仅在宿主设置页提供界面；毛玻璃 UI；
  composer 积分胶囊仅在选中 dumate 模型时显示；齿轮跳转宿主设置页并选中本分区；composer 胶囊与设置页滚动修复。
- 上游 `danniod/dsh-connect-dumate` v1.0.0：云端账号池、模型目录、积分/签到/抽奖、tools 转发等。
