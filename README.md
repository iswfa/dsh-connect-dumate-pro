# dsh-connect-dumate-pro

## 🎁 邀请有礼

**用 Dumate 走我的专属链接，咱俩各领 2000 积分，我的邀请码是：`6FBJD8V`**

把 **DuMate（百度搭子）** 云端模型接入 **DeepSeek Harness（DSH）** 的模型提供方插件。

本插件 fork 自 [danniod/dsh-connect-dumate](https://github.com/danniod/dsh-connect-dumate)（MIT，Copyright (c) 2026 dannio），在保留原作者全部致谢与许可证声明的前提下，针对本机使用场景做了三点改造：

1. **自动抓取本机 DuMate 桌面端登录态**（原版只支持手动贴 Cookie / 浏览器扫码）；
2. **界面只出现在宿主「设置」页**，遵循 WorkBuddy / Trae 的原生分区规则，不在插件页重复放设置；
3. **界面换毛玻璃风格**（对齐设计稿），并修复了滚动、跳转、提示等交互问题。

当前版本 `1.2.3`，适配 DSH `^0.3.0-rc.1`。

## 最近更新

### v1.2.3（2026-12-22）：签到/抽奖反馈文案

- 手动签到返回并显示「签到成功」「今日已签到」「签到失败，请重试。」「签到处理中，请稍后刷新。」。
- 手动抽奖点击后显示「抽奖中…」；当天次数用完显示「今日抽奖次数已用完」；抽中后显示
  「最近抽奖：抽到 N 积分」或奖品名称。

### v1.2.2（2026-12-22）：自动抽奖门槛修复

- 自动抓取的桌面端账号没有 `consoleCookieVerified` 标记，抽奖会直接返回 `loginRequired`，自动抽奖永远不真正请求上游。
- 现在只要 Cookie 已含 `BDUSS` + `bce-long-term-sessionid` 的 console 会话，就允许抽奖；已有账号无需重新登录。
- 上游抽奖接口已实测成功（当前客户端版本 1.0.102.652）：抽中 50 积分，剩余次数 1 → 0。

### v1.2.1（2026-12-22）：修复积分签到 / 抽奖

- **现象**：点「立即签到」显示“签到未确认，请重试”；`loginBonusInfo` 正常且 `hasIssued=false`，但
  `POST /api/dumate/points/loginBonus` 返回 HTTP 200 + `code:410105`
  「您当前版本无法参加此活动，请更新成最新版本」。
- **修复**：签到/抽奖读取本机 `%APPDATA%\qianfan-desktop-app\app.json` 的客户端版本
  （读不到回退 `1.0.102.652`），发送 `dumate-version` 与桌面客户端头；不再无版本（签到）
  或写死 `1.0.92`（抽奖）。
- **更新后**请重启 DSH / 重载插件；若本机搭子客户端版本过旧，仍可能被上游拒绝，请先更新客户端。

### v1.2.0（2026-12-19）：识图能力

- 设置页模型表格新增「识图」列（支持 / 不支持 / 未知）。
- 修复普通多模态模型（如 `qwen4-max`）的 `inputModalities` 被写死为仅 `text`，导致 DSH 宿主
  粘贴图片时提示“当前模型不支持图片”的问题。

完整版本记录见 [CHANGELOG.md](CHANGELOG.md)。

## 功能

- **自动抓号**：启动时读取 `%APPDATA%\qianfan-desktop-app\auth.json` + `.cookie-key`，用 AES-256-GCM 解出 `accountProfiles[]` 的全部账号 Cookie，按 BDUSS 尾去重后导入账号池。无需手动粘贴 Cookie。
- **账号池**：按账号向云端换发短期 token（提前 5 分钟刷新、并发去重、401 清缓存），双域容灾，Cookie 明文落在 `~/.dsh/dsh-connect-dumate-pro.settings.json`（mode 0600），任何公开响应不回显 Cookie。
- **模型目录**：只来自云端网关 `GET https://dumate-svc.baidu.com/gateway/apis/v1/models`，按 id 过滤 embedding / rerank / ocr / image 等非对话条目；自动模型折叠为 text / mm 两个通道，各档位可逐次切换。
- **识图标记**：设置页模型表格里的「识图」列直接显示上游 `modalities.input` 是否含 `image`（支持 / 不支持 / 未知），与模型目录里的 `multimodalFlag` 一致。
- **tools 转发**：向上游转发 `tools` / `tool_choice`，把上游 `tool_calls` 分片累积成 DSH 的 tool-call 块。已实测：用 `model-text` 带工具请求，网关返回 `finish_reason: tool_calls` 与完整函数调用。
- **积分 / 签到 / 抽奖**：按账号查余额与近 30 日流水，签到与抽奖相互独立、默认关闭、逐账号 opt-in；余额与即将过期积分四舍五入展示，失败保留上次快照。
- **composer 积分胶囊**：仅在聊天窗口选中 dumate 模型时显示；点开看账号池，右上角齿轮直接跳到宿主「设置 → DuMate Pro」。

## 已实测的限制

- **429 是模型/通道级的动态限流**：同一账号下某个模型可能返回 `HTTP 429 user_rate_limit_exceeded`，而其它模型正常；列表里的模型 id 是通道别名，网关会动态映射到真实模型（如 `deepseek-v41-flash` → `deepseek-v4.1-flash-low-latency-1017`），所以即使高端账号也可能被某个模型通道限流。遇到 429 请换模型，或等预计恢复时间过去后再试；短时间内反复重试会重置/延长惩罚窗口。这不是插件 bug，也不是账号等级问题。
- 插件不会主动重试 429：它读取响应头 `Guard-Retry-After-Ms`（或标准 `Retry-After`），把**错误码与预计恢复时间**显示在模型列表该模型行，并做按「账号 + 模型」冷却，避免再次打到上游延长惩罚；其它模型不受影响。
- 会话标题生成等系统内部请求同样走 dumate provider，若该模型被限流同样会显示 429。
- 图片输入能力取决于具体模型的多模态标记，未逐一验证。
- 签到/抽奖活动会携带本机 DuMate 客户端版本（读取 `app.json`，缺省回退 `1.0.102.652`）；若上游返回
  `410105 您当前版本无法参加此活动，请更新成最新版本`，请先更新本机搭子客户端再重启插件。

> 429 机制、症状与来源出处见 [`CHANGELOG.md`](CHANGELOG.md)（v1.1.2 条目）。

## 安装

插件管理器安装本地目录：设置 → 插件 → 添加插件 → 指向本目录；或用 `plugin_manager install_bundle` 指向本目录。profile 会自动加入 `dsh-connect-dumate-pro` bundle。

安装后在左侧栏「设置 → DuMate Pro」配置账号与模型；聊天窗口选中 dumate 模型后会看到积分胶囊。

## 致谢与许可

本项目基于 danniod/dsh-connect-dumate（MIT）改造，完整第三方声明见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)，自动抓号部分的算法来源见 [`AUTOCAPTURE-NOTE.md`](AUTOCAPTURE-NOTE.md)。原 `LICENSE` 中的版权声明按 MIT 要求原样保留。

本 fork 的改造部分：`lib/index.js`（自动抓号 + settings 注册）、`lib/client.js`（毛玻璃 UI + 设置页接入）、`icon.svg`。产品名、图标、界面文案均已改为 pro 版，但**不抹除原作者署名与 MIT 声明**。

## 🔗 相关地址

| 渠道 | 地址 |
|---|---|
| **官网作品页**（含设置界面演示与安装说明） | https://www.dabangui.com/app/dsh-connect-dumate-pro/ |
| **npm 包** | https://www.npmjs.com/package/dsh-connect-dumate-pro |
| **GitHub 源码** | https://github.com/iswfa/dsh-connect-dumate-pro |

## 👤 作者

**李星星**

- 抖音：`103991452`
- 官网：[dabangui.com](https://dabangui.com)

## 📄 许可协议

MIT License © 2026 李星星（pro fork 改造部分）；上游 danniod/dsh-connect-dumate 的 MIT 声明原样保留，见 [`LICENSE`](LICENSE)。
