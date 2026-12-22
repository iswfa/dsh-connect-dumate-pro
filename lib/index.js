import z from "@deepseek-ai/schemastery";
import { LlmAdapter, ReasoningEffortId } from "@deepseek-ai/dsh-llm";
import { appendFileSync, chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir, tmpdir } from "node:os";
import { createHash, createDecipheriv } from "node:crypto";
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
const PLUGIN_ID = CORDIS_ROW_ID;
const PLUGIN_NAME = "DuMate";
const DUMATE_PROVIDER = "dumate";
const POINTS_ROUTE = "/api/dsh-connect-dumate-pro/points";
const CATALOG_ROUTE = "/api/dsh-connect-dumate-pro/catalog";
const STATUS_ROUTE = "/api/dsh-connect-dumate-pro/status";
const SAVE_ROUTE = "/api/dsh-connect-dumate-pro/save";
const CONNECT_ROUTE = "/api/dsh-connect-dumate-pro/connect";
/** 独立抽奖：POST 触发，与签到路由完全分离。 */
const DRAW_ROUTE = "/api/dsh-connect-dumate-pro/draw";
/** 内置浏览器登录：POST 启动、GET 轮询进度，登录完成把 Cookie 写入账号池。 */
const LOGIN_ROUTE = "/api/dsh-connect-dumate-pro/login";
/** 云端模型网关（借鉴 dumate2api 的 Web 传输口径）。 */
const CLOUD_GATEWAY_BASE_URL = "https://dumate-svc.baidu.com/gateway/apis/v1";
const CLOUD_MODEL = "model-text";
const ENABLED_MODEL_IDS_FIELD = "enabledModelIds";
const CONTEXT_BUDGETS_FIELD = "contextBudgets";
const AUTO_MODEL_FIELD = "autoLevels";
const AUTO_MODEL_TRACKS = ["text", "mm"];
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
const AUTO_MODEL_GROUP_IDS = AUTO_MODEL_TRACKS.map(autoGroupIdOf);
/** 通道对外展示名：text=文本 / mm=多模态（用户 m01243 措辞）。 */
const AUTO_MODEL_TRACK_LABELS = {
	text: "文本",
	mm: "多模态"
};
/** 档位对外展示名：L0=Standard / L1=Turbo / L2=Ultra。 */
const AUTO_MODEL_LEVEL_LABELS = {
	L0: "Standard",
	L1: "Turbo",
	L2: "Ultra"
};
/** 合成条目的显示名；选择器只认这一个字符串。 */
function autoGroupName(track) {
	return "自动 · " + AUTO_MODEL_TRACK_LABELS[track];
}
/** 合成真实 id：dm-auto-model/text.L0 之类。 */
function autoModelId(track, level) {
	return "dm-auto-model/" + track + "." + level;
}
/** 解析 dm-auto-model/{track}.{level}；其它 id 或非法组合返回 null。 */
function autoChoiceOfId(id) {
	if (!id.startsWith("dm-auto-model/")) return null;
	const [track, level] = id.slice(14).split(".");
	if (!AUTO_MODEL_TRACKS.includes(track ?? "")) return null;
	if (!AUTO_MODEL_LEVELS.includes(level ?? "")) return null;
	return {
		track,
		level
	};
}
/** 是否为两个合成自动条目 id 之一。 */
function isAutoGroupId(id) {
	return AUTO_MODEL_GROUP_IDS.includes(id);
}
/** 从合成条目 id 取通道；非合成返回 null。 */
function autoTrackOfGroupId(id) {
	const track = id.slice(14);
	return AUTO_MODEL_TRACKS.includes(track) && isAutoGroupId(id) ? track : null;
}
/** 某个通道真实存在的推理档位：text 与 mm 都公布云端真实存在的三档。 */
function autoLevelsOf(track) {
	return AUTO_MODEL_LEVELS;
}
/** 推理等级行显示名；L1/L2 标注会员专享，两个通道口径一致。 */
function autoLevelName(track, level) {
	const vip = AUTO_MODEL_VIP_LEVELS.includes(level) ? "（会员）" : "";
	return AUTO_MODEL_LEVEL_LABELS[level] + vip;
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
/** 当前选中档位；没有选择控件时返回 null。 */
function selectedBudget(nativeWindow, savedBudget) {
	if (!usable(nativeWindow) || nativeWindow <= 2e5) return null;
	return savedBudget === nativeWindow ? nativeWindow : DEFAULT_CONTEXT_BUDGET;
}
/** 发现目录实际向 DSH 报告的 contextWindow：≤200K 固定最大值，>200K 按选择，未知则省略。 */
function effectiveContextWindow(nativeWindow, savedBudget) {
	if (!usable(nativeWindow)) return null;
	return selectedBudget(nativeWindow, savedBudget) ?? nativeWindow;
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
/** 严格校验：API 入参只要有一个非法条目就返回 null，交由路由以 400 拒绝。 */
function strictContextBudgets(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
	const entries = Object.entries(raw);
	if (entries.some(([id, value]) => id.length === 0 || !positiveInt(value))) return null;
	return Object.fromEntries(entries);
}
//#endregion
//#region src/catalog.ts
/**
* 参考了谁：dsh-dumate-connect（MIT, Corrine Hu）；dumate2api（MIT）；corrinehu/dsh-workbuddy-connect（MIT, Copyright (c) 2026 Corrine Hu）——连接内核的参照
* 参考了什么：上游模型目录字段（reasoning 档位、多模态标记、上下文/输出上限），以及「除 id/name/tokens 外全部丢弃」的行为
* 改动了什么：完整保留逐模型字段而非丢弃；以 provider + model id 作为唯一连接键、显示名后缀不参与映射；
*             发现目录的 contextWindow 改为「本地 DSH 上下文预算」结果（≤200K 固定最大值，>200K 默认 200K 或切到模型最大值）；
*             刷新只产出草稿目录；未核实的多模态交给 native-modality 精确核验，不猜测；输出统一为只读聚合结构；
*             0.3.6 起目录只来自云端网关的 GET {gateway}/models：删除本机 opencode.json 与 /provider 两套解析，
*             插件不再检测本机 DuMate 桌面应用；非对话条目、无输出上限与非文本输出仍在解析期剔除。
*/
const HOLDER_KEYS = [
	"models",
	"modelList",
	"list",
	"items",
	"data"
];
function asRecord(value) {
	return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
/** 在 data / result / payload / 顶层 holders 中定位模型数组（沿用只读探针的 holders 约定）。 */
function findModelList(payload) {
	const holders = [payload];
	const top = asRecord(payload);
	holders.push(top.data, top.result, top.payload);
	for (const holder of holders) {
		const rec = asRecord(holder);
		for (const key of HOLDER_KEYS) {
			const value = rec[key];
			if (Array.isArray(value)) return value;
		}
	}
	return [];
}
function pickString(rec, keys) {
	for (const key of keys) {
		const value = rec[key];
		if (typeof value === "string" && value.length > 0) return value;
	}
	return null;
}
function pickNumber(rec, keys) {
	for (const key of keys) {
		const value = rec[key];
		if (typeof value === "number" && Number.isFinite(value)) return value;
		if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
	}
	return null;
}
function pickBool(rec, keys) {
	for (const key of keys) {
		const value = rec[key];
		if (typeof value === "boolean") return value;
	}
	return null;
}
function pickTiers(rec) {
	for (const key of [
		"reasoningTiers",
		"reasoningLevels",
		"thinkingLevels",
		"efforts",
		"reasoning"
	]) {
		const value = rec[key];
		if (Array.isArray(value)) return value.filter((x) => typeof x === "string");
	}
	return [];
}
/** 把上游配置原样解析为完整字段目录，绝不丢弃倍率/档位/标记/上限。 */
function parseUpstreamConfig(payload) {
	const out = [];
	for (const raw of findModelList(payload)) {
		const rec = asRecord(raw);
		const id = pickString(rec, [
			"id",
			"model",
			"modelId",
			"code"
		]);
		if (!id) continue;
		const name = pickString(rec, [
			"name",
			"displayName",
			"label",
			"title"
		]) ?? id;
		const tiers = pickTiers(rec);
		const cliFlag = pickBool(rec, ["cli", "isCli"]);
		const cli = id.toLowerCase().includes("cli") || cliFlag === true || rec.type === "cli";
		const reasoningFlag = pickBool(rec, [
			"reasoning",
			"supportsReasoning",
			"think"
		]);
		const multimodalFlag = pickBool(rec, [
			"multimodal",
			"vision",
			"supportsImages",
			"isMultimodal",
			"image"
		]);
		out.push({
			id,
			name,
			cli,
			creditMultiplier: pickNumber(rec, [
				"creditMultiplier",
				"credits",
				"credit",
				"multiplier",
				"creditRate",
				"credit_rate",
				"rate"
			]),
			contextWindow: pickNumber(rec, [
				"contextWindow",
				"context",
				"maxContext",
				"contextLength",
				"contextTokens"
			]),
			maxOutputTokens: pickNumber(rec, [
				"maxOutputTokens",
				"maxOutput",
				"outputLimit",
				"maxCompletionTokens"
			]),
			reasoningTiers: tiers,
			reasoning: tiers.length > 0 || reasoningFlag === true,
			multimodalFlag,
			rawFieldKeys: Object.keys(rec),
			auto: autoChoiceOfId(id),
			autoGroup: null
		});
	}
	return out;
}
/** 非对话条目：云端目录里同样存在的 embedding / rerank / OCR / 路由 / 图片等，一律不进可选目录。 */
const MODEL_EXCLUDE = /embed|rerank|ocr|mock|routing|validate|ppt|meeting|wiki|followup|artifact|image|mm|gui|aiassist|reason-summary|tm-|auto-model/i;
/**
* 「自动」合成条目：每个通道折叠成一个可选模型，选择器只见到 dm-auto-model/text 与
* dm-auto-model/mm 两个 id。窗口/输出上限取该通道各档最大值；两个通道都公布 L0/L1/L2
* 三档推理等级，由会话按需选档；能否收图按真实子档取并集
* （mm 的六档 input 都含 image，text 通道实际也声明了 image，但只有 mm 条目对外声明可收图）。
*/
function autoGroupModels(models) {
	const groups = models.filter((model) => model.auto !== null);
	const out = [];
	for (const track of AUTO_MODEL_TRACKS) {
		const members = groups.filter((model) => model.auto?.track === track);
		if (members.length === 0) continue;
		const windows = members.map((model) => model.contextWindow).filter((value) => value !== null);
		const outputs = members.map((model) => model.maxOutputTokens).filter((value) => value !== null);
		out.push({
			id: autoGroupIdOf(track),
			name: autoGroupName(track),
			cli: false,
			creditMultiplier: null,
			contextWindow: windows.length === 0 ? null : Math.max(...windows),
			maxOutputTokens: outputs.length === 0 ? null : Math.max(...outputs),
			reasoningTiers: autoLevelsOf(track),
			reasoning: autoLevelsOf(track).length > 1,
			multimodalFlag: track === "mm",
			rawFieldKeys: [],
			auto: null,
			autoGroup: track
		});
	}
	return out;
}
/** 云端目录单条：过滤非对话用途、无输出上限、非文本输出，其余字段原样保留。 */
function modelFromCloudEntry(raw) {
	const id = raw.id;
	if (typeof id !== "string" || id.length === 0) return null;
	const auto = autoChoiceOfId(id);
	if (auto === null && MODEL_EXCLUDE.test(id)) return null;
	const limit = raw.limit && typeof raw.limit === "object" && !Array.isArray(raw.limit) ? raw.limit : {};
	const output = limit.output;
	if (typeof output !== "number" || !Number.isFinite(output) || output <= 0) return null;
	const modalities = raw.modalities && typeof raw.modalities === "object" && !Array.isArray(raw.modalities) ? raw.modalities : {};
	if (!(Array.isArray(modalities.output) ? modalities.output.filter((x) => typeof x === "string") : []).includes("text")) return null;
	const inputModalities = Array.isArray(modalities.input) ? modalities.input.filter((x) => typeof x === "string") : [];
	const input = typeof limit.input === "number" && Number.isFinite(limit.input) && limit.input > 0 ? limit.input : null;
	return {
		id,
		name: typeof raw.name === "string" && raw.name.length > 0 ? raw.name : id,
		cli: false,
		creditMultiplier: null,
		contextWindow: input,
		maxOutputTokens: output,
		reasoningTiers: [],
		reasoning: false,
		multimodalFlag: inputModalities.includes("image"),
		rawFieldKeys: Object.keys(raw),
		auto,
		autoGroup: null
	};
}
/**
* 唯一目录源：云端网关 GET {gateway}/models 的
* {object,data:[{id,object,limit:{input,output},modalities:{input,output,tool_result},thinking:{mode,levels?}}]}。
* 不再读本机 DuMate 桌面 profile——插件脱离本地应用独立工作。
*/
function parseCloudModels(payload) {
	const rows = payload?.data;
	if (!Array.isArray(rows)) return void 0;
	const models = /* @__PURE__ */ new Map();
	for (const raw of rows) {
		if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
		if (models.size >= 200) break;
		const model = modelFromCloudEntry(raw);
		if (model !== null && !models.has(model.id)) models.set(model.id, model);
	}
	return [...models.values()];
}
/** 显示名带积分倍率后缀，仅用于展示，从不参与 provider+id 映射。 */
function displayNameOf(model) {
	return model.creditMultiplier === null ? model.name : model.name + " · x" + String(model.creditMultiplier);
}
/** 供 ctx.llm.registerModelDiscovery 使用；未知上限一律不猜，直接省略。 */
function toDiscoveredModels(models, enabledIds, contextBudgets) {
	const enabled = enabledIds === void 0 ? void 0 : new Set(enabledIds);
	const groups = autoGroupModels(models);
	const visible = models.filter((m) => m.auto === null && m.autoGroup === null);
	visible.unshift(...groups);
	const enabledOf = (m) => {
		if (enabled === void 0) return true;
		if (m.autoGroup !== null) {
			const track = m.autoGroup;
			return enabled.has(m.id) || models.some((child) => child.auto?.track === track && enabled.has(child.id));
		}
		return enabled.has(m.id);
	};
	return visible.filter(enabledOf).map((m) => {
		const window = effectiveContextWindow(m.contextWindow, contextBudgets?.[m.id]);
		return {
			id: m.id,
			name: displayNameOf(m),
			...window !== null ? { contextWindow: window } : {},
			...m.maxOutputTokens !== null ? { maxTokens: m.maxOutputTokens } : {},
			// 普通模型与自动模型都以模型自身声明为准；只有 mm 通道的自动组声明 image。
			inputModalities: m.multimodalFlag === true ? ["text", "image"] : ["text"]
		};
	});
}
function summariseCatalog(models) {
	return {
		totalModels: models.length,
		cliModels: models.filter((m) => m.cli).length
	};
}
//#endregion
//#region src/provider.ts
/**
* 参考了谁：dsh-dumate-connect（MIT, Corrine Hu）；dumate2api（MIT, wearetheone777）——云端 Web 传输口径
* 参考了什么：dsh-llm 的 LlmAdapter 抽象（listModels / stream）、StreamChunk 与 FinishReason 协议；
*             dumate2api src/web-pool.js @ db5c434 的 chat/completions 请求形态：Authorization Bearer 模型 token、
*             无 attributionHeaders、X-Dumate-Client-Type:web、X-Dumate-Account-Id:global，仅允许 WEB 模型目录里的 id。
* 改动了什么：0.3.0起删除本机回环代理与独立网关两套传输，只保留云端账号池取票后的 DuMate Web 直连；
*             请求侧把系统/用户/助手/工具结果消息、助手推理与工具调用、tools 声明按 OpenAI 兼容形态转发；
*             响应侧把 reasoning_content 解析为 reasoning 块、content 解析为 text 块、delta.tool_calls 解析为 tool-call 块，
*             并按 finish_reason 映射 stop / tool-calls / max-tokens / error；usage 在终止 finish 之前发出；
*             缺账号 / 传输失败 / 上游 HTTP 错误一律以标准 finish error / aborted 报告，不伪装成助手回答。
*/
/** ToolCallId 只是编译期品牌，运行时等价于原字符串；用断言避免依赖宿主 SDK 版本的运行时导出。 */
function toolCallId(id) {
	return id;
}
/** 请求期图片上限：保持源尺寸，单图不超过 1 MiB，缩放与重编码交给附件服务。 */
const REQUEST_IMAGE_MAX_BYTES = 1048576;
function blockText(content, type) {
	if (typeof content === "string") return type === "text" ? content : "";
	if (!Array.isArray(content)) return "";
	return content.map((block) => {
		if (!block || typeof block !== "object") return "";
		const part = block;
		return part.type === type && typeof part.text === "string" ? part.text : "";
	}).filter((text) => text.length > 0).join("\\n");
}
function textOf(content) {
	return blockText(content, "text");
}
/**
* 工具结果里能否带图，只看目录里 mm 档。
* 上游目录把 tool_result 写成 modalities 之外的独立字段，本地 DumateModel 没有对应位，
* 所以这里沿用唯一稳定的判据：只有 mm 通道的档位接受工具图片。
*/
function toolImagesOf(model) {
	return model?.auto?.track === "mm";
}
function reasoningOf(content) {
	return blockText(content, "reasoning");
}
function jsonArguments(raw) {
	if (typeof raw === "string") return raw;
	if (raw === void 0 || raw === null) return "{}";
	try {
		return JSON.stringify(raw);
	} catch {
		return "{}";
	}
}
function toolCallsOf(content) {
	if (!Array.isArray(content)) return [];
	const result = [];
	for (const block of content) {
		if (!block || typeof block !== "object") continue;
		const part = block;
		if (part.type !== "tool-call" || typeof part.id !== "string" || part.id.length === 0) continue;
		const args = jsonArguments(part.arguments);
		result.push({
			id: part.id,
			type: "function",
			function: {
				name: typeof part.name === "string" ? part.name : "",
				arguments: args
			}
		});
	}
	return result;
}
/** 从图片块里取出可读的持久化引用；offloaded 块和结构不符的块都返回 null。 */
function imageRefOf(block) {
	if (!block || typeof block !== "object") return null;
	const part = block;
	if (part.type !== "image" || part.offloaded === true) return null;
	const att = part.attachment;
	if (!att || typeof att !== "object") return null;
	const ref = att;
	if (typeof ref.attachmentId !== "string" || ref.attachmentId.length === 0) return null;
	if (typeof ref.mediaType !== "string" || ref.mediaType.length === 0) return null;
	const width = typeof ref.width === "number" && ref.width > 0 ? ref.width : 0;
	const height = typeof ref.height === "number" && ref.height > 0 ? ref.height : 0;
	if (width === 0 || height === 0) return null;
	return {
		attachmentId: ref.attachmentId,
		mediaType: ref.mediaType,
		bytes: typeof ref.bytes === "number" ? ref.bytes : 0,
		width,
		height
	};
}
/** 图片块的模型可见占位文本：带上附件 id 与尺寸，便于模型感知「这里原本有一张图」。 */
function imagePlaceholderText(ref) {
	if (ref === null) return "[image omitted]";
	return "[image " + ref.mediaType + " " + String(ref.width) + "x" + String(ref.height) + " id=" + ref.attachmentId + "]";
}
/**
* 图片块 → OpenAI 兼容 data URL。
* 读取失败（服务缺失、附件损坏、超限）一律返回 null，由调用方降级成占位文本，
* 而不是让整条请求失败——丢一张图好过让用户看到一次无法解释的报错。
*/
async function imageDataUrlOf(ref, porter) {
	if (porter.attachments === void 0) return null;
	try {
		const version = await porter.attachments.readImageRequest(ref, {
			width: ref.width,
			height: ref.height,
			maxBytes: REQUEST_IMAGE_MAX_BYTES
		}, porter.signal);
		return "data:" + version.mediaType + ";base64," + Buffer.from(version.data).toString("base64");
	} catch {
		return null;
	}
}
/**
* 一条消息的内容投影成上游 content。
* 只有纯文本时退回字符串（兼容性最好）；一旦出现图片就升级成 parts 数组。
* `allowImages` 由调用方按「用户消息 / 工具结果」分别决定：读不到图时降级成占位文本，
* 而不是丢块或抛错——上下文完整性优先于图本身。
*/
async function contentOf(content, porter, allowImages) {
	if (!Array.isArray(content)) return textOf(content);
	const parts = [];
	for (const block of content) {
		if (!block || typeof block !== "object") continue;
		const part = block;
		if (part.type === "text" && typeof part.text === "string" && part.text.length > 0) {
			parts.push({
				type: "text",
				text: part.text
			});
			continue;
		}
		if (part.type !== "image") continue;
		const ref = imageRefOf(block);
		const url = allowImages && ref !== null ? await imageDataUrlOf(ref, porter) : null;
		if (url === null) {
			parts.push({
				type: "text",
				text: imagePlaceholderText(ref)
			});
			continue;
		}
		parts.push({
			type: "image_url",
			image_url: { url }
		});
	}
	if (parts.every((part) => part.type === "text")) return parts.map((part) => part.type === "text" ? part.text : "").join("\n");
	return parts;
}
async function toUpstreamMessages(options, porter) {
	const result = [];
	if (typeof options.system === "string" && options.system.length > 0) result.push({
		role: "system",
		content: options.system
	});
	for (const message of options.messages) {
		const raw = message;
		const role = raw.role;
		if (role === "system" || role === "developer") {
			const text = textOf(raw.content);
			if (text.length > 0) result.push({
				role: "system",
				content: text
			});
			continue;
		}
		if (role === "user") {
			const content = await contentOf(raw.content, porter, porter.allowImages);
			if (!(typeof content === "string" ? content.length === 0 : content.length === 0)) result.push({
				role: "user",
				content
			});
			continue;
		}
		if (role === "assistant") {
			const text = textOf(raw.content);
			const reasoning = reasoningOf(raw.content);
			const toolCalls = toolCallsOf(raw.content);
			if (text.length === 0 && reasoning.length === 0 && toolCalls.length === 0) continue;
			const entry = {
				role: "assistant",
				content: text
			};
			if (reasoning.length > 0) entry.reasoning_content = reasoning;
			if (toolCalls.length > 0) entry.tool_calls = toolCalls;
			result.push(entry);
			continue;
		}
		if (role === "tool") {
			const content = await contentOf(raw.content, porter, porter.allowToolImages);
			const sourceId = raw.source && typeof raw.source.callId === "string" ? raw.source.callId : "";
			const id = typeof raw.toolCallId === "string" && raw.toolCallId.length > 0 ? raw.toolCallId : sourceId;
			const payload = typeof content === "string" ? content.length > 0 ? content : "(no tool output)" : content;
			result.push({
				role: "tool",
				content: payload,
				tool_call_id: id
			});
			continue;
		}
	}
	return result;
}
function toUpstreamTools(tools) {
	if (!tools || tools.length === 0) return {};
	return {
		tools: tools.filter((tool) => typeof tool.name === "string" && tool.name.length > 0 && typeof tool.description === "string").map((tool) => ({
			type: "function",
			function: {
				name: tool.name,
				description: tool.description,
				parameters: tool.parameters
			}
		})),
		tool_choice: "auto"
	};
}
function parseWire(payload) {
	try {
		const parsed = JSON.parse(payload);
		return parsed && typeof parsed === "object" ? parsed : null;
	} catch {
		return null;
	}
}
function positive(value) {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}
function usageOf(raw) {
	const prompt = positive(raw.prompt_tokens);
	const completion = positive(raw.completion_tokens);
	const cached = positive(raw.prompt_tokens_details?.cached_tokens);
	const reasoning = positive(raw.completion_tokens_details?.reasoning_tokens);
	const total = positive(raw.total_tokens) || prompt + completion;
	const usage = {
		inputTokens: Math.max(0, prompt - cached),
		outputTokens: completion,
		totalTokens: total
	};
	if (cached > 0) usage.cacheReadTokens = cached;
	if (reasoning > 0) usage.reasoningTokens = reasoning;
	return usage;
}
function firstReasoning(delta) {
	for (const value of [
		delta.reasoning_content,
		delta.reasoning,
		delta.reasoning_text
	]) {
		if (typeof value === "string" && value.length > 0) return value;
		if (Array.isArray(value)) {
			const text = reasoningOf(value);
			if (text.length > 0) return text;
		}
	}
	return "";
}
/** 一次流式响应到 StreamChunk 的投影：按块类型分配互不冲突的 index，推理块先于正文块。 */
var ChunkProjector = class {
	nextIndex = 0;
	reasoningIndex = null;
	reasoningText = "";
	textIndex = null;
	textFinal = "";
	tools = /* @__PURE__ */ new Map();
	toolOrder = [];
	keyByWireIndex = /* @__PURE__ */ new Map();
	keyById = /* @__PURE__ */ new Map();
	maxWireIndex = -1;
	usage = null;
	finish = null;
	failure = null;
	sawToolCall = false;
	push(payload) {
		const out = [];
		if (payload.usage) this.usage = usageOf(payload.usage);
		if (payload.error && !this.failure) this.failure = {
			message: typeof payload.error.message === "string" ? payload.error.message : "DuMate 上游返回错误",
			code: typeof payload.error.code === "string" ? payload.error.code : "UPSTREAM_ERROR"
		};
		const choice = payload.choices?.[0];
		if (!choice) return out;
		if (typeof choice.finish_reason === "string" && this.finish === null) this.finish = choice.finish_reason;
		const delta = choice.delta ?? choice.message;
		if (!delta) return out;
		const reasoning = firstReasoning(delta);
		if (reasoning.length > 0) {
			if (this.reasoningIndex === null) {
				this.reasoningIndex = this.nextIndex++;
				out.push({
					type: "block-start",
					index: this.reasoningIndex,
					blockType: "reasoning"
				});
			}
			this.reasoningText += reasoning;
			out.push({
				type: "reasoning-delta",
				index: this.reasoningIndex,
				text: reasoning
			});
		}
		const content = textOf(delta.content);
		if (content.length > 0) {
			if (this.textIndex === null) {
				this.textIndex = this.nextIndex++;
				out.push({
					type: "block-start",
					index: this.textIndex,
					blockType: "text"
				});
			}
			this.textFinal += content;
			out.push({
				type: "text-delta",
				index: this.textIndex,
				text: content
			});
		}
		if (Array.isArray(delta.tool_calls)) for (let i = 0; i < delta.tool_calls.length; i++) {
			const call = delta.tool_calls[i];
			if (!call || typeof call !== "object") continue;
			const wireIndex = typeof call.index === "number" && Number.isInteger(call.index) && call.index >= 0 ? call.index : this.maxWireIndex + 1 + i;
			if (wireIndex > this.maxWireIndex) this.maxWireIndex = wireIndex;
			const callId = typeof call.id === "string" ? call.id : "";
			let key = this.keyByWireIndex.get(wireIndex);
			if (key === void 0 && callId.length > 0) key = this.keyById.get(callId);
			if (key === void 0) {
				key = "t" + this.toolOrder.length;
				const state = {
					index: this.nextIndex++,
					id: "",
					name: "",
					arguments: ""
				};
				this.tools.set(key, state);
				this.toolOrder.push(key);
				out.push({
					type: "block-start",
					index: state.index,
					blockType: "tool-call"
				});
			}
			this.keyByWireIndex.set(wireIndex, key);
			if (callId.length > 0) this.keyById.set(callId, key);
			const state = this.tools.get(key);
			if (callId.length > 0 && state.id.length === 0) state.id = callId;
			const name = call.function?.name;
			if (typeof name === "string" && name.length > 0 && state.name.length === 0) state.name = name;
			const argsDelta = typeof call.function?.arguments === "string" ? call.function.arguments : "";
			state.arguments += argsDelta;
			const id = state.id.length > 0 ? state.id : "call-" + state.index;
			out.push({
				type: "tool-call-delta",
				index: state.index,
				id: toolCallId(id),
				...state.name.length > 0 ? { name: state.name } : {},
				argumentsDelta: argsDelta
			});
			this.sawToolCall = true;
		}
		return out;
	}
	close(aborted) {
		const out = [];
		if (this.reasoningIndex !== null) out.push({
			type: "block-end",
			index: this.reasoningIndex,
			block: {
				type: "reasoning",
				text: this.reasoningText
			}
		});
		if (this.textIndex !== null) out.push({
			type: "block-end",
			index: this.textIndex,
			block: {
				type: "text",
				text: this.textFinal
			}
		});
		if (!aborted) for (const key of this.toolOrder) {
			const state = this.tools.get(key);
			out.push({
				type: "block-end",
				index: state.index,
				block: {
					type: "tool-call",
					id: toolCallId(state.id.length > 0 ? state.id : "call-" + state.index),
					name: state.name,
					arguments: state.arguments
				}
			});
		}
		out.push({
			type: "usage",
			usage: this.usage ?? {
				inputTokens: 0,
				outputTokens: 0
			}
		});
		out.push({
			type: "finish",
			reason: this.reason(aborted)
		});
		return out;
	}
	reason(aborted) {
		if (aborted) return {
			kind: "aborted",
			failure: {
				message: "DuMate 流式请求已取消",
				code: "ABORTED"
			}
		};
		if (this.failure) return {
			kind: "error",
			failure: this.failure
		};
		switch (this.finish) {
			case "tool_calls":
			case "function_call": return { kind: "tool-calls" };
			case "length": return { kind: "max-tokens" };
			case "content_filter":
			case "network_error": return {
				kind: "error",
				failure: {
					message: "DuMate 上游终止: " + this.finish,
					code: "UPSTREAM_FINISH"
				}
			};
			case "stop":
			case "end":
			case null: return this.sawToolCall ? { kind: "tool-calls" } : { kind: "stop" };
			default: return {
				kind: "error",
				failure: {
					message: "DuMate 未知 finish_reason: " + String(this.finish),
					code: "UPSTREAM_FINISH"
				}
			};
		}
	}
};
function* chunksFromEvent(event, projector) {
	const whole = event.trim();
	if (whole.startsWith("{")) {
		const parsed = parseWire(whole);
		if (parsed) {
			yield* projector.push(parsed);
			return;
		}
	}
	for (const line of event.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed.startsWith("data:")) continue;
		const payload = trimmed.slice(5).trim();
		if (payload.length === 0 || payload === "[DONE]") continue;
		const parsed = parseWire(payload);
		if (parsed) yield* projector.push(parsed);
	}
}
var DumateAdapter = class extends LlmAdapter {
	options;
	catalogConfigured = false;
	models = /* @__PURE__ */ new Map();
	/** 模型级限流冷却：key = accountId + "\n" + upstreamModel → { code, until }。 */
	rateLimits = /* @__PURE__ */ new Map();
	constructor(options = {}) {
		super();
		this.options = options;
	}
	/** 取该账号+模型当前的限流冷却；到期自动清除。 */
	rateLimitOf(accountId, model) {
		const key = String(accountId) + "\n" + model;
		const entry = this.rateLimits.get(key);
		if (entry === void 0) return void 0;
		const remaining = entry.until - Date.now();
		if (remaining <= 0) {
			this.rateLimits.delete(key);
			return void 0;
		}
		return { code: entry.code, remaining };
	}
	/** 记录一次 429 冷却：只存错误码与预计恢复时间，不存任何请求/响应内容。 */
	noteRateLimit(accountId, model, failure) {
		if (accountId === void 0 || typeof failure.providerRetryAfterMs !== "number" || !Number.isFinite(failure.providerRetryAfterMs) || failure.providerRetryAfterMs <= 0) return;
		this.rateLimits.set(String(accountId) + "\n" + model, {
			code: failure.code,
			until: Date.now() + failure.providerRetryAfterMs
		});
	}
	/** 当前仍有效的限流记录：只含模型、错误码与预计恢复时间，不含任何凭据或请求内容。 */
	rateLimitSnapshot() {
		const now = Date.now();
		const out = [];
		for (const [key, entry] of this.rateLimits) {
			if (entry.until <= now) {
				this.rateLimits.delete(key);
				continue;
			}
			const model = key.slice(key.indexOf("\n") + 1);
			out.push({
				model,
				code: entry.code,
				retryAfterMs: entry.until - now
			});
		}
		return out;
	}
	setCatalog(models) {
		this.catalogConfigured = true;
		this.models.clear();
		for (const model of models) this.models.set(model.id, model);
	}
	providerInfo(provider) {
		return {
			id: provider,
			name: PLUGIN_NAME
		};
	}
	/**
	* 请求时档位：会话里显式选的 effort（该通道真实存在的档位 id）优先，
	* 其次设置页持久化的档位，都会收敛到该通道真实存在的档位（mm 只有 L0）。
	*/
	levelChoiceOf(track, reasoningEffort) {
		if (autoLevelsOf(track).includes(reasoningEffort)) return reasoningEffort;
		return levelOf(this.options.autoLevels?.(), track);
	}
	async listModels(provider) {
		if (provider !== "dumate") return [];
		const enabled = this.options.enabledModelIds?.();
		return toDiscoveredModels([...this.models.values()], enabled).map((model) => ({
			provider,
			id: model.id,
			name: model.name,
			inputModalities: model.inputModalities
		}));
	}
	/**
	* 两个「自动」条目（dm-auto-model/text 与 /mm）都公布云端真实存在的推理档位：
	* Standard/Turbo/Ultra 三档（L1/L2 为会员档），默认取该通道在设置里保存的档位。
	* 通道本身选在模型层，不再混进推理等级行。
	*/
	async resolveModel(provider, model, _signal) {
		const track = autoTrackOfGroupId(model);
		const group = track === null ? null : autoGroupModels([...this.models.values()]).find((entry) => entry.id === model) ?? null;
		const known = this.models.get(model) ?? group;
		const context = known?.contextWindow ?? null;
		// 普通模型（如 qwen4-max）也要按自身 multimodalFlag 声明图片输入，
		// 不能只对自动 mm 通道放行；否则宿主会在粘贴图片时直接拦下。
		const modalities = known?.multimodalFlag === true ? ["text", "image"] : ["text"];
		const info = {
			provider,
			id: model,
			name: known?.name ?? model,
			inputModalities: modalities,
			...context !== null ? { context: { contextWindow: context } } : {},
			...known?.maxOutputTokens != null ? { defaultMaxTokens: known.maxOutputTokens } : {}
		};
		if (track === null) return info;
		const levels = autoLevelsOf(track);
		const current = levelOf(this.options.autoLevels?.(), track);
		return {
			...info,
			reasoning: {
				efforts: levels.map((level) => ({
					id: ReasoningEffortId(level),
					name: autoLevelName(track, level)
				})),
				defaultEffort: ReasoningEffortId(current)
			}
		};
	}
	async *stream(options) {
		const signal = options.signal;
		if (signal?.aborted) return;
		const track = autoTrackOfGroupId(options.model);
		const upstreamModel = track === null ? options.model : autoModelId(track, this.levelChoiceOf(track, options.reasoningEffort));
		if (this.catalogConfigured ? !this.models.has(upstreamModel) : upstreamModel !== "model-text") {
			yield* terminateWithFailure({
				message: "DuMate 云端模式不支持此模型",
				code: "INVALID_MODEL"
			});
			return;
		}
		let ticket = null;
		try {
			ticket = await this.options.cloudTicket?.() ?? null;
		} catch {
			ticket = null;
		}
		if (ticket !== null && "sessionExpired" in ticket) {
			yield* terminateWithFailure({
				message: "DuMate 登录状态已失效，请到「设置 → DuMate Pro」重新导入本机登录态后重试",
				code: "SESSION_EXPIRED"
			});
			return;
		}
		if (ticket === null) {
			yield* terminateWithFailure({
				message: "DuMate Pro 账号池里没有可用账号，请先在「设置 → DuMate Pro」导入本机登录态",
				code: "NOT_CONFIGURED"
			});
			return;
		}
		const cooldown = this.rateLimitOf(ticket.accountId, upstreamModel);
		if (cooldown !== void 0) {
			yield* terminateWithFailure({
				message: rateLimitMessage(429, cooldown.code, cooldown.remaining),
				code: cooldown.code,
				status: 429,
				providerRetryAfterMs: cooldown.remaining
			});
			return;
		}
		const fetchImpl = this.options.fetchImpl ?? fetch;
		// 网关部分模型后端（qwen4-max/glm 族）校验桌面客户端设备头：
		// 缺 X-Dumate-Prd-Source / X-Dumate-Device-Id → 400 required headers invalid；
		// device-id 服务端验真，读不到就不发、绝不编造（见 readDumateDeviceId 注释与 CHANGELOG）。
		const deviceId = readDumateDeviceId();
		const controller = new AbortController();
		const onAbort = () => controller.abort();
		signal?.addEventListener("abort", onAbort, { once: true });
		let response;
		try {
			response = await fetchImpl(new URL("chat/completions", "https://dumate-svc.baidu.com/gateway/apis/v1".endsWith("/") ? CLOUD_GATEWAY_BASE_URL : "https://dumate-svc.baidu.com/gateway/apis/v1/").toString(), {
				method: "POST",
				headers: {
					"content-type": "application/json",
					accept: "text/event-stream",
					Authorization: "Bearer " + ticket.token,
					"X-Dumate-Client-Type": "web",
					"X-Dumate-Account-Id": "global",
					"X-Dumate-Prd-Source": "personal",
					...deviceId === "" ? {} : { "X-Dumate-Device-Id": deviceId }
				},
				body: JSON.stringify({
					model: upstreamModel,
					messages: await toUpstreamMessages(options, {
						allowImages: this.models.get(upstreamModel)?.multimodalFlag === true,
						allowToolImages: toolImagesOf(this.models.get(upstreamModel)),
						attachments: this.options.attachments?.(),
						signal
					}),
					...toUpstreamTools(options.tools),
					stream: true,
					stream_options: { include_usage: true },
					...options.maxTokens === void 0 ? {} : { max_tokens: options.maxTokens },
					...options.temperature === void 0 ? {} : { temperature: options.temperature },
					...options.stop === void 0 ? {} : { stop: options.stop }
				}),
				redirect: "error",
				signal: controller.signal
			});
		} catch (error) {
			signal?.removeEventListener("abort", onAbort);
			if (signal?.aborted) yield* terminateWithFailure({
				message: "DuMate 流式请求已取消",
				code: "ABORTED"
			});
			else yield* terminateWithFailure({
				message: "无法连接 DuMate 云端网关（" + (error instanceof Error ? error.message : String(error)) + "）",
				code: "TRANSPORT_ERROR"
			});
			return;
		}
		if (!response.ok || !response.body) {
			signal?.removeEventListener("abort", onAbort);
			// 修复：必须在 cancel 之前读出响应体。原先直接 cancel，
			// failureFromResponse 里的 response.text() 读到空，导致上游真实错误
			// （如 data_inspection_failed）被吞掉，界面只剩通用 HTTP_400。
			let errorBody = "";
			try {
				errorBody = await response.clone().text();
			} catch {}
			await response.body?.cancel().catch(() => {});
			if (response.status === 401) {
				this.options.invalidateAccount?.(ticket.accountId);
				yield* terminateWithFailure({
					message: "模型 token 已过期或无效，请重新添加或刷新该账号 Cookie",
					code: "WEB_TOKEN_INVALID",
					status: 401
				});
				return;
			}
			const failure = await failureFromResponse(response.status, response, errorBody);
			if (response.status === 429) this.noteRateLimit(ticket.accountId, upstreamModel, failure);
			yield* terminateWithFailure(failure);
			return;
		}
		const reader = response.body.getReader();
		const decoder = new TextDecoder();
		const projector = new ChunkProjector();
		let buffer = "";
		let aborted = false;
		try {
			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				if (signal?.aborted) {
					aborted = true;
					break;
				}
				buffer += decoder.decode(value, { stream: true });
				const events = buffer.split(/\r?\n\r?\n/);
				buffer = events.pop() ?? "";
				for (const event of events) {
					for (const chunk of chunksFromEvent(event, projector)) yield chunk;
					if (signal?.aborted) {
						aborted = true;
						break;
					}
				}
				if (aborted) break;
			}
			if (!aborted && buffer.trim().length > 0) for (const chunk of chunksFromEvent(buffer, projector)) yield chunk;
			for (const chunk of projector.close(aborted)) yield chunk;
		} catch {
			yield* terminateWithFailure(signal?.aborted ? {
				message: "请求已取消",
				code: "ABORTED"
			} : {
				message: "DuMate 云端流式连接中断",
				code: "CLOUD_STREAM_ERROR"
			});
		} finally {
			signal?.removeEventListener("abort", onAbort);
			reader.releaseLock();
		}
	}
};
/** 从上游错误响应体尽力提取可读信息与机器码；不泄漏 URL / 头值 / Key，失败时退化为类别化默认。 */
function formatWait(ms) {
	const seconds = Math.max(1, Math.ceil(ms / 1e3));
	if (seconds < 60) return seconds + " 秒";
	const minutes = Math.ceil(seconds / 60);
	if (minutes < 60) return minutes + " 分钟";
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return rest === 0 ? hours + " 小时" : hours + " 小时 " + rest + " 分钟";
}
/** 429 文案：只含 HTTP 状态、上游错误码与预计恢复时间（来源说明见 CHANGELOG）。 */
function rateLimitMessage(status, code, waitMs) {
	const reason = code !== "HTTP_" + String(status) ? " " + code : "";
	const wait = typeof waitMs === "number" && Number.isFinite(waitMs) && waitMs > 0 ? "，预计约 " + formatWait(waitMs) + "后恢复" : "";
	return "HTTP " + String(status) + reason + wait;
}
async function failureFromResponse(status, response, preReadBody) {
	const headers = response.headers;
	let providerRetryAfterMs;
	const guardMs = headers?.get("Guard-Retry-After-Ms");
	if (guardMs !== null && guardMs !== void 0) {
		const value = Number(guardMs);
		if (Number.isFinite(value) && value > 0) providerRetryAfterMs = Math.floor(value);
	}
	if (providerRetryAfterMs === void 0) {
		const retryAfter = headers?.get("Retry-After");
		if (retryAfter) {
			const seconds = Number(retryAfter);
			if (Number.isFinite(seconds) && seconds > 0) providerRetryAfterMs = Math.floor(seconds * 1e3);
		}
	}
	let message = "DuMate 云端返回 HTTP " + String(status);
	let code = "HTTP_" + String(status);
	try {
		// 优先用调用方在 cancel 前预读的 body；没有再尝试直接读（兼容其它调用点）。
		const raw = typeof preReadBody === "string" ? preReadBody : await response.text();
		const parsed = JSON.parse(raw.slice(0, 8192));
		const err = parsed && typeof parsed === "object" ? parsed.error : void 0;
		if (err && typeof err === "object") {
			if (typeof err.message === "string" && err.message.length > 0) message = err.message;
			if (typeof err.code === "string" && err.code.length > 0) code = err.code;
			// 上游 message 里可能再嵌一层 JSON（网关转发的后端错误），如
			// data_inspection_failed（内容审核）。取出内层 code/message 直接展示。
			if (typeof err.message === "string") {
				const nestedMatch = err.message.match(/data:\s*(\{[\s\S]*\})\s*$/);
				if (nestedMatch) {
					try {
						const nested = JSON.parse(nestedMatch[1]);
						const inner = nested && nested.error;
						if (inner && typeof inner === "object") {
							if (typeof inner.code === "string" && inner.code.length > 0) code = inner.code;
							if (typeof inner.message === "string" && inner.message.length > 0) message = inner.message;
						}
					} catch {}
				}
			}
		}
	} catch {}
	// 内容审核归类和文案：让宿主停止无意义重试，用户也能看懂。
	if (code === "data_inspection_failed") {
		message = "DuMate 输入内容未通过上游审核（data_inspection_failed）：请删掉触发审核的历史内容（如大段外部网页/抓取结果）或新开会话再试；反复触发可能导致账号受限。";
	}
	if (status === 429) message = rateLimitMessage(status, code, providerRetryAfterMs);
	return {
		message,
		code,
		status,
		...providerRetryAfterMs === void 0 ? {} : { providerRetryAfterMs }
	};
}
/** 单一终止 chunk：让宿主走 error / aborted 分支，而不是把错误当助手正文。 */
async function* terminateWithFailure(failure) {
	yield {
		type: "finish",
		reason: failure.code === "ABORTED" ? {
			kind: "aborted",
			failure
		} : {
			kind: "error",
			failure
		}
	};
}
//#endregion
//#region src/connection.ts
/**
* 参考了谁：无第三方参考实现
* 参考了什么：无
* 改动了什么：本项目自行定义连接表单的回环地址归一化与白名单，宿主路由护栏与 CONNECT_ROUTE 共享同一份常量，
*             避免 baseUrl 在写入 process.env 前后出现可被用于非本机请求的形态；Inapp Key 不进入本模块。
*/
const LOOPBACK_HOSTS = /* @__PURE__ */ new Set([
	"127.0.0.1",
	"localhost",
	"::1",
	"[::1]"
]);
const MAX_COOKIE_LENGTH = 65536;
/** 账号轮询间隔：只认下拉档位里的非负整数，其余一律拒绝。 */
function normaliseAccountRefresh(raw) {
	if (typeof raw !== "number" || !Number.isInteger(raw)) return void 0;
	return ACCOUNT_REFRESH_OPTIONS.includes(raw) ? raw : void 0;
}
/**
* 「自动」档位白名单：每个通道的 level 都必须合法，任何一项非法整体忽略；
* 合法项再收敛到该通道真实存在的档位（mm 只有 L0，旧值的 mm.L1/L2 落到 mm.L0）。
*/
function normaliseAutoLevels(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return void 0;
	const rec = raw;
	for (const track of AUTO_MODEL_TRACKS) if (!AUTO_MODEL_LEVELS.includes(rec[track])) return void 0;
	return levelsOf(rec);
}
/** 兼容 0.3.x 的 {track, level} 形态：映射成该通道记档位、另一通道用默认档。 */
function autoLevelsOfLegacy(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return void 0;
	const rec = raw;
	const track = rec.track;
	const level = rec.level;
	if (!AUTO_MODEL_TRACKS.includes(track)) return void 0;
	if (!AUTO_MODEL_LEVELS.includes(level)) return void 0;
	return levelsOf({
		...DEFAULT_AUTO_LEVELS,
		[track]: level
	});
}
/** 布尔开关白名单解析：只认 true/false，其余一律忽略（保持缺省关闭）。 */
function normaliseBoolean(raw) {
	return typeof raw === "boolean" ? raw : void 0;
}
/** 账号池里的 Cookie 白名单：只认 1..65536 字符的 string（trim 后非空），必须含 BDUSS，其余忽略。 */
function normaliseAccountCookie(raw) {
	if (typeof raw !== "string") return void 0;
	const value = raw.trim();
	if (value.length === 0 || value.length > MAX_COOKIE_LENGTH) return void 0;
	if (!/BDUSS=/.test(value)) return void 0;
	return value;
}
function normaliseAccountId(raw) {
	if (typeof raw !== "string") return void 0;
	const value = raw.trim();
	return /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(value) ? value : void 0;
}
function positiveIntOrNull(raw) {
	if (raw === null || raw === void 0) return raw;
	return typeof raw === "number" && Number.isFinite(raw) ? raw : void 0;
}
/** 账号池闭合校验：逐条校验、按 BDUSS 尾 6 位去重，超限或出现坏条目则整体丢弃。 */
function normaliseAccounts(raw) {
	if (!Array.isArray(raw) || raw.length === 0 || raw.length > 50) return void 0;
	const seen = /* @__PURE__ */ new Set();
	const out = [];
	for (const item of raw) {
		if (!item || typeof item !== "object" || Array.isArray(item)) continue;
		const rec = item;
		const id = normaliseAccountId(rec.id);
		const cookie = normaliseAccountCookie(rec.cookie);
		const enabled = normaliseBoolean(rec.enabled);
		const createdAt = typeof rec.createdAt === "number" && Number.isFinite(rec.createdAt) ? rec.createdAt : void 0;
		if (id === void 0 || cookie === void 0 || enabled === void 0 || createdAt === void 0) continue;
		const tail = bdussTail(cookie);
		if (seen.has(tail)) continue;
		seen.add(tail);
		const uid = typeof rec.uid === "string" ? rec.uid.slice(0, 64) : void 0;
		const nickname = typeof rec.nickname === "string" ? rec.nickname.slice(0, 64) : void 0;
		const lastUsedAt = positiveIntOrNull(rec.lastUsedAt);
		if (lastUsedAt === void 0) return void 0;
		const lastError = typeof rec.lastError === "string" ? rec.lastError.slice(0, 128) : null;
		out.push({
			id,
			cookie,
			enabled,
			createdAt,
			...rec.consoleCookieVerified === true ? { consoleCookieVerified: true } : {},
			...rec.autoCheckIn === true ? { autoCheckIn: true } : {},
			...rec.autoDraw === true ? { autoDraw: true } : {},
			...uid !== void 0 ? { uid } : {},
			...nickname !== void 0 ? { nickname } : {},
			lastUsedAt: lastUsedAt ?? null,
			lastError
		});
	}
	return out;
}
function bdussTail(cookie) {
	const match = /(?:^|;\s*)BDUSS=([^;]+)/.exec(cookie);
	if (!match) return "";
	const value = match[1].trim();
	return value.length > 6 ? value.slice(-6) : value;
}
/* ---- auto-capture: decrypt the local DuMate desktop login state ---------- */
/*
 * 致谢：解密排布与过滤清单直译自 walingo-ai-hub/adapters/dumate.go
 *   （E:\AI-HUB\01_源码_walingo-ai-hub，MIT）。原算法来自 dumate2api。
 * auth.json 的 cookies / accountProfiles[].encryptedCookies 都是
 *   [12B iv][16B tag][ciphertext]，AES-256-GCM，tag 前置；密钥是同目录
 *   .cookie-key（32 字节）。这里只在本机读取，不上传、不外发。
 */
const DUMATE_LOCAL_SKIP_DOMAINS = new Set([
	".hm.baidu.com", "hao123.com", ".hao123.com",
	"yoojia.com", ".yoojia.com", "xlab.baidu.com",
]);
function dumateLocalDir() {
	return join(process.env.APPDATA || join(homedir(), "AppData", "Roaming"), "qianfan-desktop-app");
}
/**
 * 读取桌面端真实设备标识（形如 `1|windows.<64位hex>`）。
 * 来源：Qianfan 桌面端数据目录 `qianfan_desk_xdg/data/sts/device_id.json` 的 `device_id` 字段。
 * 网关会对该值验真：编造或缺失都会得到 400 required headers invalid，因此读不到就返回空串、不发送。
 * 依据：R227BOUT/magpie-dumate issue #13 / PR #17 的二分实测（缺 X-Dumate-Device-Id 或
 * X-Dumate-Prd-Source: personal → 400；编造 device-id 同样 400）。
 */
function readDumateDeviceId() {
	try {
		const file = join(dumateLocalDir(), "qianfan_desk_xdg", "data", "sts", "device_id.json");
		const parsed = JSON.parse(readFileSync(file, "utf8"));
		const id = parsed && typeof parsed.device_id === "string" ? parsed.device_id.trim() : "";
		return /^1\|[a-z]+\./i.test(id) ? id : "";
	} catch {
		return "";
	}
}
/**
 * 读取本机 DuMate 桌面端当前版本（app.json），用于签到/抽奖活动的 client-version 校验。
 * 实测（2026-12-22）：不带版本头或旧版本（1.0.92）调用 loginBonus 会返回
 * code 410105「您当前版本无法参加此活动，请更新成最新版本」；读本机 1.0.102 后签到成功。
 * 读不到时回退到已知可用版本，不发送编造的随机版本。
 */
function readDumateClientVersion() {
	const fallback = "1.0.102.652";
	try {
		const file = join(dumateLocalDir(), "app.json");
		const parsed = JSON.parse(readFileSync(file, "utf8"));
		const candidates = [
			...(Array.isArray(parsed?.pendingLaunchReports) ? parsed.pendingLaunchReports.map((report) => report?.version) : []),
			parsed?.fileAssociationSyncVersion
		];
		const valid = candidates
			.filter((candidate) => typeof candidate === "string" && /^\d+(?:\.\d+){1,3}$/.test(candidate.trim()))
			.map((candidate) => candidate.trim());
		if (valid.length > 0) {
			const parts = (value) => value.split(".").map(Number);
			valid.sort((a, b) => {
				const av = parts(a), bv = parts(b);
				for (let i = 0; i < Math.max(av.length, bv.length); i += 1) {
					const delta = (av[i] ?? 0) - (bv[i] ?? 0);
					if (delta !== 0) return delta > 0 ? -1 : 1;
				}
				return 0;
			});
			return valid[0];
		}
	} catch {}
	return fallback;
}
function dumateDesktopUA(version) {
	return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) qianfan-desktop-app/${version} Chrome/150.0.7871.114 Electron/43.1.1 Safari/537.36`;
}
function decryptDumateCookieLocal(encB64, key) {
	const raw = Buffer.from(encB64, "base64");
	if (raw.length < 12 + 16 + 1) return void 0;
	const iv = raw.subarray(0, 12);
	const tag = raw.subarray(12, 28);
	const ct = raw.subarray(28);
	const gcm = createDecipheriv("aes-256-gcm", key, iv);
	gcm.setAuthTag(tag);
	let plain;
	try {
		plain = Buffer.concat([gcm.update(ct), gcm.final()]).toString("utf8");
	} catch {
		return void 0;
	}
	let cookies;
	try {
		cookies = JSON.parse(plain);
	} catch {
		return void 0;
	}
	if (!Array.isArray(cookies) || cookies.length === 0) return void 0;
	const parts = [];
	for (const c of cookies) {
		if (c && c.name && !DUMATE_LOCAL_SKIP_DOMAINS.has(c.domain)) parts.push(c.name + "=" + c.value);
	}
	return parts.length > 0 ? parts.join("; ") : void 0;
}
/** 从本机 DuMate 客户端解出全部账号 cookie：[{cookie, name}]，失败返回 []。 */
function readLocalDuMateAccounts() {
	const dir = dumateLocalDir();
	let authRaw, key;
	try {
		authRaw = readFileSync(join(dir, "auth.json"), "utf8");
		key = readFileSync(join(dir, ".cookie-key"));
	} catch {
		return [];
	}
	if (key.length !== 32) return [];
	let auth;
	try {
		auth = JSON.parse(authRaw);
	} catch {
		return [];
	}
	const out = [];
	for (const p of auth.accountProfiles ?? []) {
		if (!p.encryptedCookies) continue;
		const cookie = decryptDumateCookieLocal(p.encryptedCookies, key);
		if (cookie) out.push({ cookie, name: p.displayName ?? "" });
	}
	if (out.length === 0 && auth.cookies) {
		const cookie = decryptDumateCookieLocal(auth.cookies, key);
		if (cookie) {
			let name = "";
			for (const p of auth.accountProfiles ?? []) {
				if (p.profileId === auth.activeProfileId) { name = p.displayName ?? ""; break; }
			}
			out.push({ cookie, name });
		}
	}
	return out;
}
/** 调度模式白名单：只认 manual/auto。 */
function normaliseScheduleMode(raw) {
	return raw === "manual" || raw === "auto" ? raw : void 0;
}
/** 缓存目录只要有一项 id/name 不合法就整体丢弃，防止整个 provider 被宿主判 INVALID_CATALOG；重复 id 只跳过。 */
function normaliseCachedModels(raw) {
	if (!Array.isArray(raw) || raw.length === 0 || raw.length > 200) return void 0;
	const seen = /* @__PURE__ */ new Set();
	const out = [];
	for (const item of raw) {
		if (!item || typeof item !== "object" || Array.isArray(item)) return void 0;
		const rec = item;
		if (typeof rec.id !== "string" || rec.id.length === 0 || typeof rec.name !== "string" || rec.name.length === 0) return void 0;
		if (seen.has(rec.id)) continue;
		seen.add(rec.id);
		out.push(rec);
	}
	return out.length > 0 ? out : void 0;
}
/** 闭合白名单：只认已声明且形态合法的字段；其余字段一律不持久化。 */
function normaliseSettings(raw) {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const record = raw;
	const out = {};
	const ids = record[ENABLED_MODEL_IDS_FIELD];
	if (Array.isArray(ids) && ids.every((entry) => typeof entry === "string")) out.enabledModelIds = ids;
	const budgets = normaliseContextBudgets(record[CONTEXT_BUDGETS_FIELD]);
	if (Object.keys(budgets).length > 0) out.contextBudgets = budgets;
	if (normaliseCachedModels(record["cachedModels"]) !== void 0) {
		out.enabledModelIds = out.enabledModelIds ?? [];
		out.contextBudgets = out.contextBudgets ?? {};
	}
	const refresh = normaliseAccountRefresh(record[ACCOUNT_REFRESH_FIELD]);
	if (refresh !== void 0) out.accountRefreshSeconds = refresh;
	const accounts = normaliseAccounts(record[ACCOUNTS_FIELD]);
	if (accounts !== void 0) out.accounts = accounts;
	const schedule = normaliseScheduleMode(record[SCHEDULE_MODE_FIELD]);
	if (schedule !== void 0) out.scheduleMode = schedule;
	const active = normaliseAccountId(record[ACTIVE_ACCOUNT_ID_FIELD]);
	if (active !== void 0) out.activeAccountId = active;
	const auto = normaliseAutoLevels(record["autoLevels"]) ?? autoLevelsOfLegacy(record["autoLevels"]) ?? normaliseAutoLevels(record["autoModel"]) ?? autoLevelsOfLegacy(record["autoModel"]);
	if (auto !== void 0) out.autoLevels = auto;
	return out;
}
function settingsFilePath() {
	return join(homedir(), ".dsh", "dsh-connect-dumate-pro.settings.json");
}
/** 读损坏或不存在的文件都按「未配置」处理，不让插件启动失败。 */
function readStoredSettings(path = settingsFilePath()) {
	let text;
	try {
		text = readFileSync(path, "utf8");
	} catch {
		return {};
	}
	try {
		return normaliseSettings(JSON.parse(text));
	} catch {
		return {};
	}
}
function commit(settings, path) {
	mkdirSync(dirname(path), { recursive: true });
	const temporary = path + ".tmp-" + String(process.pid) + "-" + Math.random().toString(36).slice(2);
	writeFileSync(temporary, JSON.stringify(normaliseSettings(settings), null, 2), "utf8");
	try {
		chmodSync(temporary, 384);
	} catch {}
	renameSync(temporary, path);
	return readStoredSettings(path);
}
/** 局部合并写入：保存启用清单/预算或连接配置时，不擦掉磁盘上的其它字段。 */
function patchStoredSettings(patch, path = settingsFilePath()) {
	return commit({
		...readStoredSettings(path),
		...patch
	}, path);
}
//#endregion
//#region src/web-session.ts
/** DuMate Web 端主域：www.dumate.cn 已 301 到该域，旧域部分接口只回空 body，故不再作为首选。 */
const WEB_HOST = "https://dumate.baidu.com";
/** 换票/用户信息的主机顺序：主域优先，console 作为容灾。 */
const WEB_HOSTS = [WEB_HOST, "https://console.bce.baidu.com"];
const TOKEN_PATH = "/api/dumate/app/token/get";
const USER_PATH = "/api/dumate/user/info";
const REFRESH_SKEW_MS = 300 * 1e3;
const TIMEOUT_MS = 15e3;
const FALLBACK_TTL_MS = 3e3 * 1e3;
function okResultOf(body) {
	if (!body || typeof body !== "object" || Array.isArray(body)) return void 0;
	const result = body["result"];
	if (!result || typeof result !== "object" || Array.isArray(result)) return void 0;
	return result;
}
async function fetchWithCookie(fetchImpl, host, path, cookie) {
	try {
		return await fetchImpl(host + path, {
			method: "GET",
			redirect: "error",
			cache: "no-store",
			headers: {
				accept: "application/json",
				cookie
			},
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
	} catch {
		return;
	}
}
/** 从 token/get 响应解析 {token,expired_at}；格式非法返回 undefined。 */
function parseTokenResult(body) {
	const result = okResultOf(body);
	if (result === void 0) return void 0;
	const token = result["token"];
	const expiredAt = result["expired_at"];
	if (typeof token !== "string" || token.length === 0) return void 0;
	const parsed = typeof expiredAt === "number" && Number.isFinite(expiredAt) ? expiredAt : typeof expiredAt === "string" && expiredAt.trim() !== "" ? Date.parse(expiredAt) : NaN;
	const fallback = Date.now() + FALLBACK_TTL_MS;
	return {
		token,
		expiresAt: Number.isFinite(parsed) && parsed > Date.now() ? parsed : fallback
	};
}
/** 创建云端账号池 token 管理器：按账号 id 缓存，双域换票，公开投影不含 Cookie。 */
function createCloudTokenPool(fetchImpl = fetch) {
	const runtimes = /* @__PURE__ */ new Map();
	const runtimeOf = (id) => {
		const existing = runtimes.get(id);
		if (existing) return existing;
		const created = {
			cached: null,
			inflight: null
		};
		runtimes.set(id, created);
		return created;
	};
	const exchange = async (account, runtime) => {
		let last;
		let expired = false;
		for (const host of WEB_HOSTS) {
			const response = await fetchWithCookie(fetchImpl, host, TOKEN_PATH, account.cookie);
			if (response === void 0) continue;
			if (!response.ok) {
				last = response;
				await response.body?.cancel().catch(() => {});
				if (response.status === 401 || response.status === 403) {
					expired = true;
					continue;
				}
				continue;
			}
			let parsed;
			try {
				parsed = parseTokenResult(await response.json());
			} catch {
				parsed = void 0;
			}
			if (parsed !== void 0) {
				if (runtimes.get(account.id) !== runtime) return { kind: "unavailable" };
				runtime.cached = parsed;
				return {
					kind: "ok",
					token: parsed.token
				};
			}
			last = response;
		}
		await last?.body?.cancel().catch(() => {});
		return { kind: expired ? "session-expired" : "unavailable" };
	};
	return {
		async exchangeToken(account) {
			const runtime = runtimeOf(account.id);
			if (runtime.cached !== null && runtime.cached.expiresAt - Date.now() > REFRESH_SKEW_MS) return {
				kind: "ok",
				token: runtime.cached.token
			};
			if (runtime.inflight !== null) return runtime.inflight;
			const pending = exchange(account, runtime).finally(() => {
				runtime.inflight = null;
			});
			runtime.inflight = pending;
			const result = await pending;
			if (result.kind !== "ok") runtime.cached = null;
			return result;
		},
		async getTokenForAccount(account) {
			const result = await this.exchangeToken(account);
			return result.kind === "ok" ? result.token : void 0;
		},
		invalidate(id) {
			runtimes.delete(id);
		},
		async readUserInfo(account) {
			for (const host of WEB_HOSTS) {
				const response = await fetchWithCookie(fetchImpl, host, USER_PATH, account.cookie);
				if (response === void 0) continue;
				if (!response.ok) {
					await response.body?.cancel().catch(() => {});
					continue;
				}
				let body;
				try {
					body = await response.json();
				} catch {
					continue;
				}
				const result = okResultOf(body);
				if (result === void 0) continue;
				const uid = result["uid"] ?? result["userId"];
				const nickname = result["nickname"] ?? result["displayName"] ?? result["name"];
				if (typeof uid !== "string" && typeof uid !== "number") continue;
				const nicknameText = typeof nickname === "string" && nickname.trim() !== "" ? nickname.trim() : "<nickname>";
				return {
					uid: String(uid),
					nickname: nicknameText.slice(0, 64)
				};
			}
		},
		toPublic(account, activeId) {
			return {
				id: account.id,
				enabled: account.enabled,
				...account.autoCheckIn === true ? { autoCheckIn: true } : {},
				...account.autoDraw === true ? { autoDraw: true } : {},
				uid: account.uid ?? "<uid>",
				nickname: account.nickname ?? "<nickname>",
				lastUsedAt: account.lastUsedAt ?? null,
				lastError: account.lastError ?? null,
				active: account.id === activeId,
				configured: account.uid !== void 0 || account.nickname !== void 0
			};
		}
	};
}
//#endregion
//#region src/points-api.ts
/**
* 参考了谁：dumate2api（MIT, Copyright (c) 2026 dumate2api contributors）
* 参考了什么：db5c434 的 src/dumate-web.js 中积分余额/流水/签到接口路径与请求头口径；字段按 DuMate 官方客户端映射
* 改动了什么：仅实现余额与近 30 日流水的只读查询、逐账号签到；抽奖协议沿用本项目历史提交 32143c2:src/console-upstream.ts 的
*             console.bce.baidu.com growth-plan/draw，先查剩余次数再抽、写占位防重复、北京时间每天一次；不打包上游源码，Cookie 不回显，错误折叠为固定文案；
*             余额/流水按 pointsHosts 顺序换域重试（旧域 www.dumate.cn 对部分积分接口只回空 body）
*/
const consoleOrigin = "https://console.bce.baidu.com";
const checkInBase = "https://console.bce.baidu.com/api/dumate/points/";
/**
* 余额/流水的主机顺序：Web 主域优先，console 兜底。
* 旧域 www.dumate.cn 对 quota_overview / records/usage 只回 200 + 空 body，
* 因此任一主机拿不到可解析载荷就换下一个，而不是把空响应当成余额为零。
*/
const pointsHosts = [WEB_HOST, consoleOrigin];
function object$1(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function numeric(value) {
	if (typeof value !== "number" && !(typeof value === "string" && value.trim() !== "")) return null;
	const n = Number(value);
	return Number.isFinite(n) ? n : null;
}
async function payload(response) {
	if (!response.ok) throw new Error("bad status");
	const body = object$1(await response.json());
	if (body?.code !== 0 || body.success === false) throw new Error("bad body");
	const inner = object$1(body.result);
	if (!inner || !("code" in inner || "success" in inner || "result" in inner)) return body.result;
	if ((inner.code === void 0 || inner.code === 0) && inner.success !== false) return inner.result;
	throw new Error("bad inner result");
}
async function request(account, path, method = "GET") {
	for (const host of pointsHosts) try {
		return await payload(await fetch(host + "/api/dumate/points/" + path, {
			method,
			redirect: "error",
			cache: "no-store",
			signal: AbortSignal.timeout(8e3),
			headers: {
				cookie: account.cookie,
				accept: "application/json",
				origin: host,
				referer: host + "/app",
				"x-dumate-client-type": "web"
			}
		}));
	} catch {}
	throw new Error("积分接口请求失败");
}
function csrfToken(account) {
	const match = /(?:^|;\s*)bce-user-info=(?:"([^"\r\n]*)"|([^;\r\n]*))/.exec(account.cookie);
	return (match?.[1] ?? match?.[2]) || void 0;
}
/** 抽奖走 console.bce.baidu.com；桌面端 auth.json 的 Cookie 也可能已经带齐 console 会话。
 * 不能只看 consoleCookieVerified（它只在走浏览器登录时写入），否则自动抓取的账号永远被挡在抽奖外。 */
function cookieHasConsoleSession(cookie) {
	return typeof cookie === "string" && /(?:^|;\s*)BDUSS=/.test(cookie) && /(?:^|;\s*)bce-long-term-sessionid=/.test(cookie);
}
function accountHasConsoleSession(account) {
	return account?.consoleCookieVerified === true || cookieHasConsoleSession(account?.cookie);
}
async function checkInRequest(account, path, method = "GET") {
	try {
		const token = csrfToken(account);
		const version = readDumateClientVersion();
		return await payload(await fetch(checkInBase + path, {
			method,
			redirect: "error",
			cache: "no-store",
			signal: AbortSignal.timeout(8e3),
			headers: {
				cookie: account.cookie,
				accept: "application/json",
				"content-type": "application/json",
				origin: consoleOrigin,
				referer: "https://console.bce.baidu.com/",
				"x-requested-with": "XMLHttpRequest",
				"dumate-version": version,
				"x-dumate-client-type": "desktop",
				"x-dumate-channel": "default",
				"user-agent": dumateDesktopUA(version),
				...token ? {
					csrftoken: token,
					"x-csrftoken": token
				} : {}
			}
		}));
	} catch {}
	throw new Error("积分接口请求失败");
}
function rows(raw, usage) {
	const wrapper = object$1(raw);
	const list = wrapper?.list;
	if (!Array.isArray(list)) return null;
	const result = [];
	for (const item of list) {
		const row = object$1(item);
		const seconds = numeric(row?.createdAt), amount = numeric(row?.pointsChange), expires = numeric(row?.expiredAt);
		const description = usage ? row?.skillAPICode ? "技能使用" : "模型调用" : row?.changeType;
		if (seconds === null || amount === null || typeof description !== "string" || !description) return null;
		const date = /* @__PURE__ */ new Date(seconds * 1e3);
		if (!Number.isFinite(date.getTime())) return null;
		const expiry = expires !== null && expires > 0 ? /* @__PURE__ */ new Date(expires * 1e3) : null;
		if (expiry !== null && !Number.isFinite(expiry.getTime())) return null;
		result.push({
			time: date.toISOString(),
			description,
			amount,
			kind: usage ? "usage" : "charge",
			expiresAt: expiry?.toISOString() ?? null
		});
	}
	if (wrapper && typeof wrapper.total === "number" && Number.isFinite(wrapper.total)) result.total = wrapper.total;
	return result;
}
function dayBoundary(value, endOfDay) {
	if (value === void 0 || value === "") return void 0;
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!match) return void 0;
	const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0);
	return Number.isFinite(date.getTime()) ? date.getTime() : void 0;
}
function pageNumber(value, fallback) {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 && value <= 1e4 ? value : fallback;
}
function expirySeconds(value) {
	const number = numeric(value);
	if (number !== null) return number > 0xe8d4a51000 ? number / 1e3 : number;
	if (typeof value === "string" && value.trim() !== "") {
		const parsed = Date.parse(value);
		if (Number.isFinite(parsed)) return parsed / 1e3;
	}
	return null;
}
function quotaRows(result) {
	const rows = [];
	for (const source of [result.subscription, result.incremental]) if (Array.isArray(source)) for (const item of source) {
		const row = object$1(item);
		if (row !== void 0) rows.push(row);
	}
	else {
		const row = object$1(source);
		if (row !== void 0) rows.push(row);
	}
	return rows;
}
/** 取最近到期日，把同一到期日的剩余积分累加后四舍五入；取整后没有正余额时返回 null。 */
function expiringFromQuota(raw) {
	const result = object$1(raw);
	if (result === void 0) return null;
	const packages = [];
	for (const row of quotaRows(result)) {
		if (row.status !== void 0 && row.status !== "active") continue;
		const expires = expirySeconds(row.expireDate ?? row.pointsExpireDate);
		const total = numeric(row.totalPoints);
		const used = numeric(row.usedPoints);
		if (expires === null || total === null || used === null) continue;
		packages.push({
			expires,
			remaining: Math.max(0, total - used)
		});
	}
	if (packages.length === 0) return null;
	const nearest = Math.min(...packages.map((entry) => entry.expires));
	const amount = roundPoints(packages.filter((entry) => entry.expires === nearest).reduce((sum, entry) => sum + entry.remaining, 0));
	if (amount <= 0) return null;
	return {
		amount,
		expiresAt: (/* @__PURE__ */ new Date(nearest * 1e3)).toISOString()
	};
}
async function readPointsSummary(account) {
	const result = object$1(await request(account, `quota_overview?timezone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}&clientType=desktop&ignoreLoginBonus=true`));
	const total = numeric(result?.totalPoints);
	const used = numeric(result?.usedPoints);
	if (result === void 0 || total === null || used === null) throw new Error("积分接口请求失败");
	return {
		balance: roundPoints(total - used),
		expiring: expiringFromQuota(result)
	};
}
async function readPoints(account, queryInput = {}) {
	const now = /* @__PURE__ */ new Date();
	const start = dayBoundary(queryInput.from, false) ?? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29).getTime();
	const end = dayBoundary(queryInput.to, true) ?? new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
	const page = pageNumber(queryInput.page, 1);
	const limit = Math.min(pageNumber(queryInput.limit, 20), 100);
	const query = new URLSearchParams({
		startAt: String(Math.floor(start / 1e3)),
		endAt: String(Math.floor(end / 1e3)),
		page: String(page),
		limit: String(limit)
	});
	const [summary, charge, usage] = await Promise.all([
		readPointsSummary(account).catch(() => null),
		request(account, `records/charge?${query}`).catch(() => null),
		request(account, `records/usage?${query}`).catch(() => null)
	]);
	const charges = rows(charge, false), usages = rows(usage, true);
	const count = (Array.isArray(charges) ? charges.total ?? charges.length : null) ?? (Array.isArray(usages) ? usages.total ?? usages.length : null);
	return {
		balance: summary?.balance ?? null,
		expiring: summary?.expiring ?? null,
		records: charges && usages ? [...charges, ...usages].sort((a, b) => b.time.localeCompare(a.time)) : null,
		total: typeof count === "number" && Number.isFinite(count) ? count : null
	};
}
async function issueIfNeeded(account) {
	const issued = async () => object$1(await checkInRequest(account, "loginBonusInfo"))?.hasIssued;
	const status = await issued();
	if (status === true) return { kind: "already" };
	if (status !== false) throw new Error("无法确认签到状态");
	const result = await checkInRequest(account, "loginBonus", "POST");
	if (result === true) return { kind: "done" };
	if (result === false || await issued() !== true) throw new Error("签到未确认");
	return { kind: "done" };
}
const pending = /* @__PURE__ */ new Map();
function checkIn(account) {
	const existing = pending.get(account.id);
	if (existing) return existing;
	const job = issueIfNeeded(account).finally(() => pending.delete(account.id));
	pending.set(account.id, job);
	return job;
}
function unsignedInteger(raw) {
	if (typeof raw !== "number" && !(typeof raw === "string" && /^\d+$/.test(raw))) return null;
	const value = Number(raw);
	return Number.isSafeInteger(value) && value >= 0 ? value : null;
}
const drawUrl = "https://console.bce.baidu.com/api/dumate/activity/growth-plan/draw";
var DrawAuthError = class extends Error {};
async function drawRequest(account, body) {
	const csrf = /(?:^|;\s*)bce-user-info=(?:"([^"\r\n]*)"|([^;\r\n]*))/.exec(account.cookie);
	const token = csrf?.[1] ?? csrf?.[2];
	const version = readDumateClientVersion();
	const response = await fetch(body === void 0 ? "https://console.bce.baidu.com/api/dumate/activity/growth-plan/draw/status?source=pc" : drawUrl, {
		method: body === void 0 ? "GET" : "POST",
		body,
		redirect: "manual",
		cache: "no-store",
		signal: AbortSignal.timeout(8e3),
		headers: {
			"content-type": "application/json",
			"x-requested-with": "XMLHttpRequest",
			origin: consoleOrigin,
			referer: "https://console.bce.baidu.com/",
			"dumate-version": version,
			"x-dumate-client-type": "desktop",
			"x-dumate-channel": "default",
			"user-agent": dumateDesktopUA(version),
			cookie: account.cookie,
			...token ? { csrftoken: token } : {}
		}
	});
	if (response.status === 401 || response.status === 403) throw new DrawAuthError();
	if (response.status >= 300 && response.status < 400) {
		const location = response.headers.get("location");
		if (location && new URL(location, consoleOrigin).origin === "https://login.bce.baidu.com") throw new DrawAuthError();
	}
	if (!response.ok || !response.headers.get("content-type")?.includes("json")) return void 0;
	const bodyResult = object$1(await response.json());
	if (bodyResult?.code !== 0 || bodyResult.success === false) return void 0;
	const inner = object$1(bodyResult.result);
	if (!inner || !("result" in inner || "code" in inner || "success" in inner)) return inner;
	if ((inner.code === void 0 || inner.code === 0) && inner.success !== false) return object$1(inner.result);
}
/** 独立抽奖：只调用官方抽奖接口，不读、不写签到状态。 */
async function draw(account, beforePost) {
	if (!accountHasConsoleSession(account)) return { kind: "loginRequired" };
	let body;
	try {
		const remaining = unsignedInteger((await drawRequest(account))?.remaining_draws);
		if (remaining === 0) return { kind: "skipped" };
		if (remaining === null) return { kind: "statusUnavailable" };
		body = JSON.stringify({
			"x-bce-request-id": globalThis.crypto.randomUUID(),
			source: "pc"
		});
	} catch (error) {
		return { kind: error instanceof DrawAuthError ? "loginRequired" : "statusUnavailable" };
	}
	beforePost?.();
	try {
		const prize = await drawRequest(account, body);
		if (prize?.prize_type === "POINTS") {
			const points = unsignedInteger(prize.prize_value);
			if (points !== null) return {
				kind: "points",
				points
			};
		} else if (typeof prize?.prize_type === "string" && prize.prize_type.trim() && typeof prize.prize_name === "string" && prize.prize_name.trim()) return {
			kind: "prize",
			name: prize.prize_name.trim()
		};
	} catch {}
	return { kind: "unconfirmed" };
}
//#endregion
//#region src/points-cache.ts
/**
* 参考了谁：无第三方参考实现
* 参考了什么：无
* 改动了什么：积分余额/最近到期积分是官方接口的派生缓存，单独落盘为设置文件旁的 .points.json，
*             避免按账号刷新频率反复重写含 Cookie 的设置文件；读取时逐条校验，坏条目直接丢弃，
*             并把旧版本写入的小数余额/到期额归一到整数展示口径。
*/
function object(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function expiry(value) {
	if (value === null) return null;
	const raw = object(value);
	const amount = raw?.amount;
	const expiresAt = raw?.expiresAt;
	if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) return null;
	if (typeof expiresAt !== "string" || !Number.isFinite(Date.parse(expiresAt))) return null;
	return {
		amount: roundPoints(amount),
		expiresAt
	};
}
function snapshot(value) {
	const raw = object(value);
	if (raw === void 0) return null;
	const balance = raw.balance;
	const updatedAt = raw.updatedAt;
	if (typeof balance !== "number" || !Number.isFinite(balance)) return null;
	if (typeof updatedAt !== "number" || !Number.isFinite(updatedAt)) return null;
	if (raw.expiring !== void 0 && raw.expiring !== null && expiry(raw.expiring) === null) return null;
	return {
		balance: roundPoints(balance),
		expiring: expiry(raw.expiring),
		updatedAt
	};
}
/** 读取派生缓存；文件缺失、格式错误或条目损坏时返回可用部分，绝不抛错。 */
function readPointsCache(path) {
	let raw;
	try {
		raw = JSON.parse(readFileSync(path, "utf8"));
	} catch {
		return {};
	}
	const entries = object(raw);
	if (entries === void 0) return {};
	const result = {};
	for (const [id, value] of Object.entries(entries)) {
		if (id.length === 0 || id.length > 80 || /[\u0000-\u001f]/.test(id)) continue;
		if (id === "__proto__" || id === "constructor" || id === "prototype") continue;
		const entry = snapshot(value);
		if (entry !== null) result[id] = entry;
		if (Object.keys(result).length >= 100) break;
	}
	return result;
}
/** 原子写入派生缓存（mode 0600）；调用方决定是否吞掉失败。 */
function writePointsCache(path, cache) {
	mkdirSync(dirname(path), { recursive: true });
	const temporary = path + "." + process.pid + ".tmp";
	writeFileSync(temporary, JSON.stringify(cache), { mode: 384 });
	chmodSync(temporary, 384);
	renameSync(temporary, path);
}
//#endregion
//#region src/points-service.ts
/**
* 参考了谁：无第三方参考实现
* 参考了什么：无（原子写与 mode 0600 沿用本项目 src/settings-store.ts 口径）
* 改动了什么：签到与抽奖彻底拆分——createCheckInFlow 只管签到（wx 占位防并发、北京时间每天一次）；
*             createDrawFlow 独立管抽奖（原子占位防重复、最近结果落盘、过期清理），两条流程互不调用、互不依赖；
*             startDailyCheckIn 只做自动签到，startDailyDraw 独立做自动抽奖，两条调度互不调用；30 分钟 tick 逐账号 opt-in。
*/
const dayInChina = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" });
function readEntry(path) {
	let text;
	try {
		text = readFileSync(path, "utf8");
	} catch (err) {
		if (err.code === "ENOENT") return void 0;
		throw err;
	}
	const { day, draw } = JSON.parse(text);
	if (typeof day === "string") {
		if (draw?.kind === "points" && Number.isFinite(draw.points)) return {
			day,
			draw: {
				kind: "points",
				points: draw.points
			}
		};
		if (draw?.kind === "prize" && typeof draw.name === "string") return {
			day,
			draw: {
				kind: "prize",
				name: draw.name
			}
		};
		if (draw?.kind === "skipped" || draw?.kind === "unconfirmed") return {
			day,
			draw: { kind: draw.kind }
		};
	}
	throw new Error("invalid draw record");
}
const checkInLockMs = 6e4;
function readCheckInEntry(path) {
	let text;
	try {
		text = readFileSync(path, "utf8");
	} catch (err) {
		if (err.code === "ENOENT") return void 0;
		throw err;
	}
	const entry = JSON.parse(text);
	if (typeof entry.day !== "string" || entry.state !== "done" && entry.state !== "pending" || typeof entry.at !== "number" || !Number.isFinite(entry.at)) throw new Error("invalid check-in record");
	return {
		day: entry.day,
		state: entry.state,
		at: entry.at
	};
}
/**
* 只负责签到：wx 占位防并发签到、北京时间每天一次、失败留待重试。
* 不读取、不调用任何抽奖逻辑，返回的 void 表示签到完成与否。
*/
function createCheckInFlow(directory, checkIn) {
	const pending = /* @__PURE__ */ new Map();
	const folderFor = (id) => join(directory, createHash("sha256").update(id).digest("hex"));
	const save = (path, entry) => {
		writeFileSync(path + ".tmp", JSON.stringify(entry), { mode: 384 });
		renameSync(path + ".tmp", path);
	};
	const run = (account) => {
		const id = account.id;
		const existing = pending.get(id);
		if (existing) return existing;
		const task = (async () => {
			const day = dayInChina.format(Date.now());
			const folder = folderFor(id);
			const checkInPath = join(folder, "check-in.json");
			let alreadyDone = false;
			let reservedNow = false;
			try {
				const prior = readCheckInEntry(checkInPath);
				if (prior?.day === day && prior.state === "done") alreadyDone = true;
				if (!alreadyDone) {
					mkdirSync(folder, {
						recursive: true,
						mode: 448
					});
					for (let attempt = 0; attempt < 2 && !alreadyDone && !reservedNow; attempt += 1) try {
						writeFileSync(checkInPath, JSON.stringify({
							day,
							state: "pending",
							at: Date.now()
						}), {
							flag: "wx",
							mode: 384
						});
						reservedNow = true;
					} catch (err) {
						if (err.code !== "EEXIST") throw err;
						const held = readCheckInEntry(checkInPath);
						if (held?.day === day && held.state === "done") {
							alreadyDone = true;
							break;
						}
						if (held?.day === day && held.state === "pending" && Date.now() - held.at < checkInLockMs) return { kind: "pending" };
						try {
							unlinkSync(checkInPath);
						} catch (unlinkErr) {
							if (unlinkErr.code !== "ENOENT") throw unlinkErr;
						}
					}
					if (!alreadyDone && !reservedNow) return { kind: "pending" };
				}
				if (reservedNow) {
					const result = await checkIn(account);
					save(checkInPath, {
						day,
						state: "done",
						at: Date.now()
					});
					return result?.kind === "done" ? { kind: "done" } : { kind: "already" };
				}
				return { kind: "already" };
			} catch {
				if (reservedNow) try {
					const held = readCheckInEntry(checkInPath);
					if (held?.day === day && held.state === "pending") unlinkSync(checkInPath);
				} catch (err) {
					if (err.code !== "ENOENT") throw err;
				}
				throw new Error("签到未完成，请重试");
			}
		})().finally(() => pending.delete(id));
		pending.set(id, task);
		return task;
	};
	return { run };
}
/**
* 只负责抽奖：与签到无任何依赖。原子占位防同日重复 POST、最近结果落盘、过期记录清理。
* beforePost 由 draw API 在确认有剩余次数后调用，用于占位；占位失败时抽奖调用方抛错，不重复 POST。
*/
function createDrawFlow(directory, draw) {
	const pending = /* @__PURE__ */ new Map();
	const folderFor = (id) => join(directory, createHash("sha256").update(id).digest("hex"));
	const transient = /* @__PURE__ */ new Map();
	const save = (path, entry) => {
		writeFileSync(path + ".tmp", JSON.stringify(entry), { mode: 384 });
		renameSync(path + ".tmp", path);
	};
	const run = (account) => {
		const id = account.id;
		const existing = pending.get(id);
		if (existing) return existing;
		const task = (async () => {
			const day = dayInChina.format(Date.now());
			const folder = folderFor(id);
			const drawPath = join(folder, day + ".json");
			const remember = (result) => {
				transient.set(id, {
					day,
					draw: result
				});
				return result;
			};
			if (!accountHasConsoleSession(account)) return remember({ kind: "loginRequired" });
			try {
				const existing = readEntry(drawPath);
				if (existing) return existing.draw;
				let reserved = false;
				const result = await draw(account, () => {
					mkdirSync(folder, {
						recursive: true,
						mode: 448
					});
					writeFileSync(drawPath, JSON.stringify({
						day,
						draw: { kind: "unconfirmed" }
					}), {
						flag: "wx",
						mode: 384
					});
					reserved = true;
				});
				if (!reserved) return readEntry(drawPath)?.draw ?? remember(result);
				save(drawPath, {
					day,
					draw: result
				});
				for (const old of readdirSync(folder)) if (old.endsWith(".json") && old !== "check-in.json" && old < day) unlinkSync(join(folder, old));
				return result;
			} catch {
				try {
					return readEntry(drawPath)?.draw ?? remember({ kind: "unconfirmed" });
				} catch {
					return { kind: "unconfirmed" };
				}
			}
		})().finally(() => pending.delete(id));
		pending.set(id, task);
		return task;
	};
	const lastDraw = (id) => {
		const recent = transient.get(id);
		if (recent?.draw.kind === "loginRequired") return recent.draw;
		const folder = folderFor(id);
		try {
			const latest = readdirSync(folder).filter((file) => file.endsWith(".json") && file !== "check-in.json").sort().at(-1);
			if (recent && (!latest || latest < recent.day + ".json")) return recent.draw;
			return latest ? readEntry(join(folder, latest))?.draw : void 0;
		} catch (err) {
			return err.code === "ENOENT" ? recent?.draw : { kind: "unconfirmed" };
		}
	};
	return {
		run,
		lastDraw
	};
}
function startDailyCheckIn(accounts, checkIn) {
	const done = /* @__PURE__ */ new Map();
	const pending = /* @__PURE__ */ new Set();
	const tick = () => {
		const today = dayInChina.format(Date.now());
		const current = accounts();
		for (const id of done.keys()) if (!current.some((a) => a.id === id)) done.delete(id);
		for (const account of current) {
			const key = today;
			if (!account.enabled || account.autoCheckIn !== true || done.get(account.id) === key || pending.has(account.id)) continue;
			pending.add(account.id);
			(async () => {
				try {
					await checkIn(account);
					done.set(account.id, key);
				} catch {} finally {
					pending.delete(account.id);
				}
			})();
		}
	};
	tick();
	const timer = setInterval(tick, 30 * 6e4);
	timer.unref();
	return () => clearInterval(timer);
}
/**
* 独立的每日自动抽奖调度：与签到调度完全分离，只读账号的 autoDraw opt-in，
* 调用传入的抽奖流程（通常是 createDrawFlow().run，其自身已按日防重复）。
* 仅对可重试结果（statusUnavailable / loginRequired）在下次 tick 再试；
* 其余结果（points / prize / skipped / unconfirmed）当天标记完成，不再重复。
*/
function startDailyDraw(accounts, draw) {
	const done = /* @__PURE__ */ new Map();
	const pending = /* @__PURE__ */ new Set();
	const retryable = (kind) => kind === "statusUnavailable" || kind === "loginRequired";
	const tick = () => {
		const today = dayInChina.format(Date.now());
		const current = accounts();
		for (const id of done.keys()) if (!current.some((a) => a.id === id)) done.delete(id);
		for (const account of current) {
			const key = today;
			if (!account.enabled || account.autoDraw !== true || done.get(account.id) === key || pending.has(account.id)) continue;
			pending.add(account.id);
			(async () => {
				try {
					const result = await draw(account);
					if (!retryable(result.kind)) done.set(account.id, key);
				} catch {} finally {
					pending.delete(account.id);
				}
			})();
		}
	};
	tick();
	const timer = setInterval(tick, 30 * 6e4);
	timer.unref();
	return () => clearInterval(timer);
}
//#endregion
//#region src/login-service.ts
/**
* 参考了谁：dumate2api（MIT, wearetheone777）src/login-browser.js @ db5c434
* 参考了什么：LOGIN_URL='https://login.bce.baidu.com/?redirect='+encodeURIComponent('https://console.bce.baidu.com/')、
*             目标域 console.bce.baidu.com、登录后先导航 SETTLE_URLS 再收 Cookie、要求 BDUSS + bce-long-term-sessionid 双 cookie、
*             复用系统浏览器（playwright-core）、1500ms 轮询。
* 改动了什么：只实现「弹独立浏览器窗口登录 → 自动抓 Cookie → 内存回调」，不移植多平台候选列表的完整探测（保留 Darwin/Windows 常用路径与 env 覆盖）；
*             Cookie 只进入账号池落盘（settings 文件 mode 0600），本模块不落盘、不打印、不回显。
*/
const LOGIN_URL = "https://login.bce.baidu.com/?redirect=" + encodeURIComponent("https://console.bce.baidu.com/");
const CONSOLE_URL = "https://console.bce.baidu.com/";
const SETTLE_URLS = ["https://console.bce.baidu.com/", "https://console.bce.baidu.com/ai/#/app/dumate/overview"];
const LOGIN_TIMEOUT_MS = 900 * 1e3;
/** 无头 Linux 没有 DISPLAY 时直接判不可用；Darwin/Windows 恒可弹窗。 */
function hasDisplay() {
	return process.platform === "darwin" || process.platform === "win32" || Boolean(process.env.DISPLAY) || Boolean(process.env.WAYLAND_DISPLAY);
}
function createLoginManager(options = {}) {
	const provider = options.loginProvider ?? createPlaywrightLoginProvider();
	let running = null;
	return {
		start() {
			if (running !== null) return running;
			const pending = (async () => {
				try {
					const cookie = await provider.start();
					options.onCookie?.(cookie);
					options.onDone?.(cookie, null);
					return cookie;
				} catch (err) {
					const msg = err instanceof Error ? err.message : "";
					const code = msg === "login cancelled" ? "window-closed" : msg === "login timeout" ? "login-timeout" : msg === "browser-launch-failed" ? msg : "login-failed";
					options.onError?.(code);
					options.onDone?.(null, code);
					return null;
				} finally {
					running = null;
				}
			})();
			running = pending;
			return pending;
		},
		cancel() {
			provider.cancel();
		}
	};
}
/** 找到可用的系统浏览器路径；找不到时回退 playwright-core 自带的 chromium。 */
async function findBrowserExecutable(browserPath) {
	if (browserPath) return browserPath;
	const candidates = [
		"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		process.env.DUMATE_BROWSER_PATH
	].filter((value) => typeof value === "string" && value.length > 0);
	for (const candidate of candidates) try {
		const { accessSync, constants } = await import("node:fs");
		accessSync(candidate, constants.X_OK);
		return candidate;
	} catch {}
	const { chromium } = await import("playwright-core");
	return chromium.executablePath();
}
function createPlaywrightLoginProvider(options = {}) {
	let browser = null;
	let context = null;
	let closed = false;
	return {
		async start() {
			if (!hasDisplay()) throw new Error("no display available for browser login");
			const { chromium } = await import("playwright-core");
			const executablePath = await findBrowserExecutable(options.browserPath);
			const profile = mkdtempSync(join(tmpdir(), "dumate-login-"));
			try {
				browser = await chromium.launch({
					executablePath,
					headless: false,
					timeout: 15e3
				}).catch(() => {
					throw new Error("browser-launch-failed");
				});
				context = await browser.newContext();
				const page = await context.newPage();
				await page.bringToFront();
				try {
					await page.goto(LOGIN_URL, {
						waitUntil: "domcontentloaded",
						timeout: 2e4
					});
				} catch {}
				const deadline = Date.now() + LOGIN_TIMEOUT_MS;
				while (Date.now() < deadline) {
					if (closed || !browser.isConnected() || !context.pages().length) throw new Error("login cancelled");
					await new Promise((resolve) => setTimeout(resolve, 1500));
					if (!context) throw new Error("login cancelled");
					let cookies = [];
					try {
						cookies = await context.cookies([CONSOLE_URL]);
					} catch {
						continue;
					}
					if (!cookies.find((cookie) => cookie.name === "BDUSS")?.value) continue;
					let session = cookies.find((cookie) => cookie.name === "bce-long-term-sessionid")?.value;
					if (!session) {
						for (const url of SETTLE_URLS) try {
							await page.goto(url, {
								waitUntil: "domcontentloaded",
								timeout: 1e4
							});
						} catch {}
						try {
							cookies = await context.cookies([CONSOLE_URL]);
						} catch {
							cookies = [];
						}
						session = cookies.find((cookie) => cookie.name === "bce-long-term-sessionid")?.value;
					}
					if (!session) continue;
					return cookies.map((cookie) => cookie.name + "=" + cookie.value).join("; ");
				}
				throw new Error("login timeout");
			} finally {
				closed = false;
				try {
					rmSync(profile, {
						recursive: true,
						force: true
					});
				} catch {}
				try {
					await context?.close();
				} catch {}
				try {
					await browser?.close();
				} catch {}
				context = null;
				browser = null;
			}
		},
		cancel() {
			closed = true;
			context?.close().catch(() => {});
			browser?.close().catch(() => {});
		}
	};
}
/** 登录路由公开状态的空快照。 */
function idleLoginState() {
	return {
		phase: "idle",
		error: null,
		account: null
	};
}
//#endregion
//#region src/index.ts
/**
* 参考了谁：corrinehu/dsh-workbuddy-connect（MIT, Copyright (c) 2026 Corrine Hu）——连接内核的参照；dingminhua/dsh-connect-workbuddy（MIT, Copyright (c) 2026 LaoDing）——插件外观与结构的基准；dsh-connect-doubao（MIT, Wahwayhale）——路由护栏旁证
* 参考了什么：宿主插件入口的 registerAdapter / registerConfigurableProviders / registerModelDiscovery / ctx.effect 释放链，
*             经 ctx.inject(["webServer"]) 注册回环目录/状态/保存路由的装配顺序，以及 adapter handle 的 replace 发布 llm/adapters-updated 的做法
* 改动了什么：0.3.0起删除本机 DuMate 回环代理与独立网关两套连接，只保留云端账号池：账号明文 Cookie 落盘插件设置文件（mode 0600）、
*             自动向 DuMate 云端换发模型 token；账号页通过 LOGIN_ROUTE 弹浏览器完成百度账号登录后自动抓 Cookie 入池，
*             失败可回退手动粘贴 Cookie；调度模式（手动选号/自动轮询）与活跃账号由账号页即时写入；
*             目录恒为云端 model-text 单模型；保存路由仍只持久化启用清单、逐模型预算与账号刷新频率；
*             回环 Origin + 写专用头护栏不变，任何路由响应都不含 Cookie/token。
*/
const name = PLUGIN_ID;
const inject = ["llm"];
/** Cordis 会对此调用 .validate()；字段标记为 volatile，缺省即「尚未配置」。 */
const Config = z.object({
	[ENABLED_MODEL_IDS_FIELD]: z.array(z.string()).default([]).volatile().description("Enabled DuMate model ids. An explicitly saved empty selection offers no models."),
	[CONTEXT_BUDGETS_FIELD]: z.dict(z.number().step(1).min(1)).default({}).volatile().description("Per-model local DSH context budget. Absent means the default 200K tier; the model's native maximum is the only alternative."),
	[ACCOUNT_REFRESH_FIELD]: z.number().step(1).min(0).default(60).volatile().description("Account pool refresh interval in seconds; zero disables polling.")
});
function json(res, status, payload) {
	const body = JSON.stringify(payload);
	res.writeHead(status, {
		"content-type": "application/json; charset=utf-8",
		"content-length": Buffer.byteLength(body),
		"cache-control": "no-store"
	});
	res.end(body);
}
function loopbackHostHeader(req) {
	const host = req.headers.host;
	if (typeof host !== "string" || host.trim() === "") return false;
	try {
		return LOOPBACK_HOSTS.has(new URL("http://" + host).hostname);
	} catch {
		return false;
	}
}
function loopbackOrigin(req) {
	const origin = req.headers.origin;
	if (typeof origin !== "string" || origin.trim() === "") return true;
	try {
		return LOOPBACK_HOSTS.has(new URL(origin).hostname);
	} catch {
		return false;
	}
}
/** 与参照实现同口径的回环护栏：Host、Origin、跨站标记，写操作另需专用头。 */
function guard(req, res, write) {
	if (!loopbackHostHeader(req)) {
		json(res, 403, { error: "host-not-loopback" });
		return false;
	}
	if (req.headers["sec-fetch-site"] === "cross-site") {
		json(res, 403, { error: "origin-not-trusted" });
		return false;
	}
	if (!loopbackOrigin(req)) {
		json(res, 403, { error: "origin-not-trusted" });
		return false;
	}
	if (write && req.headers["x-dsh-dumate-write"] === void 0) {
		json(res, 403, { error: "missing-write-header" });
		return false;
	}
	return true;
}
async function readJsonBody(req) {
	const chunks = [];
	let size = 0;
	for await (const chunk of req) {
		const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		size += buffer.length;
		if (size > 131072) throw new Error("body too large");
		chunks.push(buffer);
	}
	if (chunks.length === 0) return void 0;
	return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function apply(ctx, config = {}, options = {}) {
	// 必须与 settings namespace 完全一致，模型页才会把本 provider 当作原生一行显示。
	// 宿主按 Loader entry id 建 namespace（形如 include:dsh-connect-dumate-pro），
	// 与 workbuddy 的 settingsNamespaceOf(ctx) 写法一致；CORDIS_ROW_ID 只是 row id。
	const entryId = ctx?.fiber?.entry?.options?.id;
	const settingsNs = typeof entryId === "string" && entryId !== "" ? entryId : CORDIS_ROW_ID;
	// 让宿主在「设置 → 模型」里把本 provider 当作原生一行显示。
	// configurable-provider 目录按 settingsNs 查找 namespace；没有它，模型页
	// 只能靠客户端的 settings.models.footer 硬塞一个游离入口。
	if (typeof ctx.inject === "function") {
		ctx.inject(["settings"], (settingsCtx) => {
			const settings = settingsCtx.settings;
			if (!settings || typeof settings.configure !== "function") return;
			const claim = () => settings.configure({ auto: false }, ctx.fiber);
			if (typeof settingsCtx.effect === "function") settingsCtx.effect(claim, "dsh-connect-dumate-pro: settings");
			else claim();
		});
	}
	const storePath = options.settingsFile ?? settingsFilePath();
	const stored = readStoredSettings(storePath);
	let accounts = [...stored.accounts ?? []];
	let scheduleMode = stored.scheduleMode ?? "manual";
	let activeAccountId = stored.activeAccountId ?? null;
	const supplied = config ?? {};
	let enabledIds = stored.enabledModelIds ?? [];
	let contextBudgets = stored.contextBudgets;
	let autoLevels = levelsOf(stored.autoLevels);
	if (contextBudgets === void 0) contextBudgets = normaliseContextBudgets(supplied[CONTEXT_BUDGETS_FIELD]);
	let accountRefresh = stored.accountRefreshSeconds ?? (typeof supplied["accountRefreshSeconds"] === "number" ? supplied["accountRefreshSeconds"] : 60);
	if (!ACCOUNT_REFRESH_OPTIONS.includes(accountRefresh)) accountRefresh = 60;
	const pool = createCloudTokenPool();
	const checkInFlow = createCheckInFlow(storePath + ".checkins", checkIn);
	const drawFlow = createDrawFlow(storePath + ".draws", draw);
	const pointsCacheFile = storePath + ".points.json";
	let pointsCache = readPointsCache(pointsCacheFile);
	const cloudModels = parseUpstreamConfig({ models: [{ id: CLOUD_MODEL }] });
	let loginState = idleLoginState();
	let rotationCursor = 0;
	/** 账号池落盘：Cookie 只进设置文件（mode 0600），任何响应都不回显。 */
	const persistAccounts = () => {
		try {
			patchStoredSettings({
				accounts,
				scheduleMode,
				activeAccountId: activeAccountId ?? void 0
			}, storePath);
		} catch {}
	};
	const persistPointsCache = () => {
		try {
			writePointsCache(pointsCacheFile, pointsCache);
		} catch {}
	};
	/** 落盘即取整：内存与磁盘同口径，展示层不再二次换算；未知余额不落盘（null 不是 0）。 */
	const snapshotOf = (summary) => summary.balance === null ? null : {
		balance: roundPoints(summary.balance),
		expiring: summary.expiring === null ? null : {
			...summary.expiring,
			amount: roundPoints(summary.expiring.amount)
		},
		updatedAt: Date.now()
	};
	const rememberPoints = (id, summary) => {
		const snapshot = snapshotOf(summary);
		if (snapshot === null) return;
		pointsCache = {
			...pointsCache,
			[id]: snapshot
		};
		persistPointsCache();
	};
	const forgetPoints = (id) => {
		if (pointsCache[id] === void 0) return;
		const next = { ...pointsCache };
		delete next[id];
		pointsCache = next;
		persistPointsCache();
	};
	let pointsRefreshInFlight = null;
	/** 按账号刷新频率并发刷新已启用账号的余额与最近到期积分；单个失败保留旧值。 */
	const refreshPoints = () => {
		if (pointsRefreshInFlight !== null) return pointsRefreshInFlight;
		const pending = (async () => {
			const enabled = accounts.filter((account) => account.enabled);
			const updates = await Promise.all(enabled.map(async (account) => {
				try {
					return [account.id, await readPointsSummary(account)];
				} catch {
					return null;
				}
			}));
			let next = pointsCache;
			let changed = false;
			for (const update of updates) {
				const snapshot = update === null ? null : snapshotOf(update[1]);
				if (update === null || snapshot === null) continue;
				next = {
					...next,
					[update[0]]: snapshot
				};
				changed = true;
			}
			if (!changed) return;
			pointsCache = next;
			persistPointsCache();
		})().finally(() => {
			pointsRefreshInFlight = null;
		});
		pointsRefreshInFlight = pending;
		return pending;
	};
	let pointsTimer = null;
	const schedulePointsRefresh = () => {
		if (pointsTimer !== null) {
			clearInterval(pointsTimer);
			pointsTimer = null;
		}
		if (accountRefresh <= 0) return;
		pointsTimer = setInterval(() => {
			refreshPoints();
		}, accountRefresh * 1e3);
		pointsTimer.unref?.();
	};
	/** 调度选号：manual 固定活跃账号（缺省回退第一个可用账号），auto 从活跃账号起轮询。 */
	const pickAccount = () => {
		const enabled = accounts.filter((account) => account.enabled);
		if (enabled.length === 0) return null;
		if (scheduleMode === "manual") return (activeAccountId !== null ? enabled.find((account) => account.id === activeAccountId) : void 0) ?? enabled[0];
		if (activeAccountId !== null) {
			const active = enabled.find((account) => account.id === activeAccountId);
			if (active) return active;
		}
		const picked = enabled[rotationCursor % enabled.length];
		rotationCursor = (rotationCursor + 1) % enabled.length;
		return picked;
	};
	const adapter = new DumateAdapter({
		enabledModelIds: () => enabledIds,
		autoLevels: () => autoLevels,
		attachments: () => ctx.get?.("attachments"),
		cloudTicket: async () => {
			const account = pickAccount();
			if (account === null) return null;
			const result = await pool.exchangeToken(account);
			if (result.kind === "session-expired") {
				markSessionExpired(account.id);
				return { sessionExpired: true };
			}
			if (result.kind !== "ok") {
				if (!accounts.some((entry) => entry.id === account.id && entry.lastError === "token-exchange-failed")) {
					accounts = accounts.map((entry) => entry.id === account.id ? {
						...entry,
						lastError: "token-exchange-failed"
					} : entry);
					persistAccounts();
				}
				return null;
			}
			const token = result.token;
			accounts = accounts.map((entry) => entry.id === account.id ? {
				...entry,
				lastUsedAt: Date.now(),
				lastError: null
			} : entry);
			return {
				accountId: account.id,
				token
			};
		},
		invalidateAccount: (accountId) => {
			pool.invalidate(accountId);
		}
	});
	let models = cloudModels;
	adapter.setCatalog(models);
	let discoveredAt = Date.now();
	let catalogFromCache = false;
	let catalogError = null;
	let adapterHandle;
	let catalogSource = "fallback";
	const configuredState = () => accounts.some((account) => account.enabled);
	/** 登录态失效：账号级标记，账号列表据此显示「登录已失效」并给出重新登录入口。 */
	const markSessionExpired = (id) => {
		if (accounts.some((entry) => entry.id === id && entry.lastError === "session-expired")) return;
		accounts = accounts.map((entry) => entry.id === id ? {
			...entry,
			lastError: "session-expired"
		} : entry);
		persistAccounts();
	};
	const connectionState = () => ({
		mode: "cloud",
		baseUrl: CLOUD_GATEWAY_BASE_URL,
		configured: configuredState(),
		accountCount: accounts.length,
		activeAccountId
	});
	/** STATUS/CATALOG 共享的公开快照：账号只含公开投影（uid/nickname/状态），绝不含 Cookie。 */
	const statusExtras = () => ({
		configured: configuredState(),
		connection: connectionState(),
		accounts: accounts.map((account) => ({
			...pool.toPublic(account, activeAccountId),
			lastDraw: drawFlow.lastDraw(account.id),
			points: pointsCache[account.id] ?? null
		})),
		source: catalogSource,
		rateLimits: adapter.rateLimitSnapshot()
	});
	const snapshot = () => ({
		provider: DUMATE_PROVIDER,
		...summariseCatalog(models),
		models,
		discoveredAt
	});
	/** 目录变化后发布 llm/adapters-updated，GUI 模型选择器才会丢弃旧缓存重新 listModels。 */
	const publishCatalog = () => {
		try {
			adapterHandle?.replace?.([DUMATE_PROVIDER]);
		} catch {}
	};
	let accountInfoInFlight = null;
	/** 只读刷新已启用账号的公开用户信息（uid/nickname）；不触碰 token，失败保留旧值。 */
	const refreshAccountInfo = () => {
		if (accountInfoInFlight !== null) return accountInfoInFlight;
		const pending = (async () => {
			let changed = false;
			const enabled = accounts.filter((account) => account.enabled);
			for (const account of enabled) {
				const info = await pool.readUserInfo(account);
				if (info === void 0) continue;
				const current = accounts.find((entry) => entry.id === account.id);
				if (current !== void 0 && (current.uid !== info.uid || current.nickname !== info.nickname)) {
					accounts = accounts.map((entry) => entry.id === account.id ? {
						...entry,
						uid: info.uid,
						nickname: info.nickname,
						lastError: null
					} : entry);
					changed = true;
				}
			}
			if (changed) persistAccounts();
		})().finally(() => {
			accountInfoInFlight = null;
		});
		accountInfoInFlight = pending;
		return pending;
	};
	let cloudCatalogInFlight = null;
	/**
	* 目录的唯一来源：用当前调度选中的账号换一次模型 token，读云端网关的 /models 实时目录。
	* 成功即替换目录并发布 adapters-updated；失败保留现有目录并说明原因（无账号 / 会话失效 / 其它），
	* 不写盘、不回显凭据。启动时自动跑一次，「从 DuMate 刷新」按钮与宿主发现目录都复用它。
	*/
	const refreshCloudCatalog = () => {
		if (cloudCatalogInFlight !== null) return cloudCatalogInFlight;
		const pending = (async () => {
			const account = pickAccount();
			if (account === null) return {
				ok: false,
				reason: "no-account"
			};
			try {
				const ticket = await pool.exchangeToken(account);
				if (ticket.kind !== "ok") {
					if (ticket.kind === "session-expired") markSessionExpired(account.id);
					return {
						ok: false,
						reason: ticket.kind === "session-expired" ? "session-expired" : "unavailable"
					};
				}
				const response = await fetch("https://dumate-svc.baidu.com/gateway/apis/v1/models", {
					method: "GET",
					redirect: "error",
					cache: "no-store",
					signal: AbortSignal.timeout(15e3),
					headers: {
						authorization: "Bearer " + ticket.token,
						accept: "application/json",
						"x-dumate-client-type": "web",
						"x-dumate-account-id": "global"
					}
				});
				if (!response.ok) {
					if (response.status === 401) {
						pool.invalidate(account.id);
						markSessionExpired(account.id);
						return {
							ok: false,
							reason: "session-expired"
						};
					}
					return {
						ok: false,
						reason: "unavailable"
					};
				}
				const next = parseCloudModels(await response.json());
				if (next === void 0 || next.length === 0) return {
					ok: false,
					reason: "unavailable"
				};
				models = next;
				catalogSource = "cloud";
				catalogError = null;
				discoveredAt = Date.now();
				adapter.setCatalog(models);
				publishCatalog();
				return { ok: true };
			} catch {
				return {
					ok: false,
					reason: "unavailable"
				};
			}
		})().finally(() => {
			cloudCatalogInFlight = null;
		});
		cloudCatalogInFlight = pending;
		return pending;
	};
	/** 宿主发现目录：不读本机配置；云端目录尚未取到时触发一次拉取（失败即用回退项）。 */
	const syncCatalog = async () => {
		if (catalogSource === "cloud") return;
		await refreshCloudCatalog();
	};
	let directoryRelease;
	let discoveryRelease;
	try {
		adapterHandle = ctx.llm.registerAdapter([DUMATE_PROVIDER], adapter);
		directoryRelease = ctx.llm.registerConfigurableProviders([{
			provider: DUMATE_PROVIDER,
			displayName: PLUGIN_NAME,
			settingsNs,
			settingsPath: [],
			declared: false
		}]);
		ctx.effect(() => () => {
			adapterHandle?.();
			directoryRelease?.();
			discoveryRelease?.();
		}, "dsh-connect-dumate-pro: dispose");
		discoveryRelease = ctx.llm.registerModelDiscovery(settingsNs, async (request) => {
			if (request.provider !== void 0 && request.provider !== "dumate") return [];
			await syncCatalog();
			return toDiscoveredModels(models, enabledIds, contextBudgets);
		});
	} catch (error) {
		adapterHandle?.();
		directoryRelease?.();
		discoveryRelease?.();
		ctx.logger?.error("dsh-connect-dumate-pro: provider registration failed", error);
		return;
	}
	try {
		ctx.on?.("loader/volatile-update", (next) => {
			const value = next ?? {};
			if ("contextBudgets" in value) {
				const budgets = strictContextBudgets(value[CONTEXT_BUDGETS_FIELD]);
				if (budgets !== null) contextBudgets = budgets;
			}
		});
	} catch {}
	const catalogHandler = async (req, res) => {
		if (req.method !== "GET" && req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		const write = req.method === "POST";
		if (!guard(req, res, write)) return;
		const result = write ? await refreshCloudCatalog() : { ok: true };
		if (!write) await syncCatalog();
		json(res, 200, {
			ok: catalogError === null,
			error: catalogError,
			fromCache: catalogFromCache,
			refreshed: write && result.ok,
			refreshFailure: write && !result.ok ? result.reason : null,
			...snapshot(),
			...statusExtras()
		});
	};
	const pointsHandler = async (req, res) => {
		if (req.method !== "GET") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!guard(req, res, false)) return;
		let params;
		try {
			params = new URL(req.url ?? "", "http://localhost").searchParams;
		} catch {
			json(res, 400, {
				ok: false,
				error: "invalid query"
			});
			return;
		}
		const ids = params.getAll("accountId");
		const account = ids.length === 1 ? accounts.find((entry) => entry.id === ids[0]) : void 0;
		if (!account) {
			json(res, 400, {
				ok: false,
				error: "unknown account"
			});
			return;
		}
		const digits = (key) => {
			const raw = params.get(key);
			return raw !== null && /^\d+$/.test(raw) ? Number(raw) : void 0;
		};
		const query = {
			from: params.get("from") ?? void 0,
			to: params.get("to") ?? void 0,
			page: digits("page"),
			limit: digits("limit")
		};
		try {
			const { balance, expiring, records, total } = await readPoints(account, query);
			rememberPoints(account.id, {
				balance,
				expiring
			});
			json(res, 200, {
				ok: true,
				balance,
				expiring,
				records,
				total
			});
		} catch {
			json(res, 502, {
				ok: false,
				error: "points unavailable"
			});
		}
	};
	const statusHandler = (req, res) => {
		if (req.method !== "GET") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!guard(req, res, false)) return;
		refreshAccountInfo();
		json(res, 200, {
			ok: true,
			[ENABLED_MODEL_IDS_FIELD]: enabledIds,
			[CONTEXT_BUDGETS_FIELD]: contextBudgets ?? {},
			[ACCOUNT_REFRESH_FIELD]: accountRefresh,
			[SCHEDULE_MODE_FIELD]: scheduleMode,
			[ACTIVE_ACCOUNT_ID_FIELD]: activeAccountId,
			[AUTO_MODEL_FIELD]: autoLevels,
			provider: DUMATE_PROVIDER,
			catalogFromCache,
			login: loginState,
			...statusExtras()
		});
	};
	/** 登录或粘贴 Cookie 共用：校验 → 去重 → 入池 → 补读公开用户信息。 */
	const addAccountFromCookie = async (cookie, verified = false) => {
		const normalised = normaliseAccountCookie(cookie);
		if (normalised === void 0) return null;
		const tail = bdussTail(normalised);
		const existing = accounts.find((account) => bdussTail(account.cookie) === tail);
		if (!existing && accounts.length >= 50) return null;
		const account = existing ? {
			...existing,
			enabled: true,
			lastError: null
		} : {
			id: "acc-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
			cookie: normalised,
			enabled: true,
			lastUsedAt: null,
			lastError: null,
			createdAt: Date.now()
		};
		if (verified || cookieHasConsoleSession(normalised)) {
			account.cookie = normalised;
			account.consoleCookieVerified = true;
		}
		const id = account.id;
		const next = existing ? accounts.map((entry) => entry.id === id ? account : entry) : [...accounts, account];
		const active = existing ? id : activeAccountId ?? id;
		const saved = patchStoredSettings({
			accounts: next,
			activeAccountId: active,
			scheduleMode
		}, storePath);
		if (!saved.accounts?.some((entry) => entry.id === id)) throw new Error("account not saved");
		accounts = [...saved.accounts];
		activeAccountId = active;
		if (existing) {
			if (verified) pool.invalidate(id);
			return pool.toPublic(account, active);
		}
		const info = await Promise.race([pool.readUserInfo(account), new Promise((resolve) => setTimeout(() => resolve(void 0), 5e3))]);
		if (info !== void 0) {
			accounts = accounts.map((entry) => entry.id === id ? {
				...entry,
				uid: info.uid,
				nickname: info.nickname,
				lastError: null
			} : entry);
			persistAccounts();
		}
		return pool.toPublic(accounts.find((entry) => entry.id === id) ?? account, activeAccountId);
	};
	/** 自动抓取：启动时把本机 DuMate 桌面端的登录态导入账号池（幂等，按 BDUSS 尾去重）。 */
	const autoCaptureLocal = () => {
		if (accounts.length > 0) return;
		let local;
		try { local = readLocalDuMateAccounts(); } catch { return; }
		let added = 0;
		for (const entry of local) {
			if (!/BDUSS=/.test(entry.cookie)) continue;
			const before = accounts.length;
			const norm = normaliseAccountCookie(entry.cookie);
			if (norm === void 0 || accounts.some((a) => bdussTail(a.cookie) === bdussTail(norm))) continue;
			const acc = {
				id: "acc-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
				cookie: norm,
				enabled: true,
				lastUsedAt: null,
				lastError: null,
				createdAt: Date.now(),
				nickname: entry.name || void 0,
				...(cookieHasConsoleSession(norm) ? { consoleCookieVerified: true } : {})
			};
			accounts = [...accounts, acc];
			if (accounts.length > before) added++;
		}
		if (added > 0) {
			if (activeAccountId === null) activeAccountId = accounts[0].id;
			persistAccounts();
			ctx.logger?.info?.(`dsh-connect-dumate-pro: auto-captured ${added} account(s) from local DuMate client`);
		}
	};
	autoCaptureLocal();
	let loginBusy = null;
	/** 幂等启动浏览器登录：成功把 Cookie 入池；同一次会话只跑一个登录流程。 */
	const startLoginFlow = () => {
		if (loginBusy !== null) return loginBusy;
		const pending = (async () => {
			loginState = {
				phase: "running",
				error: null,
				account: null
			};
			let loginError = "login-failed";
			const cookie = await createLoginManager({ onError: (code) => {
				loginError = code;
			} }).start();
			if (cookie === null) {
				loginState = {
					phase: "failed",
					error: loginError,
					account: null
				};
				return;
			}
			const added = await addAccountFromCookie(cookie, true);
			if (added !== null) loginState = {
				phase: "success",
				error: null,
				account: added
			};
			else loginState = {
				phase: "failed",
				error: "cookie-rejected",
				account: null
			};
		})().catch(() => {
			loginState = {
				phase: "failed",
				error: "account-save-failed",
				account: null
			};
		}).finally(() => {
			loginBusy = null;
		});
		loginBusy = pending;
		return pending;
	};
	const loginHandler = async (req, res) => {
		if (req.method !== "GET" && req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		const write = req.method === "POST";
		if (!guard(req, res, write)) return;
		if (!write) {
			json(res, 200, {
				ok: true,
				login: loginState
			});
			return;
		}
		let body;
		try {
			body = await readJsonBody(req);
		} catch {
			json(res, 400, {
				ok: false,
				error: "invalid body"
			});
			return;
		}
		if ((body ?? {})["login"] !== true) {
			json(res, 400, {
				ok: false,
				error: "missing login flag"
			});
			return;
		}
		if (!hasDisplay()) {
			loginState = {
				phase: "failed",
				error: "no-display",
				account: null
			};
			json(res, 409, {
				ok: false,
				login: loginState,
				error: "no display available for browser login"
			});
			return;
		}
		startLoginFlow();
		json(res, 200, {
			ok: true,
			login: loginState
		});
	};
	/** 账号池写操作：addAccount / removeAccount / setActive / setSchedule / enableAccount。 */
	const handleConnect = async (fields, res) => {
		if (fields["addAccount"] === true) {
			const cookie = fields["cookie"];
			if (typeof cookie !== "string" || cookie.length === 0) {
				json(res, 400, {
					ok: false,
					error: "invalid cookie"
				});
				return;
			}
			let added;
			try {
				added = await addAccountFromCookie(cookie);
			} catch {
				json(res, 500, {
					ok: false,
					error: "account-save-failed"
				});
				return;
			}
			if (added === null) {
				json(res, 400, {
					ok: false,
					error: "invalid cookie or account pool full"
				});
				return;
			}
			json(res, 200, {
				ok: true,
				account: added,
				...statusExtras()
			});
			return;
		}
		if (fields["removeAccount"] === true) {
			const id = fields["id"];
			if (typeof id !== "string" || !accounts.some((account) => account.id === id)) {
				json(res, 400, {
					ok: false,
					error: "unknown account"
				});
				return;
			}
			accounts = accounts.filter((account) => account.id !== id);
			pool.invalidate(id);
			forgetPoints(id);
			if (activeAccountId === id) activeAccountId = accounts.find((account) => account.enabled)?.id ?? null;
			persistAccounts();
			json(res, 200, {
				ok: true,
				...statusExtras()
			});
			return;
		}
		if (fields["setActive"] === true) {
			const id = fields["id"];
			if (typeof id !== "string" || !accounts.some((account) => account.id === id)) {
				json(res, 400, {
					ok: false,
					error: "unknown account"
				});
				return;
			}
			activeAccountId = id;
			persistAccounts();
			json(res, 200, {
				ok: true,
				...statusExtras()
			});
			return;
		}
		if (fields["setSchedule"] === true) {
			const mode = normaliseScheduleMode(fields[SCHEDULE_MODE_FIELD]);
			if (mode === void 0) {
				json(res, 400, {
					ok: false,
					error: "invalid scheduleMode"
				});
				return;
			}
			scheduleMode = mode;
			persistAccounts();
			json(res, 200, {
				ok: true,
				...statusExtras()
			});
			return;
		}
		if (fields["setAutoCheckIn"] === true) {
			const { id, enabled } = fields;
			if (typeof id !== "string" || !accounts.some((account) => account.id === id)) {
				json(res, 400, {
					ok: false,
					error: "unknown account"
				});
				return;
			}
			if (typeof enabled !== "boolean") {
				json(res, 400, {
					ok: false,
					error: "invalid enabled"
				});
				return;
			}
			const saved = patchStoredSettings({ accounts: accounts.map((account) => account.id === id ? {
				...account,
				autoCheckIn: enabled
			} : account) }, storePath);
			if (!saved.accounts?.some((account) => account.id === id && account.autoCheckIn === true === enabled)) throw new Error("check-in preference not saved");
			accounts = [...saved.accounts];
			json(res, 200, {
				ok: true,
				...statusExtras()
			});
			return;
		}
		if (fields["setAutoDraw"] === true) {
			const { id, enabled } = fields;
			if (typeof id !== "string" || !accounts.some((account) => account.id === id)) {
				json(res, 400, {
					ok: false,
					error: "unknown account"
				});
				return;
			}
			if (typeof enabled !== "boolean") {
				json(res, 400, {
					ok: false,
					error: "invalid enabled"
				});
				return;
			}
			const saved = patchStoredSettings({ accounts: accounts.map((account) => account.id === id ? {
				...account,
				autoDraw: enabled
			} : account) }, storePath);
			if (!saved.accounts?.some((account) => account.id === id && account.autoDraw === true === enabled)) throw new Error("draw preference not saved");
			accounts = [...saved.accounts];
			json(res, 200, {
				ok: true,
				...statusExtras()
			});
			return;
		}
		if (fields["enableAccount"] === true) {
			const id = fields["id"];
			const enabled = fields["enabled"] === true;
			if (typeof id !== "string" || !accounts.some((account) => account.id === id)) {
				json(res, 400, {
					ok: false,
					error: "unknown account"
				});
				return;
			}
			accounts = accounts.map((account) => account.id === id ? {
				...account,
				enabled
			} : account);
			if (!enabled && activeAccountId === id) activeAccountId = accounts.find((account) => account.enabled)?.id ?? null;
			persistAccounts();
			json(res, 200, {
				ok: true,
				...statusExtras()
			});
			return;
		}
		json(res, 400, {
			ok: false,
			error: "unknown action"
		});
	};
	let connectInFlight = false;
	const connectHandler = async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!guard(req, res, true)) return;
		let body;
		try {
			body = await readJsonBody(req);
		} catch {
			json(res, 400, {
				ok: false,
				error: "invalid body"
			});
			return;
		}
		const fields = body ?? {};
		if (fields["checkInNow"] === true) {
			const account = accounts.find((entry) => entry.id === fields["id"]);
			if (!account) {
				json(res, 400, {
					ok: false,
					error: "unknown account"
				});
				return;
			}
			try {
				const result = await checkInFlow.run(account);
				json(res, 200, { ok: true, checkIn: result?.kind ?? "done" });
			} catch {
				json(res, 502, {
					ok: false,
					error: "check-in unavailable"
				});
			}
			return;
		}
		if (fields["refreshPoints"] === true) {
			await refreshPoints();
			json(res, 200, {
				ok: true,
				...statusExtras()
			});
			return;
		}
		if (connectInFlight) {
			json(res, 409, {
				ok: false,
				error: "connection update in progress"
			});
			return;
		}
		connectInFlight = true;
		try {
			await handleConnect(fields, res);
		} catch {
			json(res, 500, {
				ok: false,
				error: "connection update failed"
			});
		} finally {
			connectInFlight = false;
		}
	};
	/** 独立抽奖路由：只操作抽奖流程，与签到路由彻底分离。 */
	const drawHandler = async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!guard(req, res, true)) return;
		let body;
		try {
			body = await readJsonBody(req);
		} catch {
			json(res, 400, {
				ok: false,
				error: "invalid body"
			});
			return;
		}
		const fields = body ?? {};
		const account = accounts.find((entry) => entry.id === fields["id"]);
		if (!account) {
			json(res, 400, {
				ok: false,
				error: "unknown account"
			});
			return;
		}
		try {
			json(res, 200, {
				ok: true,
				draw: await drawFlow.run(account)
			});
		} catch {
			json(res, 502, {
				ok: false,
				error: "draw unavailable"
			});
		}
	};
	const saveHandler = async (req, res) => {
		if (req.method !== "POST") {
			json(res, 405, { error: "method not allowed" });
			return;
		}
		if (!guard(req, res, true)) return;
		let body;
		try {
			body = await readJsonBody(req);
		} catch {
			json(res, 400, {
				ok: false,
				error: "invalid body"
			});
			return;
		}
		const fields = body ?? {};
		const value = fields[ENABLED_MODEL_IDS_FIELD];
		if (!Array.isArray(value) || !value.every((entry) => typeof entry === "string")) {
			json(res, 400, {
				ok: false,
				error: "invalid enabledModelIds"
			});
			return;
		}
		const rawBudgets = fields[CONTEXT_BUDGETS_FIELD];
		const budgets = rawBudgets === void 0 ? {} : strictContextBudgets(rawBudgets);
		if (budgets === null) {
			json(res, 400, {
				ok: false,
				error: "invalid contextBudgets"
			});
			return;
		}
		const rawRefresh = fields[ACCOUNT_REFRESH_FIELD];
		if (rawRefresh !== void 0 && !ACCOUNT_REFRESH_OPTIONS.includes(rawRefresh)) {
			json(res, 400, {
				ok: false,
				error: "invalid accountRefreshSeconds"
			});
			return;
		}
		const refreshPatch = rawRefresh === void 0 ? {} : { [ACCOUNT_REFRESH_FIELD]: rawRefresh };
		const rawAuto = fields[AUTO_MODEL_FIELD];
		const normalisedAuto = rawAuto === void 0 ? void 0 : normaliseAutoLevels(rawAuto);
		if (rawAuto !== void 0 && normalisedAuto === void 0) {
			json(res, 400, {
				ok: false,
				error: "invalid autoLevels"
			});
			return;
		}
		const autoPatch = normalisedAuto === void 0 ? {} : { [AUTO_MODEL_FIELD]: normalisedAuto };
		try {
			const committed = patchStoredSettings({
				[ENABLED_MODEL_IDS_FIELD]: value,
				[CONTEXT_BUDGETS_FIELD]: budgets,
				...refreshPatch,
				...autoPatch
			}, storePath);
			enabledIds = committed.enabledModelIds ?? [];
			contextBudgets = committed.contextBudgets;
			autoLevels = levelsOf(committed.autoLevels);
			if (committed.accountRefreshSeconds !== void 0) accountRefresh = committed.accountRefreshSeconds;
			schedulePointsRefresh();
			publishCatalog();
			json(res, 200, {
				ok: true,
				value: {
					[ENABLED_MODEL_IDS_FIELD]: committed.enabledModelIds ?? [],
					[CONTEXT_BUDGETS_FIELD]: committed.contextBudgets ?? {},
					[ACCOUNT_REFRESH_FIELD]: committed.accountRefreshSeconds ?? accountRefresh,
					[AUTO_MODEL_FIELD]: levelsOf(committed.autoLevels)
				}
			});
		} catch {
			json(res, 500, {
				ok: false,
				error: "write failed"
			});
		}
	};
	ctx.inject(["webServer"], (webCtx) => {
		const server = webCtx.webServer;
		if (!server) return;
		const releases = [];
		try {
			releases.push(server.register({
				kind: "exact",
				path: CATALOG_ROUTE,
				handler: catalogHandler
			}));
			releases.push(server.register({
				kind: "exact",
				path: POINTS_ROUTE,
				handler: pointsHandler
			}));
			releases.push(server.register({
				kind: "exact",
				path: STATUS_ROUTE,
				handler: statusHandler
			}));
			releases.push(server.register({
				kind: "exact",
				path: SAVE_ROUTE,
				handler: saveHandler
			}));
			releases.push(server.register({
				kind: "exact",
				path: CONNECT_ROUTE,
				handler: connectHandler
			}));
			releases.push(server.register({
				kind: "exact",
				path: DRAW_ROUTE,
				handler: drawHandler
			}));
			releases.push(server.register({
				kind: "exact",
				path: LOGIN_ROUTE,
				handler: loginHandler
			}));
			webCtx.effect(() => () => {
				for (const release of releases) try {
					release();
				} catch {}
			}, "dsh-connect-dumate-pro: routes");
		} catch (error) {
			ctx.logger?.error("dsh-connect-dumate-pro: web route registration failed", error);
		}
	});
	ctx.effect(() => {
		schedulePointsRefresh();
		return () => {
			if (pointsTimer !== null) clearInterval(pointsTimer);
			pointsTimer = null;
		};
	}, "dsh-connect-dumate-pro: points refresh");
	if (accounts.some((account) => account.enabled)) refreshCloudCatalog();
	ctx.effect(() => startDailyCheckIn(() => accounts, checkInFlow.run), "dsh-connect-dumate-pro: daily check-in");
	ctx.effect(() => startDailyDraw(() => accounts, drawFlow.run), "dsh-connect-dumate-pro: daily draw");
	if (accounts.some((account) => account.enabled)) refreshAccountInfo();
}
//#endregion
// Config/apply/inject/name 全部是 named exports；不要混 default export，
// 否则 Loader 会走 service-class 分支而忽略 named Config（status=absent）。
export { Config, apply, inject, name };
