# dsh-connect-dumate-pro

A model provider plugin that connects **DuMate (Baidu Dazi)** cloud models to **DeepSeek Harness (DSH)**.

Forked from [danniod/dsh-connect-dumate](https://github.com/danniod/dsh-connect-dumate) (MIT, Copyright (c) 2026 dannio). The original author's attribution and license notice are preserved in full. This fork adds three things for local-desktop use:

1. **Automatic capture of the local DuMate desktop login state** (the original only supported pasting a cookie / browser sign-in);
2. **UI lives only in the host Settings page**, following the native section rule used by WorkBuddy / Trae — no duplicate settings card on the Plugins page;
3. **Glassmorphism UI** aligned with the design mockup, plus fixes for scrolling, navigation and feedback.

Current version `1.1.0`, targeting DSH `^0.3.0-rc.1`.

## Features

- **Auto capture**: on startup, reads `%APPDATA%\qianfan-desktop-app\auth.json` + `.cookie-key`, decrypts every `accountProfiles[]` cookie with AES-256-GCM, dedupes by BDUSS tail and imports them into the account pool. No manual cookie pasting.
- **Account pool**: exchanges per-account short-lived tokens (5-minute early refresh, de-duplicated, 401 cache clear), dual-domain failover, cookies stored at `~/.dsh/dsh-connect-dumate-pro.settings.json` (mode 0600), never echoed back in any public response.
- **Model catalog**: only from `GET https://dumate-svc.baidu.com/gateway/apis/v1/models`, filtering non-chat entries; auto-models fold into text / mm channels with switchable reasoning levels.
- **Tools passthrough**: forwards `tools` / `tool_choice` upstream and accumulates `tool_calls` fragments into DSH tool-call blocks. Verified: a tool request with `model-text` returned `finish_reason: tool_calls` with a complete function call.
- **Points / check-in / draw**: per-account balance and 30-day ledger, independent opt-in check-in and draw, rounded balances, last snapshot kept on failure.
- **Composer chip**: shows only when a dumate model is selected in the chat window; click for the account pool, gear icon jumps straight to Settings → DuMate Pro.

## Verified limitations

- **`deepseek-v41-flash` is rate-limited** by Baidu at the user level: the same account returns `HTTP 429 user_rate_limit_exceeded` for this model while `model-text` and `deepseek-v4-flash-0731` work. Switch model or wait for the window to pass — this is not a plugin bug.
- Internal system requests (e.g. session title) also go through the dumate provider and may surface 429 for that model.
- Image input depends on each model's multimodal flag and has not been exhaustively verified.

## Install

Add this directory via the plugin manager (Settings → Plugins → Add plugin), or call `plugin_manager install_bundle` on the directory. The profile gains a `dsh-connect-dumate-pro` bundle automatically. Configure accounts and models under Settings → DuMate Pro; the points chip appears in chat once a dumate model is selected.

## Attribution & license

Built on danniod/dsh-connect-dumate (MIT). Full third-party notices are in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md); the auto-capture algorithm's origin is documented in [`AUTOCAPTURE-NOTE.md`](AUTOCAPTURE-NOTE.md). The original `LICENSE` copyright line is retained verbatim per MIT.

Fork changes: `lib/index.js` (auto capture + settings registration), `lib/client.js` (glass UI + settings integration), `icon.svg`. Product name, icon and UI copy are rebranded to pro, without removing the original author's attribution or the MIT notice.
