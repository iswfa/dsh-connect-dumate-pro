# 自动抓号改造说明

本文件说明 `dsh-connect-dumate-pro` 相对上游 `danniod/dsh-connect-dumate` 的自动抓号改造，以及致谢关系。

## 改了什么

原版只支持「手动粘贴 Cookie / 浏览器扫码登录」，不读本机 DuMate 桌面端的登录态。已登录桌面客户端的用户仍要手动添加账号。

本 fork 在 `lib/index.js` 增加两个纯本机函数：

- `readLocalDuMateAccounts()`：从 `%APPDATA%\qianfan-desktop-app\auth.json` 与 `.cookie-key` 读取全部 `accountProfiles[]`，按 `[12B iv][16B tag][ciphertext]`、AES-256-GCM、tag 前置解出 Cookie，过滤统计/无关域后拼成 `k=v; ...`。
- `autoCaptureLocal()`：`apply()` 启动时、账号池为空时把解出的账号按 BDUSS 尾去重导入原账号池，随后原有的 token 换发、模型发现、tools 转发、账号轮换全部照常工作。

除这两个函数及其调用外，Host 原逻辑未改动。

## 算法来源与致谢

解密排布与过滤清单直译自本工作区的 `01_源码_walingo-ai-hub/adapters/dumate.go`（MIT），其源头是 [dumate2api](https://github.com/wearetheone777/dumate2api)（MIT）。在此一并致谢。

原插件作者 **dannio**（danniod/dsh-connect-dumate，MIT）的 LICENSE 与署名按 MIT 要求原样保留，见 `LICENSE` 与 `THIRD_PARTY_NOTICES.md`。

## 隐私

解密后的 Cookie 只写入本插件自己的设置文件 `~/.dsh/dsh-connect-dumate-pro.settings.json`（原版即明文 0600 存储），不上传、不外发。本项目与 `dumate2api` 不共享数据文件。
