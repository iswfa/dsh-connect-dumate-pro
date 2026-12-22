window.__ModuleLoader__.load({ id: "dsh-connect-dumate-pro", factory: (require) => { var module = { exports: {} }; var exports = module.exports; Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
//#region \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") for (var keys = __getOwnPropNames(from), i = 0, n = keys.length, key; i < n; i++) {
		key = keys[i];
		if (!__hasOwnProp.call(to, key) && key !== except) __defProp(to, key, {
			get: ((k) => from[k]).bind(null, key),
			enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
		});
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
//#endregion
let react = require("react");
react = __toESM(react, 1);
let react_jsx_runtime = require("react/jsx-runtime");
//#region src/contract.ts
/**
* 参考了谁：无第三方参考实现
* 参考了什么：无
* 改动了什么：本项目自行定义宿主路由与浏览器卡片之间的共享契约（provider id、独立的 Cordis 行 id、路由路径、配置字段名、模型字段结构、文案键），
*             使两侧不各自硬编码，避免刷新/保存/身份键与预算字段在跨模块时漂移；为「改善体验」的本地 DSH 上下文预算提供统一载体；
*             0.2.0 追加账号/积分/连接的公开快照类型；0.3.0起只保留云端账号池（网页 Cookie 换模型 token），删除本机与独立网关模式。
*/
/** 独立的 Cordis 行 id：不复用、不派生自任何其它插件或 Loader 条目 id。 */
const CORDIS_ROW_ID = "dsh-connect-dumate-pro";
const CATALOG_ROUTE = "/api/dsh-connect-dumate-pro/catalog";
const STATUS_ROUTE = "/api/dsh-connect-dumate-pro/status";
const SAVE_ROUTE = "/api/dsh-connect-dumate-pro/save";
const CONNECT_ROUTE = "/api/dsh-connect-dumate-pro/connect";
/** 独立抽奖：POST 触发，与签到路由完全分离。 */
const DRAW_ROUTE = "/api/dsh-connect-dumate-pro/draw";
/** 内置浏览器登录：POST 启动、GET 轮询进度，登录完成把 Cookie 写入账号池。 */
const LOGIN_ROUTE = "/api/dsh-connect-dumate-pro/login";
const ENABLED_MODEL_IDS_FIELD = "enabledModelIds";
const CONTEXT_BUDGETS_FIELD = "contextBudgets";
const AUTO_MODEL_FIELD = "autoLevels";
const AUTO_MODEL_TRACKS = ["text", "mm"];
/** 把限流剩余的毫秒数格式化为「N 分钟 / N 秒」，用于模型行的预计恢复时间。 */
function formatRateWait(ms, lang) {
	const seconds = Math.max(1, Math.ceil(ms / 1e3));
	const zh = lang === "zh";
	if (seconds < 60) return zh ? seconds + " 秒" : seconds + "s";
	const minutes = Math.ceil(seconds / 60);
	if (minutes < 60) return zh ? minutes + " 分钟" : minutes + "m";
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	if (zh) return rest === 0 ? hours + " 小时" : hours + " 小时 " + rest + " 分钟";
	return rest === 0 ? hours + "h" : hours + "h " + rest + "m";
}
const AUTO_MODEL_LEVELS = [
	"L0",
	"L1",
	"L2"
];
/** 会员专享档位（用户口径：L1/L2 是会员档，L0 免费）。 */
const AUTO_MODEL_VIP_LEVELS = ["L1", "L2"];
const DEFAULT_AUTO_LEVELS = {
	text: "L0",
	mm: "L0"
};
/** 两个合成条目 id：dm-auto-model/text 与 dm-auto-model/mm。 */
function autoGroupIdOf(track) {
	return "dm-auto-model/" + track;
}
AUTO_MODEL_TRACKS.map(autoGroupIdOf);
/** 档位对外展示名：L0=Standard / L1=Turbo / L2=Ultra。 */
const AUTO_MODEL_LEVEL_LABELS = {
	L0: "Standard",
	L1: "Turbo",
	L2: "Ultra"
};
/** 某个通道真实存在的推理档位：text 与 mm 都公布云端真实存在的三档。 */
function autoLevelsOf(track) {
	return AUTO_MODEL_LEVELS;
}
/** 把任意档位收敛到该通道真实存在的档位。 */
function coerceAutoChoice(track, level) {
	const levels = autoLevelsOf(track);
	return {
		track,
		level: levels.includes(level) ? level : levels[0]
	};
}
/** 取某通道的有效档位：收敛非法值与缺省。 */
function levelOf(levels, track) {
	return coerceAutoChoice(track, levels?.[track] ?? DEFAULT_AUTO_LEVELS[track]).level;
}
/** 取完整有效档位表：两个通道都收敛，缺省补齐。 */
function levelsOf(levels) {
	return {
		text: levelOf(levels, "text"),
		mm: levelOf(levels, "mm")
	};
}
/** 账号池状态自动刷新间隔，单位秒；0 表示关闭。 */
const ACCOUNT_REFRESH_FIELD = "accountRefreshSeconds";
/** 下拉框允许的档位：0=关闭，其后为秒数。 */
const ACCOUNT_REFRESH_OPTIONS = [
	0,
	15,
	30,
	60,
	300
];
const ACCOUNTS_FIELD = "accounts";
const SCHEDULE_MODE_FIELD = "scheduleMode";
const ACTIVE_ACCOUNT_ID_FIELD = "activeAccountId";
const LOCALE_NAMESPACE = "settings.dumate";
/** 积分展示口径：官方接口会返回小数，余额与即将过期余额一律四舍五入到整数。 */
function roundPoints(value) {
	return Math.round(value);
}
//#endregion
//#region src/context-budget.ts
/**
* 参考了谁：dingminhua/dsh-connect-workbuddy（MIT, Copyright (c) 2026 LaoDing）——插件外观与结构的基准
* 参考了什么：逐模型「本地 DSH 上下文预算」持久化，以及 effectiveContextBudget(native, saved) 用 Math.min 把预算夹到原生上限的做法
* 改动了什么：档位收敛为「≤200K 固定最大值 / >200K 默认 200K 且只能切到模型最大值」两档，不引入 500K；
*             未知上限返回 null，由发现目录省略字段而不猜测；预算值只认正整数并提供闭合/严格两种校验；
*             默认档不落盘（删条目即代表默认）；两档规则由单测验证。
*/
const DEFAULT_CONTEXT_BUDGET = 2e5;
function usable(value) {
	return typeof value === "number" && Number.isFinite(value) && value > 0;
}
/** 两档：默认 200K 与模型最大值；≤200K 或未知时返回空数组（固定使用最大值）。 */
function budgetOptions(nativeWindow) {
	if (!usable(nativeWindow) || nativeWindow <= 2e5) return [];
	return [DEFAULT_CONTEXT_BUDGET, nativeWindow];
}
/** 当前选中档位；没有选择控件时返回 null。 */
function selectedBudget(nativeWindow, savedBudget) {
	if (!usable(nativeWindow) || nativeWindow <= 2e5) return null;
	return savedBudget === nativeWindow ? nativeWindow : DEFAULT_CONTEXT_BUDGET;
}
function positiveInt(value) {
	return typeof value === "number" && Number.isFinite(value) && Number.isInteger(value) && value > 0;
}
/** 宽松校验：读取可能损坏的磁盘文件时丢弃非法条目，只保留「非空 id → 正整数」。 */
function normaliseContextBudgets(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const out = {};
	for (const [id, value] of Object.entries(raw)) if (id.length > 0 && positiveInt(value)) out[id] = value;
	return out;
}
//#endregion
//#region src/card-state.ts
/**
* 参考了谁：dingminhua/dsh-connect-workbuddy（MIT, Copyright (c) 2026 LaoDing）——插件外观与结构的基准
* 参考了什么：模型卡片「刷新是草稿操作、需显式保存」的纯状态机，以及把 404/503 解释为「宿主尚无此路由」并以指数退避重试的节奏
* 改动了什么：状态机同时承载逐模型上下文预算草稿（默认档不存条目、saved 永不被刷新改写）；
*             桌面端 webServer 尚未挂载时的状态分类与退避计算抽成与 React 无关的纯函数便于单测；
*             成功即把延迟重置为 BASE；退避节奏由单测与同场景隔离渲染验证。
*/
const STATUS_RETRY_BASE_MS = 3e3;
const STATUS_RETRY_MAX_MS = 3e4;
/** 404 / 503 = webServer 尚未挂载（继续重试）；其它非 ok 或异常 = 终态错误。 */
function classifyRouteReadiness(catalog, status) {
	if (catalog.status === 404 || catalog.status === 503 || status.status === 404 || status.status === 503) return "unmounted";
	return catalog.ok && status.ok ? "ok" : "error";
}
/** 下一次等待延迟翻倍并封顶；成功时由调用方把状态置回 STATUS_RETRY_BASE_MS。 */
function nextRetryDelay(delay) {
	return Math.min(delay * 2, STATUS_RETRY_MAX_MS);
}
function sameAuto(a, b) {
	return a.text === b.text && a.mm === b.mm;
}
function same(a, b) {
	return a.length === b.length && a.every((x, i) => x === b[i]);
}
function sameBudgets(a, b) {
	const ka = Object.keys(a);
	const kb = Object.keys(b);
	return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
}
function unique(values) {
	return Array.from(new Set(values));
}
/** 默认档（200K）不占条目：存了也视同缺省，避免「选中默认」误判为脏。 */
function prune(budgets) {
	const out = {};
	for (const [id, value] of Object.entries(budgets)) if (value !== 2e5) out[id] = value;
	return out;
}
function dirtyOf(state) {
	return !same(state.draft, state.saved) || !sameBudgets(prune(state.budgets), prune(state.savedBudgets)) || !sameAuto(state.autoLevels, state.savedAutoLevels);
}
function initialCardState(saved = [], budgets = {}, autoLevels = DEFAULT_AUTO_LEVELS) {
	const ids = unique(saved);
	const clean = prune(budgets);
	const levels = levelsOf(autoLevels);
	return {
		saved: ids,
		draft: ids.slice(),
		budgets: clean,
		savedBudgets: clean,
		autoLevels: levels,
		savedAutoLevels: levels,
		dirty: false
	};
}
/** 目录刷新：以最新目录裁剪草稿；saved 与预算草稿保持不变，新出现的模型默认不勾选。 */
function refreshCard(state, discoveredIds) {
	const available = new Set(discoveredIds);
	const draft = unique((state.dirty ? state.draft : state.saved).filter((id) => available.has(id)));
	return {
		...state,
		draft,
		dirty: dirtyOf({
			...state,
			draft
		})
	};
}
/** 勾选/取消只影响草稿。 */
function toggleCard(state, id) {
	const draft = state.draft.includes(id) ? state.draft.filter((x) => x !== id) : unique(state.draft.concat([id]));
	return {
		...state,
		draft,
		dirty: dirtyOf({
			...state,
			draft
		})
	};
}
/** 设置某模型的本地预算；选回默认档即删条目。 */
function setBudget(state, id, value) {
	const budgets = { ...state.budgets };
	if (value === 2e5) delete budgets[id];
	else budgets[id] = value;
	return {
		...state,
		budgets,
		dirty: dirtyOf({
			...state,
			budgets
		})
	};
}
/**
* 设置某个通道的档位，只动这条通道：档位收敛到该通道真实存在的档位
* （mm 只有 L0），另一通道的值原样保留。
*/
function setAutoLevel(state, track, level) {
	const picked = coerceAutoChoice(track, level).level;
	const next = {
		...state.autoLevels,
		[track]: picked
	};
	return {
		...state,
		autoLevels: next,
		dirty: dirtyOf({
			...state,
			autoLevels: next
		})
	};
}
/** 显式保存：把启用清单、预算与自动档位草稿一并提交为 saved。 */
function saveCard(state) {
	const budget = prune(state.budgets);
	return {
		saved: state.draft.slice(),
		draft: state.draft.slice(),
		budgets: budget,
		savedBudgets: budget,
		autoLevels: state.autoLevels,
		savedAutoLevels: state.autoLevels,
		dirty: false
	};
}
/** 放弃草稿：回到 saved。 */
function discardCard(state) {
	const saved = prune(state.savedBudgets);
	return {
		saved: state.saved.slice(),
		draft: state.saved.slice(),
		budgets: saved,
		savedBudgets: saved,
		autoLevels: state.savedAutoLevels,
		savedAutoLevels: state.savedAutoLevels,
		dirty: false
	};
}
//#endregion
//#region src/model-card.tsx
/**
* 参考了谁：dingminhua/dsh-connect-workbuddy（MIT, Copyright (c) 2026 LaoDing）——插件外观与结构的基准；dingminhua/dsh-connect-trae（MIT, Copyright (c) 2026 LaoDing）——表现形式参照
* 参考了什么：设置页按「账号/模型/能力/诊断」分区的 tab 结构、settingsScope 的 getSnapshot / subscribe 用法，
*             逐模型 contextBudget 的下拉选择、以及把 404/503 解释为「宿主尚无此路由」并指数退避重试的节奏
* 改动了什么：0.3.0起删除本机/独立网关/签到抽奖面板，账号 tab 改为云端账号池：列出已登录用户（公开投影）、
*             「添加账号」走内置浏览器登录流程、手动选号/自动轮询调度配置；
*             模型 tab 保留启用与上下文预算；能力 tab 保留刷新频率；诊断 tab 只读展示云端连接与公开状态。
*/
/** 实时结果优先；未查询或查询中时回退到 STATUS 下发的落盘快照。展示口径一律取整。 */
function displayPoints(account, live) {
	const source = live?.id === account.id && live.phase === "ready" ? {
		balance: live.balance,
		expiring: live.expiring
	} : account.points ?? null;
	if (source === null) return null;
	return {
		balance: source.balance === null ? null : roundPoints(source.balance),
		expiring: source.expiring === null ? null : {
			...source.expiring,
			amount: roundPoints(source.expiring.amount)
		}
	};
}
function expiringLabel(expiring, t) {
	if (expiring === null) return null;
	return t("pointsExpiring") + ": " + expiring.amount + " · " + t("pointsExpires").replace("{time}", formatMinute$1(expiring.expiresAt));
}
function pointsDescription(record, t) {
	if (record.kind !== "charge") return record.description;
	if (record.description === "free_grant") return t("pointsGrantFree");
	if (record.description === "point_clear") return t("pointsGrantClear");
	if (record.description === "reward") return t("pointsGrantReward");
	return record.description;
}
function drawLabel(draw, t) {
	switch (draw.kind) {
		case "points": return Number.isFinite(draw.points) ? t("drawPoints").replace("{points}", String(draw.points)) : t("drawUnconfirmed");
		case "prize": return typeof draw.name === "string" && draw.name ? t("drawPrize") + draw.name : t("drawUnconfirmed");
		case "loginRequired": return t("drawLoginRequired");
		case "statusUnavailable": return t("drawStatusUnavailable");
		case "skipped": return t("drawSkipped");
		default: return t("drawUnconfirmed");
	}
}
function fieldOf$1(value, key) {
	if (!value || typeof value !== "object") return void 0;
	return value[key];
}
function enabledIdsOf(value) {
	const field = fieldOf$1(value, ENABLED_MODEL_IDS_FIELD);
	return Array.isArray(field) ? field.filter((id) => typeof id === "string") : [];
}
function asSnapshot(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function budgetsOf(value) {
	return normaliseContextBudgets(fieldOf$1(value, CONTEXT_BUDGETS_FIELD));
}
/** 模型来源只做展示：云端网关（附最近一次取到目录的时间），或取不到时的 model-text 回退项。 */
function catalogSourceLabel(source, discoveredAt, t) {
	const updated = typeof discoveredAt === "number" && Number.isFinite(discoveredAt) ? t("diagSourceUpdated").replace("{time}", formatTimestampMinute(discoveredAt)) : null;
	const label = source === "cloud" ? t("diagSourceCloud") : source === "fallback" ? t("diagSourceFallback") : null;
	if (label === null) return updated ?? t("contextUnknown");
	return updated === null ? label : label + " · " + updated;
}
function refreshOf(value) {
	const raw = fieldOf$1(value, ACCOUNT_REFRESH_FIELD);
	return typeof raw === "number" && ACCOUNT_REFRESH_OPTIONS.includes(raw) ? raw : 60;
}
/** 会员专享档位（L1/L2）：只用来说明文案，不影响取值。 */
function isVipLevel(level) {
	return AUTO_MODEL_VIP_LEVELS.includes(level);
}
/** 从 STATUS / 保存回读里解析两个通道的档位；缺项或非法项各自回落到默认档。 */
function levelsFromField(value) {
	const raw = fieldOf$1(value, AUTO_MODEL_FIELD);
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return DEFAULT_AUTO_LEVELS;
	return levelsOf(raw);
}
function accountsOf(value) {
	const raw = fieldOf$1(value, ACCOUNTS_FIELD);
	if (!Array.isArray(raw)) return [];
	return raw.filter((entry) => entry !== null && typeof entry === "object" && !Array.isArray(entry) && typeof entry["id"] === "string");
}
function scheduleOf(value) {
	return fieldOf$1(value, "scheduleMode") === "auto" ? "auto" : "manual";
}
function activeIdOf(value) {
	const raw = fieldOf$1(value, ACTIVE_ACCOUNT_ID_FIELD);
	return typeof raw === "string" ? raw : "";
}
function formatTokens(value) {
	return value % 1e3 === 0 ? String(value / 1e3) + "K" : String(value);
}
function formatTime(value) {
	if (value === null || !Number.isFinite(value)) return "—";
	try {
		return new Date(value).toLocaleString();
	} catch {
		return "—";
	}
}
/** 时间戳到分钟：诊断页展示「模型来源 · 何时更新」用，与流水时间同一口径。 */
function formatTimestampMinute(value) {
	return formatMinute$1(new Date(value).toISOString());
}
function formatMinute$1(value) {
	const date = new Date(value);
	if (!Number.isFinite(date.getTime())) return value;
	const pad = (part) => String(part).padStart(2, "0");
	return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
}
function defaultDateRange() {
	const pad = (part) => String(part).padStart(2, "0");
	const label = (date) => date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
	const to = /* @__PURE__ */ new Date();
	return {
		from: label(new Date(to.getFullYear(), to.getMonth(), to.getDate() - 29)),
		to: label(to)
	};
}
const PANELS = [
	"accounts",
	"models",
	"capabilities",
	"diagnostics"
];
const PANEL_KEY = {
	accounts: "tabAccounts",
	models: "tabModels",
	capabilities: "tabCapabilities",
	diagnostics: "tabDiagnostics"
};
function DumateModelCard(props) {
	const { t } = props;
	const [panel, setPanel] = react.default.useState("accounts");
	const [modelFilter, setModelFilter] = react.default.useState("");
	const [state, setState] = react.default.useState(() => initialCardState([]));
	const [catalog, setCatalog] = react.default.useState(null);
	const [error, setError] = react.default.useState(null);
	const [retrying, setRetrying] = react.default.useState(false);
	const [busy, setBusy] = react.default.useState(false);
	const [detecting, setDetecting] = react.default.useState(false);
	const [configured, setConfigured] = react.default.useState(false);
	const [accounts, setAccounts] = react.default.useState([]);
	const [connection, setConnection] = react.default.useState(null);
	const [login, setLogin] = react.default.useState(null);
	const [loginBusy, setLoginBusy] = react.default.useState(false);
	const [accountRefresh, setAccountRefresh] = react.default.useState(60);
	const [savedRefresh, setSavedRefresh] = react.default.useState(60);
	const [scheduleMode, setScheduleMode] = react.default.useState("manual");
	const [savedSchedule, setSavedSchedule] = react.default.useState("manual");
	const [activeAccountId, setActiveAccountId] = react.default.useState("");
	const [connectNotice, setConnectNotice] = react.default.useState(null);
	const [points, setPoints] = react.default.useState(null);
	const [queryAccount, setQueryAccount] = react.default.useState("");
	const [queryFrom, setQueryFrom] = react.default.useState(() => defaultDateRange().from);
	const [queryTo, setQueryTo] = react.default.useState(() => defaultDateRange().to);
	const [queryPage, setQueryPage] = react.default.useState(1);
	const pointsRequest = react.default.useRef(0);
	/** 设置类字段的写入序号：只有最后发出的那一轮整 STATUS 可以回写设置，旧轮次晚到也不许覆盖。 */
	const settingsRequest = react.default.useRef(0);
	/** 账号投影的写入序号：重查回执与 STATUS 都改账号，同样只让最新一次落地。 */
	const accountsRequest = react.default.useRef(0);
	const [checkIns, setCheckIns] = react.default.useState({});
	const [draws, setDraws] = react.default.useState({});
	const [autoSaving, setAutoSaving] = react.default.useState(null);
	const [autoError, setAutoError] = react.default.useState(null);
	/** 插件记录的 429 限流快照：只含模型、错误码与预计恢复时间。 */
	const [rateLimits, setRateLimits] = react.default.useState([]);
	const autoRevision = react.default.useRef(0);
	const retryDelay = react.default.useRef(STATUS_RETRY_BASE_MS);
	const retryTimer = react.default.useRef(null);
	const disposed = react.default.useRef(false);
	const loadRef = react.default.useRef(async () => {});
	const detectRef = react.default.useRef(async () => {});
	react.default.useEffect(() => () => {
		pointsRequest.current++;
		disposed.current = true;
		if (retryTimer.current !== null) clearTimeout(retryTimer.current);
	}, []);
	const scheduleRetry = react.default.useCallback(() => {
		if (disposed.current) return;
		const delay = retryDelay.current;
		retryDelay.current = nextRetryDelay(delay);
		if (retryTimer.current !== null) clearTimeout(retryTimer.current);
		retryTimer.current = setTimeout(() => {
			retryTimer.current = null;
			loadRef.current();
		}, delay);
	}, []);
	/**
	* 只有整轮 STATUS 才带设置类字段；单独的账号投影响应（CONNECT_ROUTE 的刷新回执）不含它们，
	* 拿它当 STATUS 用会把模型草稿、预算、刷新频率和调度模式一起清成默认值。
	*/
	const applySettings = react.default.useCallback((status, ids) => {
		const savedIds = enabledIdsOf(status);
		const savedBudgets = budgetsOf(status);
		const nextSchedule = scheduleOf(status);
		setScheduleMode((currentDraft) => currentDraft === savedSchedule ? nextSchedule : currentDraft);
		setSavedSchedule(nextSchedule);
		setAccountRefresh((currentDraft) => currentDraft === savedRefresh ? refreshOf(status) : currentDraft);
		setSavedRefresh(refreshOf(status));
		const savedAuto = levelsFromField(status);
		setState((previous) => refreshCard(previous.dirty ? previous : initialCardState(savedIds, savedBudgets, savedAuto), ids));
	}, [savedRefresh, savedSchedule]);
	/** 账号公开投影：任何带 accounts 的响应都能更新它，与设置草稿互不影响。 */
	const applyAccounts = react.default.useCallback((status) => {
		setConfigured(status["configured"] === true);
		setConnection(asSnapshot(status["connection"]));
		setAccounts(accountsOf(status));
		setLogin(asSnapshot(status["login"]));
		setActiveAccountId(activeIdOf(status));
		setRateLimits(Array.isArray(status["rateLimits"]) ? status["rateLimits"] : []);
	}, []);
	const load = react.default.useCallback(async () => {
		const revision = autoRevision.current;
		const settings = ++settingsRequest.current;
		const accounts = ++accountsRequest.current;
		setBusy(true);
		setError(null);
		try {
			const [catalogResponse, statusResponse] = await Promise.all([fetch(CATALOG_ROUTE, {
				method: "GET",
				headers: { accept: "application/json" },
				cache: "no-store"
			}), fetch(STATUS_ROUTE, {
				method: "GET",
				headers: { accept: "application/json" },
				cache: "no-store"
			})]);
			const readiness = classifyRouteReadiness({
				status: catalogResponse.status,
				ok: catalogResponse.ok
			}, {
				status: statusResponse.status,
				ok: statusResponse.ok
			});
			if (readiness === "unmounted") {
				setRetrying(true);
				scheduleRetry();
				return;
			}
			if (readiness === "error") throw new Error("HTTP " + catalogResponse.status + "/" + statusResponse.status);
			const snapshot = await catalogResponse.json();
			const status = await statusResponse.json();
			const ids = snapshot.models.map((model) => model.id);
			setCatalog(snapshot);
			if (revision === autoRevision.current) {
				if (accounts === accountsRequest.current) applyAccounts(status);
				if (settings === settingsRequest.current) applySettings(status, ids);
			}
			if (retryTimer.current !== null) {
				clearTimeout(retryTimer.current);
				retryTimer.current = null;
			}
			retryDelay.current = STATUS_RETRY_BASE_MS;
			setRetrying(false);
		} catch {
			if (retryTimer.current !== null) {
				clearTimeout(retryTimer.current);
				retryTimer.current = null;
			}
			setError(t("error"));
			setRetrying(false);
		} finally {
			setBusy(false);
		}
	}, [
		t,
		scheduleRetry,
		applyAccounts,
		applySettings
	]);
	/** 立即刷新：只重新拉取账号池/登录等公开状态，不动模型草稿。 */
	const refreshAccounts = react.default.useCallback(async () => {
		const revision = autoRevision.current;
		const settings = ++settingsRequest.current;
		const accounts = ++accountsRequest.current;
		setDetecting(true);
		try {
			const response = await fetch(STATUS_ROUTE, {
				method: "GET",
				headers: { accept: "application/json" },
				cache: "no-store"
			});
			if (!response.ok) throw new Error("HTTP " + response.status);
			const status = await response.json();
			if (revision === autoRevision.current) {
				if (accounts === accountsRequest.current) applyAccounts(status);
				if (settings === settingsRequest.current) applySettings(status, catalog?.models.map((m) => m.id) ?? state.saved);
			}
		} catch {
			setError(t("error"));
		} finally {
			setDetecting(false);
		}
	}, [
		t,
		applyAccounts,
		applySettings,
		catalog,
		state.saved
	]);
	/**
	* 打开设置页的主动刷新：让宿主按当前账号池去上游重取余额与即将过期余额，
	* 再把刷新后的公开投影合回本地，用户一进来看到的就是最新值而不是上一次的落盘快照。
	*/
	const refreshPointsNow = react.default.useCallback(async () => {
		const revision = autoRevision.current;
		const accounts = ++accountsRequest.current;
		try {
			const response = await fetch(CONNECT_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({ refreshPoints: true }),
				cache: "no-store"
			});
			if (!response.ok) throw new Error("HTTP " + response.status);
			const detail = await response.json();
			if (detail.ok !== true) throw new Error("refresh rejected");
			if (revision === autoRevision.current && accounts === accountsRequest.current) applyAccounts(detail);
		} catch {}
	}, [applyAccounts]);
	/** 「从 DuMate 刷新」：POST CATALOG_ROUTE 让宿主重取云端实时目录，成功后整轮刷新目录与设置。 */
	const refreshCatalog = react.default.useCallback(async () => {
		setBusy(true);
		setError(null);
		try {
			const response = await fetch(CATALOG_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({ refreshCatalog: true }),
				cache: "no-store"
			});
			if (!response.ok) throw new Error("HTTP " + response.status);
			const detail = await response.json();
			if (detail.refreshed !== true) {
				const reason = detail.refreshFailure;
				setError(reason === "no-account" ? t("refreshCatalogNoAccount") : reason === "session-expired" ? t("refreshCatalogSessionExpired") : t("refreshCatalogFailed"));
				if (reason === "session-expired") await load();
				return;
			}
			await load();
		} catch {
			setError(t("refreshCatalogFailed"));
		} finally {
			setBusy(false);
		}
	}, [t, load]);
	react.default.useEffect(() => {
		loadRef.current = load;
	}, [load]);
	react.default.useEffect(() => {
		detectRef.current = refreshAccounts;
	}, [refreshAccounts]);
	react.default.useEffect(() => {
		load();
	}, []);
	react.default.useEffect(() => {
		refreshPointsNow();
	}, [props.openRevision]);
	/** 能力页频率 > 0 时按间隔刷新账号池；0（关闭）时不轮询，仍可手动刷新。 */
	react.default.useEffect(() => {
		if (accountRefresh <= 0) return;
		const handle = setInterval(() => {
			detectRef.current();
		}, accountRefresh * 1e3);
		return () => clearInterval(handle);
	}, [accountRefresh]);
	const refreshDirty = accountRefresh !== savedRefresh;
	const scheduleDirty = scheduleMode !== savedSchedule;
	const allDirty = state.dirty || refreshDirty || scheduleDirty;
	/**
	* 保存：SAVE_ROUTE 是插件自有、权威的落盘写入；响应回读的 value 是提交凭据。
	* 不调用 settingsScope.set —— 其参数形态在不同宿主版本上不一致，且 set() resolve 不等于已落盘。
	*/
	const save = react.default.useCallback(async () => {
		const next = saveCard(state);
		setBusy(true);
		setError(null);
		try {
			const response = await fetch(SAVE_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({
					[ENABLED_MODEL_IDS_FIELD]: [...next.saved],
					[CONTEXT_BUDGETS_FIELD]: { ...next.budgets },
					[ACCOUNT_REFRESH_FIELD]: accountRefresh,
					[AUTO_MODEL_FIELD]: { ...next.autoLevels }
				})
			});
			if (!response.ok) throw new Error("HTTP " + response.status);
			const detail = await response.json();
			if (detail.ok !== true) throw new Error("save rejected");
			const committed = enabledIdsOf(detail.value);
			const committedBudgets = budgetsOf(detail.value);
			const committedRefresh = refreshOf(detail.value);
			const committedAuto = levelsFromField(detail.value);
			if (committed.length !== next.saved.length || committed.some((id, i) => id !== next.saved[i]) || !sameBudgets(committedBudgets, next.budgets) || committedRefresh !== accountRefresh || committedAuto.text !== next.autoLevels.text || committedAuto.mm !== next.autoLevels.mm) throw new Error("read-back mismatch");
			setState(next);
			setSavedRefresh(committedRefresh);
		} catch {
			setError(t("error"));
		} finally {
			setBusy(false);
		}
	}, [
		state,
		accountRefresh,
		t
	]);
	/** 持久化调度模式（与账号池变更一样走 CONNECT_ROUTE 即时写入）。 */
	const setSchedule = react.default.useCallback(async (mode) => {
		setScheduleMode(mode);
		setConnectNotice(null);
		try {
			const response = await fetch(CONNECT_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({
					setSchedule: true,
					[SCHEDULE_MODE_FIELD]: mode
				})
			});
			const detail = await response.json();
			if (!response.ok || detail.ok !== true) throw new Error("schedule rejected");
			setSavedSchedule(mode);
		} catch {
			setConnectNotice(t("error"));
			await refreshAccounts();
		}
	}, [t, refreshAccounts]);
	/** 添加账号：POST LOGIN_ROUTE 启动内置浏览器登录，随后轮询登录状态。 */
	const startLogin = react.default.useCallback(async () => {
		const failureText = (code) => {
			return code && [
				"browser-launch-failed",
				"window-closed",
				"login-timeout",
				"account-save-failed",
				"no-display",
				"cookie-rejected"
			].includes(code) ? t("loginFailed") + " (" + code + ")" : t("loginFailed");
		};
		setLoginBusy(true);
		setConnectNotice(null);
		try {
			const startResponse = await fetch(LOGIN_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({ login: true }),
				cache: "no-store"
			});
			if (!startResponse.ok) {
				const detail = await startResponse.json().catch(() => null);
				if (detail?.login?.phase === "failed") setLogin(detail.login);
				setConnectNotice(failureText(detail?.login?.error));
				return;
			}
			const deadline = Date.now() + 900 * 1e3;
			let phase = "";
			let failure = "login-timeout";
			while (Date.now() < deadline) {
				await new Promise((resolve) => setTimeout(resolve, 1500));
				const pollResponse = await fetch(LOGIN_ROUTE, {
					method: "GET",
					headers: { accept: "application/json" },
					cache: "no-store"
				});
				if (!pollResponse.ok) throw new Error("status-unavailable");
				const current = (await pollResponse.json()).login;
				if (current) setLogin(current);
				if (current?.phase === "failed") failure = current.error ?? null;
				phase = current?.phase ?? "";
				if (phase === "success" || phase === "failed") break;
			}
			if (phase === "success") setConnectNotice(t("loginDone"));
			else setConnectNotice(failureText(failure));
			await load();
		} catch {
			setConnectNotice(t("error"));
		} finally {
			setLoginBusy(false);
		}
	}, [t, load]);
	const removeAccount = react.default.useCallback(async (id) => {
		setConnectNotice(null);
		try {
			const response = await fetch(CONNECT_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({
					removeAccount: true,
					id
				})
			});
			const detail = await response.json();
			if (!response.ok || detail.ok !== true) setConnectNotice(t("error"));
			else await load();
		} catch {
			setConnectNotice(t("error"));
		}
	}, [t, load]);
	const setActive = react.default.useCallback(async (id) => {
		setActiveAccountId(id);
		setConnectNotice(null);
		try {
			const response = await fetch(CONNECT_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({
					setActive: true,
					id
				})
			});
			const detail = await response.json();
			if (!response.ok || detail.ok !== true) throw new Error("setActive rejected");
		} catch {
			setConnectNotice(t("error"));
			await refreshAccounts();
		}
	}, [t, refreshAccounts]);
	const toggleEnabled = react.default.useCallback(async (id, enabled) => {
		setConnectNotice(null);
		try {
			const response = await fetch(CONNECT_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({
					enableAccount: true,
					id,
					enabled
				})
			});
			const detail = await response.json();
			if (!response.ok || detail.ok !== true) setConnectNotice(t("error"));
			else await load();
		} catch {
			setConnectNotice(t("error"));
		}
	}, [t, load]);
	async function saveAutoCheckIn(id, enabled) {
		setAutoSaving(id);
		setAutoError(null);
		try {
			const response = await fetch(CONNECT_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({
					setAutoCheckIn: true,
					id,
					enabled
				})
			});
			if (!response.ok || (await response.json()).ok !== true) throw new Error("setAutoCheckIn rejected");
			autoRevision.current++;
			setAccounts((previous) => previous.map((account) => account.id === id ? {
				...account,
				autoCheckIn: enabled
			} : account));
		} catch {
			setAutoError(id);
		} finally {
			setAutoSaving(null);
		}
	}
	async function saveAutoDraw(id, enabled) {
		setAutoSaving(id);
		setAutoError(null);
		try {
			const response = await fetch(CONNECT_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({
					setAutoDraw: true,
					id,
					enabled
				})
			});
			if (!response.ok || (await response.json()).ok !== true) throw new Error("setAutoDraw rejected");
			autoRevision.current++;
			setAccounts((previous) => previous.map((account) => account.id === id ? {
				...account,
				autoDraw: enabled
			} : account));
		} catch {
			setAutoError(id);
		} finally {
			setAutoSaving(null);
		}
	}
	async function checkInNow(id) {
		setCheckIns((prev) => ({
			...prev,
			[id]: "checkingIn"
		}));
		try {
			const response = await fetch(CONNECT_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({
					checkInNow: true,
					id
				})
			});
			const result = await response.json();
			if (!response.ok || result.ok !== true) throw new Error("check-in failed");
			const state = result.checkIn === "already" ? "alreadyCheckedIn" : result.checkIn === "pending" ? "checkInPending" : "checkedIn";
			setCheckIns((prev) => ({
				...prev,
				[id]: state
			}));
		} catch {
			setCheckIns((prev) => ({
				...prev,
				[id]: "checkInFailed"
			}));
		}
	}
	async function drawNow(id) {
		setDraws((prev) => ({
			...prev,
			[id]: "drawing"
		}));
		try {
			const response = await fetch(DRAW_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({ id })
			});
			const result = await response.json();
			if (!response.ok || result.ok !== true) throw new Error("draw failed");
			setAccounts((previous) => previous.map((account) => account.id === id ? {
				...account,
				lastDraw: result.draw ?? { kind: "unconfirmed" }
			} : account));
			setDraws((prev) => {
				const next = { ...prev };
				delete next[id];
				return next;
			});
		} catch {
			setDraws((prev) => ({
				...prev,
				[id]: "drawFailed"
			}));
		}
	}
	async function readPoints(id, options) {
		const request = ++pointsRequest.current;
		const from = options?.from ?? queryFrom;
		const to = options?.to ?? queryTo;
		const page = options?.page ?? queryPage;
		const tab = options?.tab ?? points?.tab ?? "charge";
		setQueryAccount(id);
		setQueryFrom(from);
		setQueryTo(to);
		setQueryPage(page);
		setPoints({
			id,
			from,
			to,
			page,
			limit: 20,
			tab,
			total: null,
			phase: "loading"
		});
		const params = new URLSearchParams({
			accountId: id,
			from,
			to,
			page: String(page),
			limit: String(20)
		});
		try {
			const response = await fetch("/api/dsh-connect-dumate-pro/points?" + params, {
				method: "GET",
				cache: "no-store"
			});
			if (!response.ok) throw new Error("points request failed");
			const detail = await response.json();
			if (detail.ok !== true) throw new Error("points rejected");
			const balance = typeof detail.balance === "number" ? detail.balance : null;
			const expiring = detail.expiring !== null && typeof detail.expiring === "object" ? detail.expiring : null;
			if (request === pointsRequest.current) {
				setPoints({
					id,
					from,
					to,
					page,
					limit: 20,
					tab,
					balance,
					expiring,
					records: detail.records ?? null,
					total: typeof detail.total === "number" ? detail.total : null,
					phase: "ready"
				});
				if (balance !== null) setAccounts((previous) => previous.map((account) => account.id === id ? {
					...account,
					points: {
						balance,
						expiring,
						updatedAt: Date.now()
					}
				} : account));
			}
		} catch {
			if (request === pointsRequest.current) setPoints({
				id,
				from,
				to,
				page,
				limit: 20,
				tab,
				total: null,
				phase: "error"
			});
		}
	}
	const selectedAccountId = queryAccount || points?.id || accounts.find((account) => account.active)?.id || accounts[0]?.id || "";
	const selectedAccount = accounts.find((account) => account.id === selectedAccountId);
	const selectedDisplay = selectedAccount ? displayPoints(selectedAccount, points) : null;
	const selectedExpiry = selectedDisplay === null ? null : expiringLabel(selectedDisplay.expiring, t);
	const statusLabel = error ?? (retrying ? t("retrying") : allDirty ? t("dirty") : t("clean"));
	const models = catalog?.models ?? [];
	const autoTracks = AUTO_MODEL_TRACKS.filter((track) => models.some((model) => model.id === autoGroupIdOf(track)));
	const modeLabel = connection?.mode === "cloud" ? "cloud" : t("unconfigured");
	const filteredModels = models.filter((m) => !modelFilter.trim() || m.id.toLowerCase().includes(modelFilter.trim().toLowerCase()) || (m.name && m.name.toLowerCase().includes(modelFilter.trim().toLowerCase())));
	/** 当前界面语言的粗略判断，仅用于时长单位（秒/分钟）与中英文案。 */
	const uiLang = (typeof navigator !== "undefined" && (navigator.language || "").toLowerCase().startsWith("zh")) ? "zh" : "en";
	/** 模型行限流提示：取该模型仍未到期的限流记录（错误码 + 预计恢复时间）。 */
	const rateLimitOfModel = (id) => {
		const list = rateLimits.filter((r) => r.model === id || (id.startsWith("dm-auto-model/") && r.model.startsWith(id)));
		if (list.length === 0) return null;
		const longest = list.reduce((a, b) => ((b.retryAfterMs || 0) > (a.retryAfterMs || 0) ? b : a));
		return longest;
	};
	const panels = {
		accounts: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			role: "tabpanel",
			id: "dumate-panel-accounts",
			"aria-labelledby": "dumate-tab-accounts",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					"aria-label": t("accountPoolTitle"),
					className: "dm-block",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("accountPoolTitle") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dm-hint",
							children: t("accountPoolHint")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dm-row",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								className: "dm-primary",
								type: "button",
								onClick: () => startLogin(),
								disabled: busy || loginBusy,
								children: loginBusy ? t("loginBusy") : "+ " + t("addAccount")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
								href: "https://login.bce.baidu.com/?redirect=https%3A%2F%2Fconsole.bce.baidu.com%2F",
								target: "_blank",
								rel: "noopener noreferrer",
								children: t("officialLogin") + " ↗"
							})]
						}),
						connectNotice !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							role: "status",
							className: "dm-notice",
							children: connectNotice
						}),
						!accounts.length ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "dm-hint",
							children: t("noAccounts")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dm-account-list",
							children: accounts.map((account) => {
								const shown = displayPoints(account, points);
								const expiry = shown === null ? null : expiringLabel(shown.expiring, t);
								const avatarChar = (account.nickname || account.uid || account.id || "D").slice(0, 1);
								const hasAlert = checkIns[account.id] || draws[account.id] || account.lastDraw;
								return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dm-account",
									role: "group",
									"aria-label": account.nickname,
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dm-account-top",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dm-account-identity",
													children: [
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
															className: "dm-avatar",
															"aria-hidden": "true",
															children: avatarChar
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
															children: [
																/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
																	className: "dm-account-name-row",
																	children: [
																		/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: account.nickname }),
																		account.lastError === "session-expired" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
																			role: "alert",
																			className: "dm-session-expired",
																			children: [" · ", t("sessionExpired")]
																		}) : account.lastError && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
																			className: "dm-session-expired",
																			children: [" · ", t("accountStatusError")]
																		})
																	]
																}),
																/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("small", {
																	className: "dm-subtle",
																	children: [
																		t("lastUsed"),
																		": ",
																		formatTime(account.lastUsedAt)
																	]
																})
															]
														})
													]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dm-points-group",
													children: [
														/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
															className: "dm-account-balance",
															children: [
																t("pointsBalance"),
																": ",
																shown !== null ? shown.balance ?? t("pointsUnknown") : points?.id === account.id && points.phase === "loading" ? t("pointsLoading") : "—"
															]
														}),
														expiry !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
															className: "dm-account-expiring",
															children: expiry
														})
													]
												})
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dm-account-controls",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													type: "checkbox",
													checked: account.enabled,
													onChange: (e) => void toggleEnabled(account.id, e.target.checked)
												}), t("columnEnable")] }),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													type: "checkbox",
													checked: account.autoCheckIn === true,
													disabled: autoSaving !== null,
													"aria-label": t("autoCheckIn") + ": " + account.nickname,
													onChange: (e) => saveAutoCheckIn(account.id, e.target.checked)
												}), t("autoCheckIn")] }),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													type: "checkbox",
													checked: account.autoDraw === true,
													disabled: autoSaving !== null,
													"aria-label": t("autoDraw") + ": " + account.nickname,
													onChange: (e) => saveAutoDraw(account.id, e.target.checked)
												}), t("autoDraw")] }),
												autoError === account.id && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													role: "alert",
													className: "dm-session-expired",
													children: t("autoSaveFailed")
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
													type: "radio",
													name: "dumate-active-account",
													checked: account.active,
													disabled: !account.enabled,
													onChange: () => void setActive(account.id)
												}), t("activeAccountLabel")] })
											]
										}),
										hasAlert && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dm-account-alerts",
											children: [
												checkIns[account.id] === "checkingIn" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													role: "status",
													children: t("checkingIn")
												}),
												checkIns[account.id] === "checkedIn" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													role: "status",
													children: t("checkInDone")
												}),
												checkIns[account.id] === "alreadyCheckedIn" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													role: "status",
													children: t("checkedIn")
												}),
												checkIns[account.id] === "checkInPending" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													role: "status",
													children: t("checkInPending")
												}),
												checkIns[account.id] === "checkInFailed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													role: "alert",
													children: t("checkInFailed")
												}),
												draws[account.id] === "drawing" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													role: "status",
													children: t("drawing")
												}),
												draws[account.id] === "drawFailed" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													role: "alert",
													children: t("drawFailed")
												}),
												account.lastDraw && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													role: "status",
													children: "⚠ " + drawLabel(account.lastDraw, t)
												})
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dm-account-actions",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
													className: "dm-btn-group",
													children: [
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
															className: "dm-action",
															type: "button",
															disabled: checkIns[account.id] === "checkingIn",
															onClick: () => checkInNow(account.id),
															children: t(checkIns[account.id] === "checkingIn" ? "checkingIn" : "checkInNow")
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
															className: "dm-action",
															type: "button",
															disabled: draws[account.id] === "drawing",
															onClick: () => drawNow(account.id),
															children: t(draws[account.id] === "drawing" ? "drawing" : "drawNow")
														}),
														/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
															className: "dm-action",
															type: "button",
															onClick: () => readPoints(account.id),
															children: points?.id === account.id ? t("refreshPoints") : t("viewPoints")
														}),
														account.lastError === "session-expired" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
															className: "dm-action dm-primary",
															type: "button",
															disabled: loginBusy,
															onClick: () => startLogin(),
															children: loginBusy ? t("reloginRunning") : t("relogin")
														})
													]
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
													className: "dm-action dm-danger",
													type: "button",
													onClick: () => void removeAccount(account.id),
													children: t("removeAccount")
												})
											]
										})
									]
								}, account.id);
							})
						})
					]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					"aria-label": t("pointsRecords"),
					className: "dm-block dm-points",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("pointsRecords") }), selectedAccount ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dm-points-balance",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: selectedDisplay !== null ? selectedDisplay.balance ?? t("pointsUnknown") : "—" }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
									selectedAccount.nickname,
									" · ",
									t("pointsBalance")
								] }),
								selectedExpiry !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: "dm-points-expiring",
									children: selectedExpiry
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dm-points-controls",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("pointsSelectAccount") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
									"aria-label": t("pointsSelectAccount"),
									value: selectedAccountId,
									onChange: (e) => {
										const id = e.target.value;
										setQueryAccount(id);
										readPoints(id, {
											page: 1,
											tab: points?.tab ?? "charge"
										});
									},
									children: accounts.map((account) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
										value: account.id,
										children: account.nickname
									}, account.id))
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("pointsFrom") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "date",
									"aria-label": t("pointsFrom"),
									value: queryFrom,
									onChange: (e) => setQueryFrom(e.target.value)
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("pointsTo") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "date",
									"aria-label": t("pointsTo"),
									value: queryTo,
									onChange: (e) => setQueryTo(e.target.value)
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									className: "dm-primary",
									type: "button",
									"aria-label": t("pointsSearch"),
									onClick: () => void readPoints(selectedAccountId, {
										from: queryFrom,
										to: queryTo,
										page: 1,
										tab: points?.tab ?? "charge"
									}),
									children: t("pointsSearch")
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dm-hint",
							children: t("pointsScope")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							role: "tablist",
							"aria-label": t("pointsRecords"),
							className: "dm-points-tabs",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								role: "tab",
								"aria-selected": points?.tab !== "usage",
								className: points?.tab !== "usage" ? "dm-active" : "",
								onClick: () => points && points.id === selectedAccountId ? setPoints({
									...points,
									tab: "charge"
								}) : void readPoints(selectedAccountId, {
									page: queryPage,
									tab: "charge"
								}),
								children: t("pointsRecordCharge")
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								role: "tab",
								"aria-selected": points?.tab === "usage",
								className: points?.tab === "usage" ? "dm-active" : "",
								onClick: () => points && points.id === selectedAccountId ? setPoints({
									...points,
									tab: "usage"
								}) : void readPoints(selectedAccountId, {
									page: queryPage,
									tab: "usage"
								}),
								children: t("pointsRecordUsage")
							})]
						}),
						points && points.id === selectedAccountId && points.phase !== "ready" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							role: "status",
							children: t(points.phase === "loading" ? "pointsLoading" : "pointsFailed")
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dm-points-scroll",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: points && points.id === selectedAccountId && points.phase === "ready" && points.records && points.records.length ? points.records.filter((record) => record.kind === (points.tab === "usage" ? "usage" : "charge")).map((record, i) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", { children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: formatMinute$1(record.time) }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [pointsDescription(record, t), record.expiresAt && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
									className: "dm-points-expiry",
									children: t("pointsExpires").replace("{time}", formatMinute$1(record.expiresAt))
								})] }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("strong", {
									className: record.amount >= 0 ? "dm-points-plus" : "dm-points-minus",
									children: [record.amount >= 0 ? "+" : "", record.amount]
								})
							] }, i)) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", {
								className: "dm-points-empty",
								children: t("pointsEmpty")
							}) })
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dm-points-pager",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									className: "dm-action",
									type: "button",
									disabled: queryPage <= 1,
									"aria-label": t("pointsPrev"),
									onClick: () => void readPoints(selectedAccountId, {
										page: Math.max(1, queryPage - 1),
										tab: points?.tab ?? "charge"
									}),
									children: t("pointsPrev")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("pointsPage").replace("{page}", String(queryPage)) }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									className: "dm-action",
									type: "button",
									"aria-label": t("pointsNext"),
									onClick: () => void readPoints(selectedAccountId, {
										page: queryPage + 1,
										tab: points?.tab ?? "charge"
									}),
									children: t("pointsNext")
								})
							]
						})
					] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dm-hint",
						children: t("noAccounts")
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					"aria-label": t("scheduleLabel"),
					className: "dm-block",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("scheduleLabel") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "dm-hint",
							children: t("scheduleHint")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dm-mode-grid",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								className: "dm-mode-option" + (scheduleMode === "manual" ? " dm-active" : ""),
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "radio",
									name: "dumate-schedule-mode",
									checked: scheduleMode === "manual",
									onChange: () => void setSchedule("manual"),
									"aria-label": t("scheduleManual")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("scheduleManual") })]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								className: "dm-mode-option" + (scheduleMode === "auto" ? " dm-active" : ""),
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									type: "radio",
									name: "dumate-schedule-mode",
									checked: scheduleMode === "auto",
									onChange: () => void setSchedule("auto"),
									"aria-label": t("scheduleAuto")
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("scheduleAuto") })]
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: "dm-field-inline",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("activeAccountLabel") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
								disabled: !accounts.length,
								value: activeAccountId,
								onChange: (e) => void setActive(e.target.value),
								"aria-label": t("activeAccountLabel"),
								children: accounts.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: "",
									children: "—"
								}) : accounts.map((account) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
									value: account.id,
									children: account.nickname
								}, account.id))
							})]
						})
					]
				})
			]
		}),
		models: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			role: "tabpanel",
			id: "dumate-panel-models",
			"aria-labelledby": "dumate-tab-models",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dm-row dm-model-actions",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => void refreshCatalog(),
							disabled: busy,
							children: t("refresh")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dm-primary",
							onClick: save,
							disabled: !allDirty || busy,
							children: t("save")
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							onClick: () => {
								setState((p) => discardCard(p));
								setAccountRefresh(savedRefresh);
								setScheduleMode(savedSchedule);
							},
							disabled: !allDirty || busy,
							children: t("discard")
						})
					]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					"aria-label": t("accountPoolTitle"),
					className: "dm-block dm-model-accounts",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("accountPoolTitle") }), accounts.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dm-hint",
						children: t("noAccounts")
					}) : accounts.map((account) => {
						const shown = displayPoints(account, points);
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
							type: "button",
							className: "dm-model-account" + (account.active ? " dm-active" : ""),
							onClick: () => {
								setQueryAccount(account.id);
								readPoints(account.id, {
									page: 1,
									tab: "charge"
								});
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: account.nickname }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
								t("pointsBalance"),
								": ",
								shown !== null ? shown.balance ?? t("pointsUnknown") : "—"
							] })]
						}, account.id);
					})]
				}),
				catalog !== null && autoTracks.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					"aria-label": autoGroupIdOf("text"),
					className: "dm-block dm-auto-model",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("autoModelTitle") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: "dm-hint",
							children: t("autoHint")
						}),
						autoTracks.map((track) => {
							const levels = autoLevelsOf(track);
							const current = state.autoLevels[track];
							return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dm-auto-track",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dm-auto-track-head",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: autoGroupIdOf(track) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: track === "text" ? t("autoTrackText") : t("autoTrackMm") })]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: "dm-row",
									children: levels.map((level) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "dm-auto-option" + (current === level ? " dm-active" : ""),
										onClick: () => setState((p) => setAutoLevel(p, track, level)),
										children: [AUTO_MODEL_LEVEL_LABELS[level], isVipLevel(level) ? " · " + t("autoVip") : ""]
									}, level))
								})]
							}, track);
						})
					]
				}),
				catalog !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dm-model-filter",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						type: "search",
						value: modelFilter,
						onChange: (e) => setModelFilter(e.target.value),
						placeholder: "筛选模型名称…",
						"aria-label": t("columnModel")
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "dm-hint",
						children: [state.draft.length, " / ", models.length]
					})]
				}),
				catalog === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: retrying ? t("retrying") : t("empty") }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: "dm-table-wrap",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: t("columnEnable") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: t("columnModel") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: t("columnVision") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: t("columnMaxContext") }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", { children: t("columnContextBudget") })
					] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: filteredModels.map((model) => {
						const nativeWindow = model.contextWindow;
						const options = budgetOptions(nativeWindow);
						const active = selectedBudget(nativeWindow, state.budgets[model.id]);
						const checked = state.draft.includes(model.id);
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", {
							className: checked ? "dm-row-checked" : void 0,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
									"data-label": t("columnEnable"),
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked,
										onChange: () => setState((p) => toggleCard(p, model.id)),
										"aria-label": model.id
									})
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
									"data-label": t("columnModel"),
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: model.id }),
										model.name && model.name !== model.id ? " · " + model.name : "",
										model.creditMultiplier !== null ? " · x" + model.creditMultiplier : "",
										model.cli ? " · " + t("cli") : "",
										(() => {
											const rl = rateLimitOfModel(model.id);
											if (rl === null) return null;
											return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
												className: "dm-rate-limit",
												title: rl.code || "HTTP_429",
												children: [
													" " + t("rateLimited").replace("{time}", formatRateWait(rl.retryAfterMs, uiLang)),
													rl.code ? " · " + rl.code : ""
												]
											});
										})()
									] })
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
									"data-label": t("columnVision"),
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dm-vision-pill" + (model.multimodalFlag === true ? " dm-vision-yes" : model.multimodalFlag === false ? " dm-vision-no" : " dm-vision-unknown"),
										title: model.multimodalFlag === true ? t("visionSupportedTitle") : model.multimodalFlag === false ? t("visionUnsupportedTitle") : t("visionUnknownTitle"),
										children: model.multimodalFlag === true ? t("visionSupported") : model.multimodalFlag === false ? t("visionUnsupported") : t("visionUnknown")
									})
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
									"data-label": t("columnMaxContext"),
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: "dm-ctx-pill",
										children: nativeWindow === null ? t("contextUnknown") : formatTokens(nativeWindow)
									})
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", {
									"data-label": t("columnContextBudget"),
									children: options.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
										value: String(active ?? 2e5),
										onChange: (e) => setState((p) => setBudget(p, model.id, Number(e.target.value))),
										"aria-label": t("columnContextBudget"),
										children: options.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("option", {
											value: String(option),
											children: [formatTokens(option), option === 2e5 ? "" : " · " + t("columnMaxContext")]
										}, String(option)))
									}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
										className: "dm-fixed-pill",
										children: [t("fixed"), nativeWindow === null ? "" : " · " + formatTokens(nativeWindow)]
									})
								})
							]
						}, "dumate/" + model.id);
					}) })] })
				}),
				catalog === null ? null : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
					className: "dm-hint",
					children: [
						catalog.totalModels,
						" · ",
						catalog.cliModels,
						" ",
						t("cli")
					]
				})
			]
		}),
		capabilities: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			role: "tabpanel",
			id: "dumate-panel-capabilities",
			"aria-labelledby": "dumate-tab-capabilities",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				"aria-label": t("capabilityTitle"),
				className: "dm-block",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("capabilityTitle") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dm-hint",
						children: t("capabilityHint")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: "dm-field-inline",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("refreshRateLabel") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
							value: String(accountRefresh),
							onChange: (e) => setAccountRefresh(Number(e.target.value)),
							"aria-label": t("refreshRateLabel"),
							children: ACCOUNT_REFRESH_OPTIONS.map((option) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: String(option),
								children: option === 0 ? t("refreshRateOff") : String(option) + "s"
							}, String(option)))
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dm-hint",
						children: t("refreshRateHint")
					})
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dm-row",
				style: { marginTop: "14px" },
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dm-primary",
					onClick: save,
					disabled: !allDirty || busy,
					children: t("save")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					onClick: () => {
						setState((p) => discardCard(p));
						setAccountRefresh(savedRefresh);
						setScheduleMode(savedSchedule);
					},
					disabled: !allDirty || busy,
					children: t("discard")
				})]
			})]
		}),
		diagnostics: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
			role: "tabpanel",
			id: "dumate-panel-diagnostics",
			"aria-labelledby": "dumate-tab-diagnostics",
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				"aria-label": t("diagnosticTitle"),
				className: "dm-block",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h3", { children: t("diagnosticTitle") }),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dm-hint",
						children: t("diagnosticHint")
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dm-diag-grid",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								"aria-label": t("diagConnection"),
								children: [
									t("diagConnection"),
									": ",
									modeLabel
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								"aria-label": t("diagSource"),
								children: [
									t("diagSource"),
									": ",
									catalogSourceLabel(catalog?.source, catalog?.discoveredAt, t)
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								"aria-label": t("diagModels"),
								children: [
									t("diagModels"),
									": ",
									catalog?.totalModels ?? 0
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								"aria-label": t("diagEnabled"),
								children: [
									t("diagEnabled"),
									": ",
									state.saved.length
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								"aria-label": t("diagStatus"),
								children: [
									t("diagStatus"),
									": ",
									statusLabel
								]
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: connection?.baseUrl ?? t("contextUnknown") })
						]
					})
				]
			})
		})
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: "dm-settings",
		"aria-label": t("title"),
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: modelStyle }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", { children: t("title") }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			role: "status",
			className: "dm-subtle",
			children: [
				t(configured ? "configured" : "unconfigured"),
				" · ",
				statusLabel
			]
		})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "dm-layout",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				role: "tablist",
				"aria-label": t("panelAria"),
				className: "dm-nav",
				children: PANELS.map((id, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react.default.Fragment, { children: [index === 1 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
					"aria-hidden": "true",
					children: t("moreSettings")
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					role: "tab",
					id: "dumate-tab-" + id,
					"aria-selected": panel === id,
					"aria-controls": "dumate-panel-" + id,
					className: id === "accounts" ? "dm-main-tab" : void 0,
					tabIndex: panel === id ? 0 : -1,
					onKeyDown: (event) => {
						const next = event.key === "Home" ? 0 : event.key === "End" ? PANELS.length - 1 : event.key === "ArrowRight" || event.key === "ArrowDown" ? (index + 1) % PANELS.length : event.key === "ArrowLeft" || event.key === "ArrowUp" ? (index + PANELS.length - 1) % PANELS.length : -1;
						if (next < 0) return;
						event.preventDefault();
						setPanel(PANELS[next]);
						event.currentTarget.closest("[role=\"tablist\"]")?.querySelectorAll("[role=\"tab\"]")[next]?.focus();
					},
					onClick: () => setPanel(id),
					children: t(PANEL_KEY[id])
				})] }, id))
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dm-content",
				children: PANELS.map((id) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					hidden: panel !== id,
					children: panels[id]
				}, id))
			})]
		})]
	});
}
//#endregion
//#region src/model-style.ts
/**
* 参考了谁：无第三方参考实现
* 参考了什么：无（CSS 变量沿用 DSH 设计系统 dsw-alias-*）
* 改动了什么：把 src/model-entry.tsx 内联的设置弹窗样式抽为独立 modelStyle 字符串常量，并补齐 tab 分区、账号表格、窄屏容器查询与响应式布局；
*             追加输入框积分徽标的 .dm-chip-* 样式（胶囊按钮、贴徽标上方的 popover 账号池小窗、活跃/停用/异常标记）。
*/
const modelStyle = `
/* ===== 毛玻璃主题（1:1 对齐设计稿） ===== */
.dm-settings,.dm-entry,.dm-chip{
  --line:var(--dsw-alias-border-l1,rgba(148,163,184,.28));
  --accent:#6366f1;
  --dm-brand:#6366f1;
  --dm-brand-hover:#4f46e5;
  --dm-brand-soft:rgba(99,102,241,.12);
  --dm-glass:var(--dsw-alias-bg-surface,rgba(255,255,255,.72));
  --dm-glass-soft:rgba(255,255,255,.55);
  --dm-glass-hover:rgba(255,255,255,.92);
  --dm-warn-bg:rgba(254,243,199,.82);
  --dm-warn-border:rgba(245,158,11,.36);
  --dm-warn-text:#b45309;
  --dm-danger:#dc2626;
  --dm-danger-border:rgba(220,38,38,.28);
  --dm-danger-bg:rgba(239,68,68,.08);
  --dm-radius-lg:16px;
  --dm-radius-md:12px;
  --dm-radius-sm:8px;
  --dm-shadow:0 12px 32px rgba(30,41,59,.07);
  color:var(--dsw-alias-label-primary,#0f172a);
  font:inherit;
  overflow-wrap:anywhere;
}
.dm-entry *,.dm-settings *{box-sizing:border-box}

.dm-settings{
  display:block;
  min-height:0;
  container-type:inline-size;
  background:
    radial-gradient(circle at 8% 4%,rgba(99,102,241,.11),transparent 42%),
    radial-gradient(circle at 92% 92%,rgba(14,165,233,.10),transparent 46%),
    var(--dm-glass);
  backdrop-filter:blur(16px);
  -webkit-backdrop-filter:blur(16px);
  border:1px solid rgba(255,255,255,.8);
  border-radius:var(--dm-radius-lg);
  box-shadow:var(--dm-shadow);
  padding:22px;
  font-size:13.5px;
  line-height:1.5;
}

/* 顶部标题栏：标题与状态胶囊同一行 */
.dm-settings header{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:10px 12px;
  padding-right:28px;
  padding-bottom:14px;
  margin-bottom:16px;
  border-bottom:1px solid var(--line);
}
.dm-settings h2{margin:0;font-size:19px;font-weight:700;letter-spacing:-.01em}
.dm-settings header [role=status]{
  display:inline-flex;
  align-items:center;
  gap:6px;
  border:1px solid var(--line);
  border-radius:999px;
  padding:3px 10px;
  font-size:12px;
  font-weight:500;
  background:var(--dm-glass-soft);
  color:var(--dsw-alias-label-secondary,#475569);
}
.dm-settings header [role=status]::before{
  content:"";
  width:7px;
  height:7px;
  border-radius:50%;
  background:#10b981;
  flex-shrink:0;
}

/* 横向药丸导航 */
.dm-layout{display:block;min-height:0;margin-top:0}
.dm-nav{
  display:flex;
  flex-direction:row;
  flex-wrap:wrap;
  align-items:center;
  gap:4px;
  width:fit-content;
  max-width:100%;
  background:var(--dm-glass-soft);
  border:1px solid var(--line);
  border-radius:var(--dm-radius-md);
  padding:4px;
  margin-bottom:18px;
}
.dm-nav button{
  appearance:none;
  border:0;
  background:transparent;
  border-radius:var(--dm-radius-sm);
  padding:6px 14px;
  font-size:13px;
  font-weight:500;
  color:var(--dsw-alias-label-secondary,#475569);
  cursor:pointer;
  transition:all .15s ease;
}
.dm-nav .dm-main-tab{flex-basis:auto;margin:0;border:0;font-weight:500}
.dm-nav small{padding:0 6px;font-size:11.5px;color:var(--dsw-alias-label-caption,#64748b);user-select:none}
.dm-nav button:hover{color:var(--dsw-alias-label-primary,#0f172a);background:rgba(255,255,255,.45)}
.dm-nav [aria-selected=true]{
  background:rgba(255,255,255,.94);
  color:var(--dsw-alias-label-primary,#0f172a);
  font-weight:600;
  box-shadow:0 2px 6px rgba(15,23,42,.08);
}

.dm-content{min-height:0;padding:2px}
.dm-settings h3,.dm-settings h4{margin:0;font-size:15.5px;font-weight:600}
.dm-subtle,.dm-hint{font-size:12.5px;color:var(--dsw-alias-label-secondary,#64748b)}

/* 区块容器 */
.dm-block{
  display:grid;
  grid-template-columns:minmax(0,1fr);
  gap:10px;
  background:var(--dm-glass-soft);
  border:1px solid rgba(255,255,255,.82);
  border-radius:var(--dm-radius-md);
  padding:16px;
  box-shadow:0 4px 16px rgba(15,23,42,.04);
}
.dm-block+.dm-block{margin-top:16px}
.dm-account-list{display:grid;gap:12px}

/* 账号卡片（1:1 复刻设计稿） */
.dm-account{
  display:grid;
  gap:12px;
  padding:16px;
  border:1px solid var(--line);
  border-radius:var(--dm-radius-md);
  background:rgba(255,255,255,.68);
}
.dm-account-top{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:space-between;
  gap:10px;
}
.dm-account-identity{
  display:flex;
  align-items:center;
  gap:10px;
}
.dm-avatar{
  width:34px;
  height:34px;
  border-radius:50%;
  background:linear-gradient(135deg,#8b5cf6,#3b82f6);
  color:#fff;
  font-size:14px;
  font-weight:600;
  display:flex;
  align-items:center;
  justify-content:center;
  flex-shrink:0;
}
.dm-account-name-row{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.dm-account-name-row strong{font-size:15px;font-weight:600}
.dm-points-group{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.dm-account-balance{
  display:inline-flex;
  align-items:center;
  padding:4px 11px;
  border-radius:999px;
  font-size:12px;
  font-weight:600;
  background:var(--dm-brand-soft);
  border:1px solid rgba(99,102,241,.22);
  color:var(--dm-brand);
  font-variant-numeric:tabular-nums;
}
.dm-account-expiring{
  display:inline-flex;
  align-items:center;
  padding:4px 11px;
  border-radius:999px;
  font-size:12px;
  background:var(--dm-warn-bg);
  border:1px solid var(--dm-warn-border);
  color:var(--dm-warn-text);
  font-variant-numeric:tabular-nums;
}
.dm-session-expired{color:#dc2626;font-size:12.5px;font-weight:600}

.dm-account-controls,.dm-options{
  display:flex;
  align-items:center;
  flex-wrap:wrap;
  gap:10px 16px;
  padding:10px 12px;
  background:rgba(255,255,255,.76);
  border:1px solid var(--line);
  border-radius:var(--dm-radius-sm);
  font-size:13px;
}
.dm-account-alerts{display:grid;gap:6px}
.dm-account-alerts [role=status],
.dm-account-alerts [role=alert]{
  display:block;
  padding:9px 12px;
  border-radius:var(--dm-radius-sm);
  font-size:12.5px;
  line-height:1.45;
  background:var(--dm-warn-bg);
  border:1px solid var(--dm-warn-border);
  color:var(--dm-warn-text);
}
.dm-notice{
  display:block;
  padding:8px 12px;
  border-radius:var(--dm-radius-sm);
  font-size:12.5px;
  background:var(--dm-brand-soft);
  border:1px solid rgba(99,102,241,.22);
  color:var(--dm-brand);
}
.dm-account-actions{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:space-between;
  gap:8px;
}
.dm-btn-group{display:flex;flex-wrap:wrap;align-items:center;gap:8px}

/* 行 & 链接 */
.dm-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px}
.dm-row a{color:var(--dm-brand);font-size:13px;text-decoration:none}
.dm-row a:hover{text-decoration:underline}

/* 统一按钮 */
.dm-settings button,.dm-entry button{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:5px;
  height:33px;
  padding:0 13px;
  font-size:13px;
  font-weight:500;
  border-radius:var(--dm-radius-sm);
  border:1px solid var(--line);
  background:rgba(255,255,255,.84);
  color:inherit;
  cursor:pointer;
  text-decoration:none;
  transition:all .15s ease;
}
.dm-settings .dm-action{height:32px;padding:0 12px;font-size:12.5px}
.dm-settings button:hover:not(:disabled),.dm-entry button:hover:not(:disabled){
  background:var(--dm-glass-hover);
  border-color:rgba(99,102,241,.45);
}
.dm-settings .dm-primary,.dm-settings .dm-primary:hover:not(:disabled){
  background:var(--dm-brand);
  color:#fff;
  border-color:transparent;
  font-weight:600;
  box-shadow:0 4px 12px rgba(99,102,241,.26);
}
.dm-settings button.dm-danger{
  color:var(--dm-danger);
  border-color:var(--dm-danger-border);
  background:rgba(255,255,255,.65);
}
.dm-settings button.dm-danger:hover:not(:disabled){background:var(--dm-danger-bg)}
.dm-settings button:disabled{opacity:.42;cursor:not-allowed}

/* 表单控件 */
.dm-settings label{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;max-width:100%;cursor:pointer}
.dm-settings input[type="checkbox"],.dm-settings input[type="radio"]{
  accent-color:var(--dm-brand);
  width:15px;
  height:15px;
  margin:0;
  cursor:pointer;
}
.dm-settings select,.dm-settings input[type="date"],.dm-settings input[type="search"]{
  height:33px;
  padding:0 10px;
  font-size:13px;
  color:inherit;
  background:rgba(255,255,255,.88);
  border:1px solid var(--line);
  border-radius:var(--dm-radius-sm);
  outline:none;
  min-width:0;
  max-width:100%;
  transition:border-color .15s ease,box-shadow .15s ease;
}
.dm-settings select:focus,.dm-settings input[type="date"]:focus,.dm-settings input[type="search"]:focus{
  border-color:var(--dm-brand);
  background:#fff;
  box-shadow:0 0 0 3px rgba(99,102,241,.15);
}
.dm-field-inline{display:flex !important;flex-direction:column;align-items:flex-start !important;gap:5px;max-width:240px}
.dm-field-inline span{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary,#475569)}

/* 调度模式卡片 */
.dm-mode-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}
.dm-mode-option{
  padding:10px 12px;
  border:1px solid var(--line);
  border-radius:var(--dm-radius-sm);
  background:rgba(255,255,255,.72);
  font-weight:500;
}
.dm-mode-option.dm-active{border-color:var(--dm-brand);background:var(--dm-brand-soft);color:var(--dm-brand);font-weight:600}

/* 模型页 */
.dm-model-actions{margin-bottom:14px}
.dm-model-accounts{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px}
.dm-model-accounts h3{flex-basis:100%}
.dm-model-account{border-radius:999px !important}
.dm-model-account.dm-active{border-color:var(--dm-brand) !important;background:var(--dm-brand-soft) !important;color:var(--dm-brand)}
.dm-auto-model{margin-bottom:14px}
.dm-auto-track{display:grid;gap:7px;padding:10px 0;border-top:1px solid var(--line)}
.dm-auto-track:first-of-type{border-top:0}
.dm-auto-track-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 9px}
.dm-auto-track-head code{font-size:.9em}
.dm-auto-option.dm-active{border-color:var(--dm-brand) !important;background:var(--dm-brand-soft) !important;color:var(--dm-brand);font-weight:600}

.dm-model-filter{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:10px;
  margin-bottom:10px;
}
.dm-model-filter input{width:220px}
.dm-table-wrap{
  background:rgba(255,255,255,.68);
  border:1px solid var(--line);
  border-radius:var(--dm-radius-md);
  overflow-x:auto;
}
.dm-settings table{width:100%;border-collapse:collapse}
.dm-settings th,.dm-settings td{text-align:start;padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:middle}
.dm-settings thead th{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#475569);background:rgba(255,255,255,.72);white-space:nowrap}
.dm-settings tbody tr:last-child td{border-bottom:0}
.dm-settings tbody tr:hover{background:rgba(255,255,255,.88)}
.dm-settings tbody tr.dm-row-checked{background:rgba(99,102,241,.06)}
.dm-settings td code{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12.5px;font-weight:500}
.dm-ctx-pill{display:inline-flex;padding:2px 8px;border-radius:6px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;background:rgba(255,255,255,.78);border:1px solid var(--line)}
.dm-vision-pill{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:12px;white-space:nowrap;border:1px solid var(--line);background:rgba(255,255,255,.78)}
.dm-vision-yes{color:#047857;background:rgba(209,250,229,.7);border-color:rgba(16,185,129,.35)}
.dm-vision-no{color:var(--dsw-alias-label-secondary,#64748b)}
.dm-vision-unknown{color:var(--dsw-alias-label-secondary,#64748b);border-style:dashed}
.dm-rate-limit{display:inline-flex;align-items:center;padding:1px 8px;border-radius:999px;font-size:11.5px;font-weight:500;color:#b45309;background:rgba(254,243,199,.85);border:1px solid rgba(245,158,11,.4);white-space:nowrap}
.dm-fixed-pill{display:inline-flex;align-items:center;height:28px;padding:0 10px;border-radius:8px;font-size:12px;color:var(--dsw-alias-label-secondary,#64748b);background:rgba(241,245,249,.75);border:1px dashed var(--line)}
.dm-settings td select{height:28px;min-width:124px;font-size:12.5px}

/* 积分流水 */
.dm-points{gap:12px}
.dm-points-balance{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px}
.dm-points-expiring{font-size:.85em;font-variant-numeric:tabular-nums}
.dm-points-balance strong{font-size:1.35rem;font-variant-numeric:tabular-nums;color:var(--dm-brand)}
.dm-points-balance span{font-size:.9em;opacity:.8}
.dm-points-controls{display:flex;align-items:end;flex-wrap:wrap;gap:8px 12px;padding:12px;background:rgba(255,255,255,.65);border:1px solid var(--line);border-radius:var(--dm-radius-sm)}
.dm-points-controls label{flex-direction:column;align-items:flex-start;gap:4px;font-size:12px}
.dm-points-tabs{display:inline-flex;gap:4px;padding:3px;background:rgba(255,255,255,.62);border:1px solid var(--line);border-radius:var(--dm-radius-sm);width:fit-content}
.dm-points-tabs button{border:0;height:28px;border-radius:6px;background:transparent;font-weight:500;padding:0 12px}
.dm-points-tabs button.dm-active{background:#fff;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.dm-points-scroll{max-height:320px;overflow-y:auto;border:1px solid var(--line);border-radius:var(--dm-radius-sm);padding:4px 12px;background:rgba(255,255,255,.58)}
.dm-points-scroll ul{list-style:none;padding:0;margin:0}
.dm-points-scroll li{display:grid;grid-template-columns:minmax(132px,auto) minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 2px;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}
.dm-points-scroll li:last-child{border-bottom:0}
.dm-points-scroll li.dm-points-empty{display:block;text-align:center;padding:14px 0;opacity:.7}
.dm-points-expiry{display:block;margin-top:2px;font-size:.85em;font-weight:400;opacity:.72}
.dm-points-plus{color:#059669}.dm-points-minus{color:#dc2626}
.dm-points-pager{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px}

/* 诊断网格 */
.dm-diag-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px}
.dm-diag-grid span{padding:8px 10px;border-radius:var(--dm-radius-sm);background:rgba(255,255,255,.68);border:1px solid var(--line);font-size:12.5px}

/* 弹窗 & 入口 */
.dm-entry{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:16px;border:1px solid var(--line);border-radius:var(--dm-radius-md);background:var(--dsw-alias-settings-card-fill,transparent)}
.dm-entry small{display:block;margin-top:3px;opacity:.75}
.dm-dialog{width:min(880px,calc(100% - 24px));height:min(680px,90dvh);max-height:90dvh;overflow:hidden;padding:0;border:1px solid var(--line);border-radius:var(--dm-radius-lg);box-shadow:0 20px 56px rgba(30,41,59,.20);background:var(--dsw-alias-bg-module-platform,Canvas);color:inherit}
.dm-dialog::backdrop{background:rgba(15,23,42,.42);backdrop-filter:blur(4px)}
.dm-entry .dm-close{position:absolute;right:14px;top:15px;font-size:20px;line-height:1;border:0}
.dm-entry :focus-visible,.dm-settings :focus-visible{outline:2px solid var(--dm-brand);outline-offset:2px}

@container(max-width:480px){
  .dm-settings{padding:14px}
  .dm-points-scroll li{grid-template-columns:minmax(0,1fr) auto;gap:4px 10px}
  .dm-points-scroll li>span:first-child{grid-column:1/-1;font-size:.85em;opacity:.72}
}

/* 输入框积分徽标 */
.dm-chip{--line:var(--dsw-alias-settings-card-stroke,color-mix(in srgb,currentColor 18%,transparent));--accent:var(--dsw-alias-label-primary,CanvasText);display:inline-flex;align-items:center;position:relative;font:inherit;color:var(--dsw-alias-label-primary,CanvasText);overflow-wrap:anywhere}
.dm-chip *{box-sizing:border-box}
.dm-chip-toggle{display:inline-flex;align-items:center;gap:4px;height:28px;max-width:220px;padding:0 4px 0 8px;border:0;border-radius:var(--dsw-radius-sm,8px);outline:none;background:transparent;color:var(--dsw-alias-label-secondary,inherit);font:inherit;font-size:13px;line-height:20px;font-weight:400;font-variant-numeric:tabular-nums;cursor:pointer;white-space:nowrap;min-width:0}
@media (hover:hover){.dm-chip-toggle:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,currentColor 8%,transparent))}}
.dm-chip-toggle:focus-visible{box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,currentColor))}
.dm-chip-brand{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--dsw-alias-label-caption,inherit)}
.dm-chip-sep{flex:0 0 auto;color:var(--dsw-alias-label-caption,inherit);opacity:.6}
.dm-chip-balance{flex:0 0 auto;font-weight:500}
.dm-chip-dialog{width:max-content;min-width:180px;max-width:min(320px,calc(100vw - 16px));max-height:min(320px,60dvh);overflow:auto;border:1px solid var(--dsw-alias-border-l1,var(--line));border-radius:var(--dsw-radius-md,12px);padding:10px 12px;background:var(--dsw-alias-bg-base,var(--dsw-alias-bg-module-platform,Canvas));box-shadow:var(--dsw-elevation-prominent,none);color:inherit}
.dm-chip-dialog[popover]{position:fixed;inset:auto;margin:0}
.dm-chip-dialog button{font:inherit;color:inherit;line-height:1;border:1px solid var(--line);background:transparent;border-radius:6px;padding:2px 6px;cursor:pointer}
.dm-chip-dialog button:hover:not(:disabled){background:color-mix(in srgb,var(--accent) 8%,transparent)}
.dm-chip-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.dm-chip-head strong{font-size:.92rem}
.dm-chip-gear{font-size:13px;line-height:1}
.dm-chip-pool{list-style:none;margin:8px 0 0;padding:0}
.dm-chip-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 8px;align-items:baseline;padding:6px 0;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}
.dm-chip-row:first-child{border-top:0}
.dm-chip-row-disabled{opacity:.62}
.dm-chip-row-active{background:rgba(99,102,241,.08);border-radius:6px;padding-inline:6px;margin-inline:-6px}
.dm-chip-name{display:flex;align-items:center;gap:6px;min-width:0;font-weight:600}
.dm-chip-name em{font-style:normal;font-size:.75em;font-weight:600;border:1px solid var(--accent);border-radius:999px;padding:0 6px}
.dm-chip-balance{justify-self:end}
.dm-chip-expiring,.dm-chip-flag{grid-column:1/-1;font-size:.82em;opacity:.74}
.dm-chip-flag-error{color:#c62828;opacity:1}
.dm-chip-empty{margin:8px 0 0;font-size:.9em;opacity:.72}
@media(max-width:480px){.dm-chip-dialog{padding:12px}}
`;
//#endregion
//#region src/model-entry.tsx
/**
* 参考了谁：无第三方参考实现
* 参考了什么：无（模型页插槽沿用 src/model-card.tsx 的 CardInjected 契约）
* 改动了什么：提供 DSH 模型页入口条目与 dialog 懒加载（首次打开才挂载 DumateModelCard），样式从内联迁至 src/model-style.ts；
*             每次打开弹窗递增 openRevision，卡片据此主动重查一次最新积分。
*/
function DumateModelEntry(props) {
	const { t } = props;
	const dialog = react.default.useRef(null);
	const [opens, setOpens] = react.default.useState(0);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		className: "dm-entry",
		"aria-label": t("navLabel"),
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: modelStyle }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("navLabel") }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", { children: t("subtitle") })
			] }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
				type: "button",
				"aria-haspopup": "dialog",
				onClick: () => {
					setOpens((current) => current + 1);
					dialog.current?.showModal();
				},
				children: t("moreSettings")
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dialog", {
				ref: dialog,
				className: "dm-dialog",
				"aria-label": t("title"),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dm-close",
					"aria-label": t("closeSettings"),
					title: t("closeSettings"),
					onClick: () => dialog.current?.close(),
					children: "×"
				}) }), opens > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(DumateModelCard, {
					...props,
					openRevision: opens
				})]
			})
		]
	});
}
//#endregion
//#region src/chip-state.ts
/**
* 参考了谁：无第三方参考实现（分层口径沿用本项目 src/card-state.ts 的「纯逻辑与渲染分离」）
* 参考了什么：src/model-card.tsx 的 applyAccounts 账号公开投影口径，以及 STATUS_ROUTE / CONNECT_ROUTE 的读写约定；
*             宿主 @deepseek-ai/dsh-client-ui-model-selection 的 ModelDirectoryState.current 快照形状
* 改动了什么：新增输入框积分徽标的纯逻辑层：判断当前会话是否选中 DuMate 模型、把 STATUS / CONNECT 回执解析成账号池快照、
*             以及徽标余额与小窗行列表的展示口径；本文件不含 React、DOM 与网络请求。
*/
/** 形状判定放在这里，宿主换实现后徽标只会隐藏，不会把错形状当快照用。 */
function isChipStore(value) {
	if (value === null || typeof value !== "object") return false;
	const store = value;
	return typeof store.getSnapshot === "function" && typeof store.subscribe === "function";
}
/** 只有当前选择就是本插件 provider 时才展示徽标：dm-auto-model 等同类条目同属 dumate provider。 */
function dumateSelected(state) {
	const current = state === null || state === void 0 ? null : state.current;
	return current !== null && current.provider === "dumate";
}
const EMPTY_POOL = {
	accounts: [],
	activeAccountId: "",
	configured: false
};
function fieldOf(value, key) {
	if (value === null || typeof value !== "object" || Array.isArray(value)) return void 0;
	return value[key];
}
/** 解析一份携带账号投影的响应；缺项按空池处理，不抛错，徽标只会退化成空态。 */
function readPool(payload) {
	const raw = fieldOf(payload, "accounts");
	const accounts = Array.isArray(raw) ? raw.filter((entry) => entry !== null && typeof entry === "object" && !Array.isArray(entry) && typeof entry["id"] === "string") : [];
	const activeAccountId = fieldOf(payload, "activeAccountId");
	return {
		accounts,
		activeAccountId: typeof activeAccountId === "string" ? activeAccountId : "",
		configured: fieldOf(payload, "configured") === true
	};
}
/** 徽标展示「正在使用」的账号：状态里的 active 标记优先，其次落到 activeAccountId，都没有时为 null。 */
function activeAccountOf(pool) {
	const flagged = pool.accounts.find((account) => account.active === true);
	if (flagged !== void 0) return flagged;
	if (pool.activeAccountId === "") return null;
	return pool.accounts.find((account) => account.id === pool.activeAccountId) ?? null;
}
/** 余额文案：未取到积分快照时用破折号，不显示 0 以免被读成「余额为零」。 */
function balanceText(account) {
	const points = account?.points ?? null;
	return points === null ? "—" : String(roundPoints(points.balance));
}
/** 账号排序：正在使用的账号排最前，其余保持宿主给出的顺序。 */
function poolRows(pool) {
	const active = activeAccountOf(pool);
	return pool.accounts.map((account) => ({
		id: account.id,
		name: account.nickname || account.uid || account.id,
		balance: balanceText(account),
		expiring: account.points?.expiring ?? null,
		active: account.id === active?.id,
		enabled: account.enabled !== false,
		failed: account.lastError !== null && account.lastError !== void 0 && account.lastError !== ""
	})).sort((left, right) => Number(right.active) - Number(left.active));
}
/** 徽标文案：品牌名固定，后接分隔符与正在使用账号的余额。 */
const CHIP_BRAND = "DuMate Pro";
//#endregion
//#region src/points-chip.tsx
/**
* 参考了谁：无第三方参考实现
* 参考了什么：src/model-entry.tsx:17-26 的 dialog + useRef + useState(opens) 懒加载写法；
*             src/model-card.tsx:59-62 的 expiringLabel 口径与 :350-368 的 CONNECT 回执只合并账号投影；
*             src/chip-state.ts 的纯逻辑（选择判定、账号池投影、余额文案）与 src/model-style.ts 的既有类名/变量
* 改动了什么：把占位骨架补成完整的输入框积分徽标：dumate 选中时渲染「品牌+余额」按钮，
*             点开的小窗是 popover="manual" 面板（top layer，不被工具栏裁剪；点空白/点徽标/Esc 由组件自己的
*             document 监听收起），开启时贴到徽标上方 8px，并按 STATUS→CONNECT 顺序取账号池逐行列出余额/到期/停用/异常，
*             齿轮先关小窗再打开插件设置弹窗并按 openRevision 懒加载 DumateModelCard；
*             徽标根元素自带 <style>{modelStyle}</style>，因为 composer 工具栏从未挂载过设置页样式表。
*/
/** 到期时间到分钟：与设置页积分流水同一口径（src/model-card.tsx:173 的 formatMinute）。 */
function formatMinute(value) {
	const date = new Date(value);
	if (!Number.isFinite(date.getTime())) return value;
	const pad = (part) => String(part).padStart(2, "0");
	return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
}
/** 小窗一行里的到期文案；没有到期积分时整行不渲染。 */
function expiringLabelOf(expiring, t) {
	if (expiring === null) return null;
	return t("pointsExpiring") + ": " + roundPoints(expiring.amount) + " · " + t("pointsExpires").replace("{time}", formatMinute(expiring.expiresAt));
}
/** 账号行：活跃标记在前，停用/异常各自一行说明；全部用既有 locale 键。 */
function poolRowElement(row, t) {
	const expiring = expiringLabelOf(row.expiring, t);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
		className: "dm-chip-row" + (row.active ? " dm-chip-row-active" : "") + (row.enabled ? "" : " dm-chip-row-disabled"),
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
				className: "dm-chip-name",
				children: [row.name, row.active && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("em", { children: t("activeAccountLabel") })]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", {
				className: "dm-chip-balance",
				children: row.balance
			}),
			expiring !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
				className: "dm-chip-expiring",
				children: expiring
			}),
			!row.enabled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
				className: "dm-chip-flag",
				children: t("accountDisabled")
			}),
			row.failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("small", {
				className: "dm-chip-flag dm-chip-flag-error",
				children: t("accountStatusError")
			})
		]
	}, row.id);
}
const HIDDEN_SELECTION = { current: null };
const HIDDEN_BINDING = {
	subscribe: () => () => {},
	getSnapshot: () => HIDDEN_SELECTION
};
const bindings = /* @__PURE__ */ new WeakMap();
/** 同一份 store 只包一次，让 subscribe / getSnapshot 的引用跨渲染稳定（useSyncExternalStore 的前提）。 */
function bindingOf(store) {
	if (store === null) return HIDDEN_BINDING;
	const cached = bindings.get(store);
	if (cached !== void 0) return cached;
	const binding = {
		subscribe: (listener) => store.subscribe(listener),
		getSnapshot: () => store.getSnapshot()
	};
	bindings.set(store, binding);
	return binding;
}
/** 通过宿主 sidebar.settings 的 store seat 打开设置页并选中本插件（抄自 dsh-connect-workbuddy）。 */
function openHostSettingsSection(get, sectionId) {
	try {
		const slots = get("slots");
		if (slots === void 0 || typeof slots.entries !== "function") return false;
		const seat = slots.entries("sidebar.settings")[0]?.store;
		if (seat === null || typeof seat !== "object" || typeof seat.create !== "function") return false;
		const instance = seat.create();
		const openSection = instance?.actions?.openSection;
		if (typeof openSection === "function") { openSection(sectionId); return true; }
		const open = instance?.actions?.open;
		if (typeof open === "function") { open(); return true; }
	} catch {}
	return false;
}
function DumatePointsChip(props) {
	const { t, model, get, settingsNs } = props;
	const binding = bindingOf(model);
	const selection = react.default.useSyncExternalStore(binding.subscribe, binding.getSnapshot);
	const [pool, setPool] = react.default.useState(EMPTY_POOL);
	const panel = react.default.useRef(null);
	const toggle = react.default.useRef(null);
	const request = react.default.useRef(0);
	const suppressNextOpen = react.default.useRef(false);
	/** 只读地取一次账号池；非 2xx 与抛错都退化到空池，不抛错、不阻塞渲染。 */
	async function readStatus(ticket) {
		try {
			const response = await fetch(STATUS_ROUTE, {
				method: "GET",
				headers: { accept: "application/json" },
				cache: "no-store"
			});
			const next = response.ok ? readPool(await response.json()) : EMPTY_POOL;
			if (ticket === request.current) setPool(next);
		} catch {
			if (ticket === request.current) setPool(EMPTY_POOL);
		}
	}
	const visible = model !== null && dumateSelected(selection);
	react.default.useEffect(() => {
		if (!visible) return;
		readStatus(++request.current);
	}, [visible, model]);
	react.default.useEffect(() => () => listen(false), []);
	if (!visible) return null;
	const rows = poolRows(pool);
	/** 小窗落在 top layer：不会被 composer 工具栏的 overflow 裁掉；关闭由下面的监听器决定。 */
	function openPanel() {
		const node = panel.current;
		if (node === null || typeof node.showPopover !== "function") return;
		if (typeof node.matches === "function" && node.matches(":popover-open")) return;
		node.showPopover();
		placePanel(node);
		listen(true);
	}
	/** 面板之外按下指针、或按 Esc，都收起小窗；点在面板里不动它。 */
	function onDocumentPointerDown(event) {
		const target = event.target;
		const node = panel.current;
		const chip = toggle.current;
		if (target !== null && node !== null && node.contains(target)) return;
		if (target !== null && chip !== null && chip.contains(target)) suppressNextOpen.current = true;
		closePanel();
	}
	function onDocumentKeyDown(event) {
		if (event.key === "Escape") closePanel();
	}
	/** 只在小窗开着时挂 document 监听，收起即摘掉，输入框里的事件不受影响。 */
	function listen(active) {
		if (typeof document === "undefined") return;
		const attach = active ? document.addEventListener : document.removeEventListener;
		attach.call(document, "pointerdown", onDocumentPointerDown, true);
		attach.call(document, "keydown", onDocumentKeyDown, true);
	}
	/** 贴到徽标上方 8px：底边对徽标顶边，左右不越出视口。 */
	function placePanel(node) {
		const anchor = toggle.current;
		if (anchor === null || typeof anchor.getBoundingClientRect !== "function") return;
		if (typeof window === "undefined") return;
		const chip = anchor.getBoundingClientRect();
		const width = node.offsetWidth > 0 ? node.offsetWidth : 320;
		const left = Math.max(8, Math.min(chip.left, window.innerWidth - width - 8));
		node.style.left = left + "px";
		node.style.right = "auto";
		node.style.bottom = window.innerHeight - chip.top + 8 + "px";
		node.style.top = "auto";
	}
	/** 关小窗：齿轮跳走前先收起来，避免设置弹窗背后还压着一层。 */
	function closePanel() {
		listen(false);
		const node = panel.current;
		if (node === null || typeof node.hidePopover !== "function") return;
		if (typeof node.matches === "function" && !node.matches(":popover-open")) return;
		node.hidePopover();
	}
	/** 点徽标：pointerdown 若已经把开着的面板收起，这次 click 只负责吃掉自己。 */
	function togglePool() {
		if (suppressNextOpen.current) {
			suppressNextOpen.current = false;
			return;
		}
		return openPool();
	}
	/** 打开小窗：先读 STATUS 的账号池，再让宿主刷新积分；两段失败只退化到空池/上次数据，不抛错。 */
	async function openPool() {
		openPanel();
		const ticket = ++request.current;
		await readStatus(ticket);
		if (ticket !== request.current) return;
		try {
			const response = await fetch(CONNECT_ROUTE, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-dsh-dumate-write": "1"
				},
				body: JSON.stringify({ refreshPoints: true }),
				cache: "no-store"
			});
			if (!response.ok) return;
			const detail = await response.json();
			if (detail.ok === true && ticket === request.current) setPool(readPool(detail));
		} catch {}
	}
	/** 齿轮：关掉账号池小窗，跳到宿主「设置」并选中 DuMate Pro 分区。 */
	function openSettings() {
		closePanel();
		openHostSettingsSection(get, settingsNs);
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		className: "dm-chip",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: modelStyle }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				ref: toggle,
				className: "dm-chip-toggle",
				"aria-haspopup": "dialog",
				"aria-label": t("pointsBalance"),
				title: t("pointsBalance"),
				onClick: togglePool,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dm-chip-brand",
						children: CHIP_BRAND
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dm-chip-sep",
						"aria-hidden": "true",
						children: "·"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: "dm-chip-balance",
						children: balanceText(activeAccountOf(pool))
					})
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: panel,
				popover: "manual",
				className: "dm-chip-dialog",
				role: "dialog",
				"aria-label": t("accountPoolTitle"),
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dm-chip-head",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: t("accountPoolTitle") }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dm-chip-gear",
						"aria-label": t("moreSettings"),
						title: t("moreSettings"),
						onClick: openSettings,
						children: "⚙"
					})]
				}), rows.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "dm-chip-empty",
					children: t("noAccounts")
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
					className: "dm-chip-pool",
					children: rows.map((row) => poolRowElement(row, t))
				})]
			})
		]
	});
}
//#endregion
//#region src/locale.ts
const zh = {
	checkInNow: "立即签到",
	checkingIn: "签到中…",
	checkedIn: "今日已签到",
	checkInDone: "签到成功",
	drawNow: "立即抽奖",
	drawing: "抽奖中…",
	drawFailed: "抽奖失败，请重试。",
	drawPoints: "最近抽奖：抽到 {points} 积分",
	drawPrize: "最近抽奖：非积分奖品：",
	drawSkipped: "今日抽奖次数已用完",
	drawLoginRequired: "抽奖需重新登录。请通过「添加账号」重新登录，再点「立即抽奖」。",
	drawStatusUnavailable: "暂时无法查询剩余抽奖次数。请稍后点「立即抽奖」重试。",
	drawUnconfirmed: "无法确认是否已消耗抽奖次数。当天不会自动重抽，可前往官方页面检查剩余次数。",
	checkInFailed: "签到失败，请重试。",
	checkInPending: "签到处理中，请稍后刷新。",
	autoCheckIn: "自动签到",
	autoDraw: "自动抽奖",
	autoSaveFailed: "自动设置保存失败，请重试。",
	viewPoints: "查看积分",
	refreshPoints: "刷新积分",
	pointsBalance: "积分余额",
	pointsRecords: "积分流水",
	pointsRecordCharge: "积分账单",
	pointsRecordUsage: "消耗",
	pointsGrantFree: "免费发放",
	pointsGrantClear: "到期清零",
	pointsGrantReward: "奖励发放",
	pointsExpires: "有效期至 {time}",
	pointsExpiring: "即将过期",
	pointsScope: "按账号与日期查询，积分账单/消耗分页展示，每页 20 条。",
	pointsLoading: "正在查询官方积分…",
	pointsFailed: "积分查询失败，请刷新重试。",
	pointsUnknown: "未知",
	pointsEmpty: "暂无流水",
	pointsSelectAccount: "查询账号",
	pointsFrom: "开始日期",
	pointsTo: "结束日期",
	pointsSearch: "查询",
	pointsPrev: "上一页",
	pointsNext: "下一页",
	pointsPage: "第 {page} 页",
	navLabel: "DuMate Pro",
	title: "DuMate Pro 设置",
	subtitle: "管理本机登录态、云端账号与模型",
	refresh: "从 DuMate 刷新",
	refreshCatalogFailed: "从 DuMate 刷新失败，仍显示上一次的模型目录。",
	refreshCatalogNoAccount: "没有可用账号：请先在账号页添加或启用一个账号，再从 DuMate 刷新。",
	refreshCatalogSessionExpired: "登录状态已失效，无法从 DuMate 刷新目录。请重新登录后再试。",
	save: "保存",
	discard: "放弃修改",
	saved: "已保存",
	dirty: "有未保存修改",
	clean: "无修改",
	empty: "尚未读取到模型目录，正在等待宿主路由就绪…",
	columnEnable: "启用",
	columnModel: "模型",
	columnVision: "识图",
	visionSupported: "支持",
	visionUnsupported: "不支持",
	visionUnknown: "未知",
	visionSupportedTitle: "上游声明支持图片输入（modalities.input 含 image）",
	visionUnsupportedTitle: "上游未声明支持图片输入（modalities.input 不含 image）",
	visionUnknownTitle: "上游未给出输入模态信息",
	columnMaxContext: "最大上下文",
	columnContextBudget: "DSH 上下文预算",
	rateLimited: "限流中 · 约 {time}后恢复",
	autoModelTitle: "自动模型",
	autoTrackText: "文本",
	autoTrackMm: "多模态",
	autoVip: "会员专享",
	autoHint: "「自动 · 文本」与「自动 · 多模态」是两个独立模型：每个通道各记一个档位，两通道都可选 Standard / Turbo / Ultra（Turbo、Ultra 为会员专享），默认 L0。",
	contextUnknown: "未知",
	fixed: "固定",
	cli: "CLI",
	error: "读取失败",
	retrying: "主机路由尚未挂载，正在自动重试…",
	connected: "已连接",
	configured: "已配置",
	unconfigured: "未配置",
	syncSource: "目录来源",
	tabAccounts: "账号",
	tabModels: "模型",
	tabCapabilities: "能力",
	tabDiagnostics: "诊断",
	panelAria: "DuMate Pro 设置面板",
	capabilityTitle: "能力设置",
	capabilityHint: "控制账号池状态与目录的自动刷新频率；设为关闭后不再自动轮询，仍可手动刷新。",
	refreshRateLabel: "账号刷新频率",
	refreshRateHint: "自动刷新账号池状态、积分余额与模型目录的间隔",
	refreshRateOff: "关闭",
	diagnosticTitle: "诊断信息",
	diagnosticHint: "以下均为公开只读信息，不含任何 Cookie、token 或完整账号标识。",
	diagConnection: "连接模式",
	diagSource: "模型来源",
	diagSourceCloud: "DuMate Pro 云端",
	diagSourceFallback: "回退（仅 model-text）",
	diagSourceUpdated: "{time} 更新",
	diagModels: "模型总数",
	diagEnabled: "已启用模型",
	diagStatus: "检测状态",
	accountPoolTitle: "云端账号池",
	accountPoolHint: "管理用于模型请求的百度账号。签到与抽奖相互独立，需分别点击；实物奖品需自行领取。\n走我的专属链接，咱俩各领 2000 积分，我的邀请码是：6FBJD8V",
	addAccount: "添加账号",
	loginBusy: "登录中，请留意浏览器窗口…",
	officialLogin: "在浏览器打开百度官方登录页（不会自动添加账号）",
	loginDone: "登录完成，账号已加入账号池。",
	moreSettings: "更多设置",
	closeSettings: "关闭设置",
	loginFailed: "登录未完成，请重新添加账号。",
	scheduleLabel: "调度模式",
	scheduleHint: "手动模式固定使用「活跃账号」；自动模式由插件在可用账号间轮询选号。",
	scheduleManual: "手动",
	scheduleAuto: "自动轮询",
	activeAccountLabel: "活跃账号",
	removeAccount: "移除",
	accountEnabled: "已启用",
	accountDisabled: "已停用",
	accountStatusOk: "正常",
	accountStatusError: "异常",
	sessionExpired: "登录状态已失效，请重新登录。",
	relogin: "重新登录",
	reloginRunning: "正在打开登录窗口…",
	noAccounts: "账号池还没有账号。点击「添加账号」登录。",
	lastUsed: "最近使用",
	columnAccount: "账号"
};
const en = {
	checkInNow: "Check in now",
	checkingIn: "Checking in…",
	checkedIn: "Checked in today",
	checkInDone: "Checked in successfully",
	drawNow: "Draw now",
	drawing: "Drawing…",
	drawFailed: "Draw failed. Please try again.",
	drawPoints: "Last draw: {points} points",
	drawPrize: "Last draw: non-points prize: ",
	drawSkipped: "No draws remaining today",
	drawLoginRequired: "Drawing requires a fresh login. Sign in again via “Add account”, then select “Draw now”.",
	drawStatusUnavailable: "Remaining draws could not be checked. Select “Draw now” to retry later.",
	drawUnconfirmed: "It is unclear whether a draw chance was used. The plugin will not retry automatically today. Check your remaining draws on the official page.",
	checkInFailed: "Check-in failed. Please try again.",
	checkInPending: "Check-in in progress. Refresh shortly.",
	autoCheckIn: "Automatic check-in",
	autoDraw: "Automatic draw",
	autoSaveFailed: "Could not save automatic settings. Try again.",
	viewPoints: "View points",
	refreshPoints: "Refresh points",
	pointsBalance: "Points balance",
	pointsRecords: "Points history",
	pointsRecordCharge: "Points ledger",
	pointsRecordUsage: "Usage",
	pointsGrantFree: "Free grant",
	pointsGrantClear: "Expired clear",
	pointsGrantReward: "Reward",
	pointsExpires: "Expires {time}",
	pointsExpiring: "Expiring soon",
	pointsScope: "Filter by account and date; the points ledger and usage are paginated at 20 per page.",
	pointsLoading: "Loading official points…",
	pointsFailed: "Could not load points. Refresh to try again.",
	pointsUnknown: "Unknown",
	pointsEmpty: "No transactions",
	pointsSelectAccount: "Account to query",
	pointsFrom: "From",
	pointsTo: "To",
	pointsSearch: "Search",
	pointsPrev: "Previous",
	pointsNext: "Next",
	pointsPage: "Page {page}",
	navLabel: "DuMate Pro",
	title: "DuMate Pro settings",
	subtitle: "Manage local sign-in, cloud accounts and models",
	refresh: "Refresh from DuMate",
	refreshCatalogFailed: "Could not refresh from DuMate; the previous catalog is still shown.",
	refreshCatalogNoAccount: "No usable account: add or enable one on the Accounts tab, then refresh from DuMate.",
	refreshCatalogSessionExpired: "Your session has expired, so the catalog could not be refreshed. Sign in again and retry.",
	save: "Save",
	discard: "Discard changes",
	saved: "Saved",
	dirty: "Unsaved changes",
	clean: "No changes",
	empty: "No model catalog loaded yet; waiting for the host route…",
	columnEnable: "Enable",
	columnModel: "Model",
	columnVision: "Vision",
	visionSupported: "Yes",
	visionUnsupported: "No",
	visionUnknown: "Unknown",
	visionSupportedTitle: "Upstream declares image input (modalities.input contains image)",
	visionUnsupportedTitle: "Upstream does not declare image input (modalities.input lacks image)",
	visionUnknownTitle: "Upstream did not provide input-modality information",
	columnMaxContext: "Max context",
	columnContextBudget: "DSH context budget",
	rateLimited: "Rate-limited · recovers in about {time}",
	autoModelTitle: "Auto models",
	autoTrackText: "Text",
	autoTrackMm: "Multimodal",
	autoVip: "Members only",
	autoHint: "Auto · Text and Auto · Multimodal are separate models: each channel remembers its own tier. Both channels offer Standard / Turbo / Ultra (Turbo and Ultra are members only), defaulting to L0.",
	contextUnknown: "Unknown",
	fixed: "Fixed",
	cli: "CLI",
	error: "Load failed",
	retrying: "Host route not mounted yet, retrying automatically…",
	connected: "Connected",
	configured: "Configured",
	unconfigured: "Not configured",
	syncSource: "Catalog source",
	tabAccounts: "Accounts",
	tabModels: "Models",
	tabCapabilities: "Capabilities",
	tabDiagnostics: "Diagnostics",
	panelAria: "DuMate settings panels",
	capabilityTitle: "Capabilities",
	capabilityHint: "Controls how often the account pool and catalog are refreshed. When off, polling stops and only manual refresh remains.",
	refreshRateLabel: "Account refresh rate",
	refreshRateHint: "Interval for refreshing account-pool state, points balances and the model catalog",
	refreshRateOff: "Off",
	diagnosticTitle: "Diagnostics",
	diagnosticHint: "All values below are public read-only information and contain no cookie, token or full account identity.",
	diagConnection: "Connection mode",
	diagSource: "Model source",
	diagSourceCloud: "DuMate cloud",
	diagSourceFallback: "Fallback (model-text only)",
	diagSourceUpdated: "updated {time}",
	diagModels: "Total models",
	diagEnabled: "Enabled models",
	diagStatus: "Detection status",
	accountPoolTitle: "Cloud account pool",
	accountPoolHint: "Manage the Baidu accounts used for model requests. Check-in and draw are independent — trigger each separately. You must claim physical prizes yourself.\nUse my referral link — we both get 2000 credits. My invite code: 6FBJD8V",
	addAccount: "Add account",
	loginBusy: "Signing in… Check for a browser window.",
	officialLogin: "Open Baidu sign-in in your browser (does not add an account)",
	loginDone: "Sign-in complete, account added to the pool.",
	moreSettings: "More settings",
	closeSettings: "Close settings",
	loginFailed: "Sign-in did not finish. Try adding the account again.",
	scheduleLabel: "Scheduling",
	scheduleHint: "Manual mode always uses the active account; auto mode rotates across available accounts in the pool.",
	scheduleManual: "Manual",
	scheduleAuto: "Automatic rotation",
	activeAccountLabel: "Active account",
	removeAccount: "Remove",
	accountEnabled: "Enabled",
	accountDisabled: "Disabled",
	accountStatusOk: "OK",
	accountStatusError: "Error",
	sessionExpired: "Your session has expired. Please sign in again.",
	relogin: "Sign in again",
	reloginRunning: "Opening the sign-in window…",
	noAccounts: "The pool is empty. Click “Add account” to sign in.",
	lastUsed: "Last used",
	columnAccount: "Account"
};
//#endregion
//#region src/client.ts
/**
* 参考了谁：dingminhua/dsh-connect-workbuddy（MIT, Copyright (c) 2026 LaoDing）；dingminhua/dsh-connect-trae（MIT, Copyright (c) 2026 LaoDing）——插件外观与结构的基准
* 参考了什么：client 入口的 locale.register / locale.bind / slots.inject / 模型页入口四段装配，以及 configForms 的 settingsScope 注入
* 改动了什么：只保留模型管理卡片所需的最小装配；文案改为精简模型行与本地 DSH 上下文预算的中英双语键；
*             inject 只声明浏览器运行时服务名 slots / locale（不是 npm 包名），否则整个 client 模块会一直 pending、设置页不注册；
*             keyed 插槽的行 id 一律取独立的 CORDIS_ROW_ID（row key 按宿主约定写成 id#id），不复用其它插件条目；
*             0.3.0 起不传 priority（由浏览器端 facade 自动分配，传入也会被覆盖）；
*             卡片失败被局部捕获且不影响 host provider；未声明服务用 ctx.get(name) 安全读取；
*             1.0.1 起在 conversation.input.right（紧贴模型选择器左侧）注册积分徽标，模型选择走宿主 modelDirectories 的
*             会话快照，未挂载或形状不符时徽标只隐藏、不影响其它注册。
*/
const name = CORDIS_ROW_ID;
/** Cordis fiber.inject 门检的是运行时服务名；写成 npm 包名会让本模块一直 pending，配置页不会注册。 */
const inject = ["slots", "locale"];
const translator = {
	zh,
	en
};
/**
* 会话的模型选择快照：宿主 ui-model-selection 的 modelDirectories 未挂载、该会话没有绑定或快照形状不符时返回 null，
* 徽标据此只隐藏自己，不让整个 client 装配失败。
*/
function selectionStoreOf(ctx, sessionId) {
	const directories = ctx.get("modelDirectories");
	if (typeof directories?.directoryFor !== "function") return null;
	try {
		const store = directories.directoryFor(sessionId)?.store;
		return isChipStore(store) ? store : null;
	} catch {
		return null;
	}
}
function apply(ctx) {
	try {
		ctx.effect(() => ctx.locale.register(LOCALE_NAMESPACE, {
			zh,
			en
		}), "dsh-connect-dumate-pro: card copy");
		const t = ctx.locale.bind(LOCALE_NAMESPACE);
		const forms = ctx.get("configForms");
		let settingsScope;
		let settingsNs = CORDIS_ROW_ID;
		if (forms?.describe) {
			const namespaces = forms.describe().getSnapshot().view?.namespaces;
			const ns = Array.isArray(namespaces) ? namespaces.find((n) => typeof n === "string" && n.includes("dumate-pro")) : void 0;
			if (ns !== void 0) { settingsNs = ns; settingsScope = forms.get(ns); }
			else if (namespaces === void 0) settingsScope = forms.get(CORDIS_ROW_ID);
		}
		const injectProps = () => settingsScope === void 0 ? { t } : {
			t,
			settingsScope
		};
		// 只在宿主「设置」页提供界面；插件（Plugins）页不再放设置卡片。
		// 原生设置分区：左栏出现「DuMate Pro」，与 WorkBuddy/Trae 遵循同一套规则。
		// 模型页 provider 行的「编辑」由宿主按 settingsNs 跳到这里；不再用游离的 footer 卡片。
		ctx.slots.inject("settings.section", () => ctx.slots.register({
			name: "settings.section",
			id: settingsNs,
			order: 35,
			label: "DuMate Pro",
			inject: () => ({ ...injectProps(), surface: "settings" })
		}, DumateModelCard));
		ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
			name: "settings.section.icon",
			id: settingsNs
		}, (iconProps) => {
			const edge = typeof iconProps?.size === "number" ? iconProps.size : 16;
			return react.createElement("svg", {
				viewBox: "0 0 36 36", width: edge, height: edge,
				style: { display: "block", opacity: iconProps?.active === false ? 0.75 : 1 },
				"aria-hidden": true
			},
				react.createElement("defs", null,
					react.createElement("linearGradient", { id: "dm-pro-nav-g", x1: "3", y1: "2", x2: "33", y2: "34", gradientUnits: "userSpaceOnUse" },
						react.createElement("stop", { offset: "0%", stopColor: "#6366F1" }),
						react.createElement("stop", { offset: "55%", stopColor: "#3B82F6" }),
						react.createElement("stop", { offset: "100%", stopColor: "#0EA5E9" }))),
				react.createElement("path", {
					d: "M11.5 21C8.46 21 6 18.54 6 15.5C6 12.74 8.06 10.49 10.77 10.28C11.86 7.42 14.58 5.5 17.8 5.5C21.68 5.5 24.8 8.62 24.8 12.5C24.8 12.68 24.79 12.86 24.77 13.03C27.45 13.64 29.5 16.03 29.5 18.9C29.5 22.2 26.83 24.87 23.53 24.87H12.5",
					stroke: "url(#dm-pro-nav-g)", strokeWidth: 2.6, strokeLinecap: "round", strokeLinejoin: "round", fill: "none"
				}),
				react.createElement("circle", { cx: 11.5, cy: 28, r: 2.9, fill: "url(#dm-pro-nav-g)" }),
				react.createElement("circle", { cx: 23.5, cy: 28, r: 2.9, fill: "#7DD3FC" }),
				react.createElement("path", { d: "M15 28H20", stroke: "url(#dm-pro-nav-g)", strokeWidth: 2, strokeLinecap: "round", strokeDasharray: "1.5 2.5", fill: "none" })
			);
		}));
		const chipProps = (sessionId) => {
			const injected = {
				t,
				model: selectionStoreOf(ctx, sessionId),
				get: (name) => ctx.get(name),
				settingsNs
			};
			return injected;
		};
		ctx.slots.inject("conversation.input.right", () => ctx.slots.register({
			name: "conversation.input.right",
			id: CORDIS_ROW_ID,
			order: 40,
			inject: chipProps
		}, DumatePointsChip));
	} catch (error) {
		console.error("dsh-connect-dumate-pro: client presentation failed", error);
	}
}
//#endregion
exports.apply = apply;
exports.en = en;
exports.inject = inject;
exports.name = name;
exports.translator = translator;
exports.zh = zh;

 return module.exports; } });
