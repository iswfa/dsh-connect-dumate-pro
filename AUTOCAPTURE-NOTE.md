# 本 fork 的说明

本目录 fork 自 [danniod/dsh-connect-dumate](https://github.com/danniod/dsh-connect-dumate) v1.0.2（MIT，Copyright (c) 2026 dannio），保留原作者、原 LICENSE 和产品名 `dsh-connect-dumate`，全部模型路由 / 账号池 / tools 转发 / 设置页 / 客户端 UI 均为原实现，未作删改。

## 唯一改动：启动时自动读取本机 DuMate 桌面端登录态

原版只支持"手动粘贴 Cookie / 浏览器扫码登录"，不读本机 DuMate 客户端的登录态文件，导致已登录桌面客户端的用户仍要手动添加账号。

本 fork 在 `lib/index.js` 增加了：

- `readLocalDuMateAccounts()`：从 `%APPDATA%\qianfan-desktop-app\auth.json` 与 `.cookie-key` 解密出全部 `accountProfiles[]` 的 Cookie，排布 `[12B iv][16B tag][ciphertext]`、AES-256-GCM、tag 前置，密钥 32 字节。过滤统计/无关域后拼成 `k=v; ...` Cookie 串。
- `autoCaptureLocal()`：在 `apply()` 启动时（账号池为空时）把上述 Cookie 幂等导入原账号池（按 BDUSS 尾去重），随后原有的 token 换发、模型发现、tools 转发、账号池轮换全部照常工作。

解密算法直译自 [walingo-ai-hub](https://github.com/)（本工作区 `01_源码_walingo-ai-hub/adapters/dumate.go` → 实际为 `dumate.go`，MIT），其源头是 [dumate2api](https://github.com/wearetheone777/dumate2api)（MIT）。在此一并致谢。

## 隐私

解密后的 Cookie 只写入本插件自己的设置文件 `~/.dsh/dsh-connect-dumate.settings.json`（原版就是明文 0600 存储），不上传、不外发。

## 版本

`1.0.3-autocapture.1`。因 `engines.dsh` 仍为 `^0.3.0-rc.1`，与当前 DSH 0.3.0-rc.2 兼容。
