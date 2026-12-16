# pro fork 相对上游的改动索引

本目录其余文档（`README.md` / `README.en.md` / `DESIGN.md`）以及仓库根的 `RELEASING.md` 是上游
`danniod/dsh-connect-dumate` v1.0.0 的原文档，按 MIT 要求随包保留。本文说明 pro fork 的实际差异；
**凡上游文档与本文冲突，以本文和根目录 `README.md` 为准。**

## 版本与标识

- 包名：`dsh-connect-dumate-pro`（上游 `dsh-connect-dumate`）
- 版本：`1.1.0`（上游 `1.0.0`）
- Cordis 行 id / 路由前缀 / 设置文件：`dsh-connect-dumate-pro`
- 上游致谢与 MIT 声明原样保留，见根 `LICENSE`、`THIRD_PARTY_NOTICES.md`。

## 功能差异

| 项 | 上游 | pro fork |
|---|---|---|
| 账号来源 | 手动贴 Cookie / 浏览器扫码 | 启动时自动解密本机 DuMate 桌面端 `auth.json` 入池（手动方式保留） |
| 设置界面位置 | 插件页 + 宿主设置页 | **仅**宿主「设置 → DuMate Pro」 |
| 视觉 | 原版简洁样式 | 毛玻璃主题（对齐设计稿 `dsh_connect_dumate.html`） |
| composer 胶囊齿轮 | 打开插件自己的弹窗 | 直接跳转宿主设置页并选中 DuMate Pro |
| 滚动 | 内部滚动容器 | 统一交给宿主 `.options` 滚动 |
| 图标 | 原版图标 | 云节点渐变图标（`icon.svg`） |
| tools | 转发实现 | 代码保留原实现；实测 `model-text` 带工具返回 `tool_calls` |

上游文档里关于 `src/` 20 个文件、`tests/` 238 用例、`tsdown` 构建、`npm pack`、`RELEASING.md`
发布流程、`docs/DESIGN.md` 逐文件头标注的描述，针对的是上游源码仓库；pro fork 的工作区只保留
运行所需的编译产物（`lib/index.js`、`lib/client.js`、`lib/index.d.ts`）与打包文件，**不含 `src/`、`tests/`、
`scripts/` 与构建配置**，因此那些描述不适用于本 fork 的目录结构，但作为上游致谢记录保留。

## 已知限制（pro 版实测）

- 429 是**模型/通道级的动态限流**：同一账号下某个模型可能返回 `HTTP 429 user_rate_limit_exceeded`，
  而其它模型正常；列表里的模型 id 是通道别名，网关会动态映射到真实模型（如 `deepseek-v41-flash` →
  `deepseek-v4.1-flash-low-latency-1017`），因此即使高端账号也可能被某个模型通道限流。
- 429 的真实恢复期在非标准毫秒头 `Guard-Retry-After-Ms`，每次被拒请求会重置/延长惩罚窗口——不要立刻重试。
  插件按「账号 + 模型」冷却并展示错误码与预计恢复时间（模型列表对应行），其它模型不受影响；不主动重试 429。
- 聊天会话标题等系统内部请求也走 dumate provider，若当前模型被限流同样显示 429。
- 机制与来源出处见 [`CHANGELOG.md`](../CHANGELOG.md)（v1.1.2 条目）。
