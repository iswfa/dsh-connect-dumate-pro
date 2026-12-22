# dsh-connect-dumate-pro

A model provider plugin that connects **DuMate (Baidu Dazi)** cloud models to **DeepSeek Harness (DSH)**.

Forked from [danniod/dsh-connect-dumate](https://github.com/danniod/dsh-connect-dumate) (MIT, Copyright (c) 2026 dannio). The original author's attribution and license notice are preserved in full. This fork adds three things for local-desktop use:

1. **Automatic capture of the local DuMate desktop login state** (the original only supported pasting a cookie / browser sign-in);
2. **UI lives only in the host Settings page**, following the native section rule used by WorkBuddy / Trae — no duplicate settings card on the Plugins page;
3. **Glassmorphism UI** aligned with the design mockup, plus fixes for scrolling, navigation and feedback.

Current version `1.2.3`, targeting DSH `^0.3.0-rc.1`.

## Recent updates

### v1.2.3 (2026-12-22): clearer check-in / draw feedback

- Manual check-in now reports “Checked in successfully”, “Checked in today”, “Check-in failed. Please try again.” or “Check-in in progress. Refresh shortly.”.
- Manual draw shows “Drawing…” immediately; when no draws remain it shows “No draws remaining today”; successful draws show the points/prize result.

### v1.2.2 (2026-12-22): auto-draw gate fix

- Auto-captured desktop accounts had no `consoleCookieVerified` flag, so draw returned `loginRequired` immediately and auto-draw never reached upstream.
- Draw now accepts a cookie that already carries the console session (`BDUSS` + `bce-long-term-sessionid`); existing accounts need no re-login.
- Upstream draw POST verified with the current client version (1.0.102.652): won 50 points, remaining draws went 1 → 0.

### v1.2.1 (2026-12-22): check-in / draw fix

- **Symptom**: clicking “Check in now” failed with “Check-in not confirmed. Please try again”; `loginBonusInfo` worked and returned `hasIssued=false`, but `POST /api/dumate/points/loginBonus` returned HTTP 200 with `code:410105` — “您当前版本无法参加此活动，请更新成最新版本”.
- **Fix**: check-in/draw now read the local DuMate desktop client version from `%APPDATA%\qianfan-desktop-app\app.json` (fallback `1.0.102.652`) and send `dumate-version` plus desktop client headers. Previously check-in sent no version and draw was hard-coded to `1.0.92`.
- **After updating**, restart DSH or reload the plugin. If the installed DuMate desktop client itself is too old, upstream may still reject it; update the client first.

### v1.2.0 (2026-12-19): image-input capability

- The settings model table now has a “Vision” column (Supported / Not supported / Unknown).
- Fixed direct multimodal models (e.g. `qwen4-max`) reporting `inputModalities` as text-only, which made DSH block pasted images with “the current model does not support images”.

See [CHANGELOG.md](CHANGELOG.md) for the full history.

## Features

- **Auto capture**: on startup, reads `%APPDATA%\qianfan-desktop-app\auth.json` + `.cookie-key`, decrypts every `accountProfiles[]` cookie with AES-256-GCM, dedupes by BDUSS tail and imports them into the account pool. No manual cookie pasting.
- **Account pool**: exchanges per-account short-lived tokens (5-minute early refresh, de-duplicated, 401 cache clear), dual-domain failover, cookies stored at `~/.dsh/dsh-connect-dumate-pro.settings.json` (mode 0600), never echoed back in any public response.
- **Model catalog**: only from `GET https://dumate-svc.baidu.com/gateway/apis/v1/models`, filtering non-chat entries; auto-models fold into text / mm channels with switchable reasoning levels.
- **Tools passthrough**: forwards `tools` / `tool_choice` upstream and accumulates `tool_calls` fragments into DSH tool-call blocks. Verified: a tool request with `model-text` returned `finish_reason: tool_calls` with a complete function call.
- **Points / check-in / draw**: per-account balance and 30-day ledger, independent opt-in check-in and draw, rounded balances, last snapshot kept on failure.
- **Composer chip**: shows only when a dumate model is selected in the chat window; click for the account pool, gear icon jumps straight to Settings → DuMate Pro.

## Verified limitations

- **429 is model/channel-scoped dynamic rate limiting**: a model may return `HTTP 429 user_rate_limit_exceeded` for one account while other models work; the catalog ids are channel aliases that the gateway maps to a real model (e.g. `deepseek-v41-flash` → `deepseek-v4.1-flash-low-latency-1017`), so even a high-tier account can be limited on one model channel. Switch model or wait out the estimated recovery time; retrying rapidly resets/extends the penalty window. This is not a plugin bug or an account-tier issue.
- The plugin never retries 429 itself: it reads `Guard-Retry-After-Ms` (or the standard `Retry-After`), shows the **error code and estimated recovery time** on that model row in the model list, and cools down per (account, model) so the same upstream is not hit again; other models are unaffected.
- Internal system requests (e.g. session title) also go through the dumate provider and may surface 429 for that model.
- Image input depends on each model's multimodal flag and has not been exhaustively verified.
- Check-in/draw carry the local DuMate desktop client version (read from `app.json`, fallback `1.0.102.652`). If upstream returns `410105` (“your current version cannot join this activity; please update”), update the local DuMate client before retrying.

> See the [CHANGELOG](CHANGELOG.md) (v1.1.2) for the 429 mechanism and source references.

## Install

Add this directory via the plugin manager (Settings → Plugins → Add plugin), or call `plugin_manager install_bundle` on the directory. The profile gains a `dsh-connect-dumate-pro` bundle automatically. Configure accounts and models under Settings → DuMate Pro; the points chip appears in chat once a dumate model is selected.

## Attribution & license

Built on danniod/dsh-connect-dumate (MIT). Full third-party notices are in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md); the auto-capture algorithm's origin is documented in [`AUTOCAPTURE-NOTE.md`](AUTOCAPTURE-NOTE.md). The original `LICENSE` copyright line is retained verbatim per MIT.

Fork changes: `lib/index.js` (auto capture + settings registration), `lib/client.js` (glass UI + settings integration), `icon.svg`. Product name, icon and UI copy are rebranded to pro, without removing the original author's attribution or the MIT notice.
