import z from "@deepseek-ai/schemastery";
import { GenerateOptions, LlmAdapter, LlmModelInfo, LlmResolvedModelInfo, StreamChunk } from "@deepseek-ai/dsh-llm";
import { IncomingMessage, ServerResponse } from "node:http";

//#region src/contract.d.ts
declare const AUTO_MODEL_TRACKS: readonly ["text", "mm"];
declare const AUTO_MODEL_LEVELS: readonly ["L0", "L1", "L2"];
type AutoModelTrack = (typeof AUTO_MODEL_TRACKS)[number];
type AutoModelLevel = (typeof AUTO_MODEL_LEVELS)[number];
interface AutoModelChoice {
  track: AutoModelTrack;
  level: AutoModelLevel;
}
/** 持久化形态：每个通道各自一个档位（两个自动模型各记各的）。 */
type AutoLevels = Readonly<Record<AutoModelTrack, AutoModelLevel>>;
/** 上游模型目录逐模型字段的完整保留结构。 */
interface DumateModel {
  id: string;
  name: string;
  cli: boolean;
  creditMultiplier: number | null;
  contextWindow: number | null;
  maxOutputTokens: number | null;
  reasoningTiers: readonly string[];
  reasoning: boolean;
  multimodalFlag: boolean | null;
  rawFieldKeys: readonly string[];
  /** dm-auto-model/{track}.{level} 子项的档位；其它模型为 null。 */
  auto: AutoModelChoice | null;
  /** 合成条目的通道（dm-auto-model/text 或 /mm）；非合成为 null。 */
  autoGroup: AutoModelTrack | null;
}
//#endregion
//#region src/provider.d.ts
interface DumateProviderOptions {
  enabledModelIds?: () => readonly string[] | undefined;
  /** 「自动」模型当前档位：宿主侧从设置里读出，缺省 text.L0。 */
  autoLevels?: () => AutoLevels | undefined;
  /** 显式注入的取环境函数；云端直连不再读环境，保留仅为兼容旧测试。 */
  env?: (name: string) => string | undefined;
  /** 显式注入的 fetch；缺省用全局 fetch。 */
  fetchImpl?: typeof fetch;
  /**
   * 云端取票：宿主侧账号池每次调用返回「当前选号账号 + 模型 token」；
   * 无可用账号返回 null，登录态失效返回 { sessionExpired: true }——两者对用户的处置完全不同。
   */
  cloudTicket?: () => Promise<{
    accountId: string;
    token: string;
  } | {
    sessionExpired: true;
  } | null>;
  /**
   * 附件服务：mm 档把图片块读成 base64 上行时才需要。
   * 缺省时图片降级为占位文本，请求本身依然成立。
   */
  attachments?: () => AttachmentImageReader | undefined;
  /** 上游 401 时通知宿主侧账号池把该账号 token 置为失效。 */
  invalidateAccount?: (accountId: string) => void;
  /** 显式注入的目录读取；保留给宿主侧装配使用。 */
  catalog?: () => Promise<readonly DumateModel[]>;
  /** 保留给调用方显式设置；聊天流式请求不使用整体超时，以免长思考被误取消。 */
  timeoutMs?: number;
}
/**
 * 把图片块转成上游 OpenAI 兼容内容只需要附件服务里这一个方法；
 * 用结构类型声明，避免插件对外部包的运行时依赖或模块解析路径形成硬耦合。
 * 参数位用 `never`：任何一个具体 ref 类型都能传进来，实现方的真实签名依旧可赋值。
 */
interface AttachmentImageReader {
  readImageRequest(ref: never, target: {
    width: number;
    height: number;
    maxBytes: number;
  }, signal?: AbortSignal): Promise<{
    data: Uint8Array;
    mediaType: string;
  }>;
}
declare class DumateAdapter extends LlmAdapter {
  private readonly options;
  private catalogConfigured;
  private readonly models;
  constructor(options?: DumateProviderOptions);
  setCatalog(models: readonly DumateModel[]): void;
  providerInfo(provider: string): {
    id: string;
    name: string;
  };
  /**
   * 请求时档位：会话里显式选的 effort（该通道真实存在的档位 id）优先，
   * 其次设置页持久化的档位，都会收敛到该通道真实存在的档位（mm 只有 L0）。
   */
  private levelChoiceOf;
  listModels(provider: string): Promise<readonly LlmModelInfo[]>;
  /**
   * 两个「自动」条目（dm-auto-model/text 与 /mm）都公布云端真实存在的推理档位：
   * Standard/Turbo/Ultra 三档（L1/L2 为会员档），默认取该通道在设置里保存的档位。
   * 通道本身选在模型层，不再混进推理等级行。
   */
  resolveModel(provider: string, model: string, _signal?: AbortSignal): Promise<LlmResolvedModelInfo>;
  stream(options: GenerateOptions): AsyncIterable<StreamChunk>;
}
//#endregion
//#region src/index.d.ts
/** 宿主面按本机已安装 SDK 声明建模；registerAdapter 返回的句柄可 replace 以发布 adapters-updated。 */
interface AdapterHandle {
  (): void;
  replace?: (providers: string[]) => void;
}
interface LlmLike {
  registerAdapter(providers: string[], adapter: DumateAdapter): AdapterHandle;
  registerConfigurableProviders(entries: readonly {
    provider: string;
    displayName: string;
    settingsNs: string;
    settingsPath: readonly string[];
    declared: boolean;
  }[]): () => void;
  registerModelDiscovery(settingsNs: string, discover: (request: {
    provider?: string;
  }, signal?: AbortSignal) => Promise<readonly unknown[]>): () => void;
}
interface WebServerLike {
  register(route: {
    kind: "exact" | "prefix";
    path: string;
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
  }): () => void;
}
interface HostContext {
  llm: LlmLike;
  webServer?: WebServerLike;
  effect(execute: () => () => void, label?: string): unknown;
  inject(deps: string[], callback: (ctx: HostContext) => void): unknown;
  on?(event: string, listener: (value: unknown) => void): unknown;
  /**
   * 缺省服务安全读取。attachments 只在 mm 档需要（把 image 块解成 base64 上行），
   * 未安装时返回 undefined，图片降级为占位文本而不是让整条请求失败。
   */
  get?(name: string): unknown;
  /** Loader 条目 id 刻意不参与 settingsNs：Cordis 行 id 恒为独立的 CORDIS_ROW_ID。 */
  logger?: {
    error(...args: unknown[]): void;
    warn(...args: unknown[]): void;
  };
}
declare const name = "dsh-connect-dumate-pro";
declare const inject: string[];
/** Cordis 会对此调用 .validate()；字段标记为 volatile，缺省即「尚未配置」。 */
declare const Config: ReturnType<typeof z.object>;
interface ApplyOptions {
  /** 仅供测试与自托管时覆盖默认 ~/.dsh 设置文件路径，避免测试写入真实宿主目录。 */
  settingsFile?: string;
}
declare function apply(ctx: HostContext, config?: unknown, options?: ApplyOptions): void;
declare const _default: {
  name: string;
  inject: string[];
  apply: typeof apply;
};
//#endregion
export { ApplyOptions, Config, apply, _default as default, inject, name };