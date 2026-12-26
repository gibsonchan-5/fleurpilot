// core/llm-service.ts - LLM 通信核心
import { Platform, requestUrl } from 'obsidian';
import type { FleurPilotSettings } from '../settings';
import { isDashScopeEndpoint, isSecureLlmEndpoint } from '../settings';

export type MessageRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
    role: MessageRole;
    content: string;
}

export interface SendOptions {
    /**
     * 本次请求允许使用联网检索。实际是否生效还要看档位与引擎：
     * settings.webSearchMode !== 'off' 且 baseUrl 指向 DashScope 兼容端点。
     */
    webSearch?: boolean;
    /** 检索参数导致请求失败并已降级重发时回调（reason 为状态码/错误摘要）。 */
    onSearchDegraded?: (reason: string) => void;
}

/** 检索生效时附加在系统提示词后的来源标注要求。 */
const WEB_SEARCH_SYSTEM_ADDENDUM = [
    '',
    '',
    '【联网检索】本次回答已开启联网检索。',
    '1. 使用了检索到的信息时，在相应句后用括号标注来源站点域名，例如（来源：baike.baidu.com）。',
    '2. 检索结果之间互相矛盾、或无法核实的细节，不要当作定论写出来，可直接说明存在不同说法。',
    '3. 检索到的内容与常识冲突时，以你能确证的事实为准，并注明该处未采用检索结果。',
].join('\n');

interface StreamChunk {
    choices?: Array<{
        delta?: {
            content?: string;
            reasoning_content?: string;
        };
    }>;
}

/** 移动端回放完整响应时的节拍（毫秒）与最大分片数。 */
const MOBILE_REPLAY_TICK_MS = 12;
const MOBILE_REPLAY_MAX_CHUNKS = 150;

/**
 * 从完整的 SSE 响应文本里汇总思考内容与正文。
 * 移动端 requestUrl 拿不到 ReadableStream，只能等请求结束后整段解析。
 */
function collectSseText(raw: string): { reasoning: string; content: string } {
    let reasoning = '';
    let content = '';
    for (const line of raw.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data: ')) continue;
        const data = trimmed.slice(6).trim();
        if (!data || data === '[DONE]') continue;
        try {
            const parsed = JSON.parse(data) as StreamChunk;
            const delta = parsed.choices?.[0]?.delta;
            if (!delta) continue;
            if (typeof delta.reasoning_content === 'string') reasoning += delta.reasoning_content;
            if (typeof delta.content === 'string') content += delta.content;
        } catch {
            // 忽略解析错误
        }
    }
    return { reasoning, content };
}

export class LLMService {
    private settings: FleurPilotSettings;
    private abortController: AbortController | null = null;
    private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    private _isCancelled: boolean = false;
    /** 移动端取消钩子：requestUrl 无法真正中断请求，用它让 sendMessage 立即收尾。 */
    private mobileCancel: (() => void) | null = null;

    constructor(settings: FleurPilotSettings) {
        this.settings = settings;
    }

    async sendMessage(
        messages: ChatMessage[],
        onChunk: (chunk: string) => void,
        onEnd: (cancelled: boolean) => void | Promise<void>,
        onReasoning?: (chunk: string) => void,
        opts?: SendOptions,
    ): Promise<void> {
        const { baseUrl, apiKey, model, reasoningModel, temperature, maxTokens, systemPrompt, webSearchMode } = this.settings;

        if (!apiKey) {
            throw new Error('API Key 未配置，请先在设置中填写');
        }

        if (!baseUrl) {
            throw new Error('API Base URL 未配置');
        }

        // 密钥与笔记内容只允许走 HTTPS；仅本机回环地址放行 HTTP 便于本地调试
        if (!isSecureLlmEndpoint(baseUrl)) {
            throw new Error('API Base URL 必须使用 HTTPS（仅 localhost/127.0.0.1 允许 HTTP），请修改设置');
        }

        // 思考模型留空时回落主模型：data.json 里可能存过显式的 ''（loadSettings 浅合并会让它
        // 一直压过默认值），不兜底的话思考模式会拿空模型名发请求、必然报错。
        const effectiveModel = (onReasoning ? reasoningModel : model) || model;

        // 联网检索只有 DashScope 兼容端点能做（enable_search 是其专有扩展参数）。
        // 档位为 off、或引擎不支持时，请求体与未加此功能时逐字段相同。
        const searchUsable = opts?.webSearch === true
            && webSearchMode !== 'off'
            && isDashScopeEndpoint(baseUrl);

        const buildBody = (withSearch: boolean): Record<string, unknown> => {
            const body: Record<string, unknown> = {
                model: effectiveModel,
                messages: [
                    {
                        role: 'system' as const,
                        content: withSearch ? systemPrompt + WEB_SEARCH_SYSTEM_ADDENDUM : systemPrompt,
                    },
                    ...messages,
                ],
                temperature,
                max_tokens: maxTokens,
                stream: true,
            };
            if (withSearch) {
                // 官方文档：兼容模式下 enable_search / search_options 都是顶层参数
                body.enable_search = true;
                body.search_options = webSearchMode === 'forced'
                    // 强制档：无论模型如何判断都发起检索
                    ? { forced_search: true, search_strategy: 'turbo' }
                    // 智能档：默认行为，模型自行决定是否需要联网
                    : { search_strategy: 'turbo' };
            }
            // 思考模式 + 千问引擎：Qwen3 系混合思考模型的思考档默认是**关**的，必须显式传
            // enable_thinking 才会从 delta.reasoning_content 吐思考内容（DeepSeek 的
            // reasoner 是独立模型、默认就吐，不需要也不认识这个参数，所以只对 DashScope 加）。
            // enable_thinking 同样是顶层参数（官方文档：OpenAI SDK 走 extra_body，即顶层字段）。
            if (onReasoning && isDashScopeEndpoint(baseUrl)) {
                body.enable_thinking = true;
            }
            return body;
        };

        // 移动端 WebView 会把 window.fetch 按 CORS 处理，服务端 API 通常不下发
        // Access-Control-Allow-Origin；改走 Obsidian 的 requestUrl（不受 CORS 限制），
        // 代价是只能等完整响应回来后解析并回放，无法拿到真正的流。
        if (Platform.isMobile) {
            await this.sendMessageViaRequestUrl(
                onChunk, onEnd, onReasoning, opts, searchUsable, buildBody,
            );
            return;
        }

        if (this.abortController) {
            this.abortController.abort();
        }
        this.abortController = new AbortController();
        const controller = this.abortController;
        this._isCancelled = false;

        try {
            const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;

            const post = (withSearch: boolean) => window.fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`,
                },
                body: JSON.stringify(buildBody(withSearch)),
                signal: controller.signal,
            });

            let response = await post(searchUsable);

            if ((response.status < 200 || response.status >= 300) && searchUsable) {
                // 检索参数被拒（模型档位不支持等）：摘掉检索重发一次，不静默假装成功
                const errorText = await response.text().catch(() => '');
                opts?.onSearchDegraded?.(`${response.status} ${errorText.slice(0, 80)}`);
                if (this._isCancelled) {
                    await onEnd(true);
                    return;
                }
                response = await post(false);
            }

            if (response.status < 200 || response.status >= 300) {
                const errorText = await response.text().catch(() => '');
                throw new Error(`API 请求失败 (${response.status}): ${errorText || '未知错误'}`);
            }

            const reader = response.body?.getReader();
            if (!reader) {
                throw new Error('无法读取响应流');
            }
            this.reader = reader;

            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();

                if (done) {
                    // 最后一个 chunk 可能还有数据，先处理再退出
                    if (value) {
                        buffer += decoder.decode(value, { stream: false });
                    }
                    // 处理缓冲区中残留的 SSE 行
                    const remainingLines = buffer.split('\n');
                    for (const line of remainingLines) {
                        const trimmed = line.trim();
                        if (!trimmed || !trimmed.startsWith('data: ')) continue;
                        const data = trimmed.slice(6).trim();
                        if (data === '[DONE]') continue;
                        try {
                            const parsed = JSON.parse(data) as StreamChunk;
                            const delta = parsed.choices?.[0]?.delta;
                            if (delta) {
                                const reasoningChunk = delta.reasoning_content;
                                if (reasoningChunk && onReasoning) {
                                    onReasoning(reasoningChunk);
                                }
                                const content = delta.content;
                                if (content) {
                                    onChunk(content);
                                }
                            }
                        } catch {
                            // 忽略解析错误
                        }
                    }
                    break;
                }

                // 检查是否被取消（在 done 之后检查）
                if (this._isCancelled) {
                    break;
                }

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';

                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed || !trimmed.startsWith('data: ')) continue;

                    const data = trimmed.slice(6).trim();
                    if (data === '[DONE]') {
                        await onEnd(false);
                        return;
                    }

                    try {
                        const parsed = JSON.parse(data) as StreamChunk;
                        const delta = parsed.choices?.[0]?.delta;
                        if (delta) {
                            const reasoningChunk = delta.reasoning_content;
                            if (reasoningChunk && onReasoning) {
                                onReasoning(reasoningChunk);
                            }
                            const content = delta.content;
                            if (content) {
                                onChunk(content);
                            }
                        }
                    } catch {
                        // 忽略解析错误
                    }
                }
            }

            // 处理循环退出后缓冲区中可能残留的最后一行
            if (buffer.trim() && buffer.trim().startsWith('data: ')) {
                const data = buffer.trim().slice(6).trim();
                if (data !== '[DONE]') {
                    try {
                        const parsed = JSON.parse(data) as StreamChunk;
                        const delta = parsed.choices?.[0]?.delta;
                        if (delta) {
                            const reasoningChunk = delta.reasoning_content;
                            if (reasoningChunk && onReasoning) {
                                onReasoning(reasoningChunk);
                            }
                            const content = delta.content;
                            if (content) {
                                onChunk(content);
                            }
                        }
                    } catch {
                        // 忽略解析错误
                    }
                }
            }

            // 流结束：通知 onEnd 是否被取消
            await onEnd(this._isCancelled);
        } catch (error: unknown) {
            // AbortError: 如果是用户主动取消，走 onEnd(true) 路径
            if (this._isCancelled) {
                await onEnd(true);
                return;
            }
            if (error instanceof Error && error.name === 'AbortError') {
                await onEnd(true);
                return;
            }
            if (error instanceof Error) {
                throw error;
            }
            throw new Error('未知错误');
        } finally {
            this.reader = null;
        }
    }

    /**
     * 移动端发送路径：用 requestUrl 发请求，返回后解析完整 SSE 文本并按节拍回放。
     * requestUrl 不支持 AbortSignal，取消时通过竞速让调用方立刻收尾并丢弃响应。
     */
    private async sendMessageViaRequestUrl(
        onChunk: (chunk: string) => void,
        onEnd: (cancelled: boolean) => void | Promise<void>,
        onReasoning: ((chunk: string) => void) | undefined,
        opts: SendOptions | undefined,
        searchUsable: boolean,
        buildBody: (withSearch: boolean) => Record<string, unknown>,
    ): Promise<void> {
        const { baseUrl, apiKey } = this.settings;
        const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
        };

        this._isCancelled = false;
        this.abortController = null;
        const cancelHandle: { fire: (() => void) | null } = { fire: null };
        const cancelPromise = new Promise<'cancelled'>((resolve) => {
            cancelHandle.fire = () => resolve('cancelled');
        });
        this.mobileCancel = () => { cancelHandle.fire?.(); };

        const request = async (withSearch: boolean) => {
            const pending = requestUrl({
                url,
                method: 'POST',
                contentType: 'application/json',
                headers,
                body: JSON.stringify(buildBody(withSearch)),
                throw: false,
            })
                .then((response) => ({ ok: true as const, response }))
                .catch((error: unknown) => ({ ok: false as const, error }));
            const first = await Promise.race([pending, cancelPromise]);
            if (first === 'cancelled') return null;
            if (!first.ok) throw first.error;
            return first.response;
        };

        try {
            let response = await request(searchUsable);
            if (!response) {
                await onEnd(true);
                return;
            }
            if ((response.status < 200 || response.status >= 300) && searchUsable) {
                // 检索参数被拒：摘掉检索重发一次，与桌面端 fetch 路径一致
                opts?.onSearchDegraded?.(`${response.status} ${(response.text || '').slice(0, 80)}`);
                if (this._isCancelled) {
                    await onEnd(true);
                    return;
                }
                response = await request(false);
                if (!response) {
                    await onEnd(true);
                    return;
                }
            }
            if (response.status < 200 || response.status >= 300) {
                throw new Error(`API 请求失败 (${response.status}): ${response.text || '未知错误'}`);
            }

            const { reasoning, content } = collectSseText(response.text);
            if (this._isCancelled) {
                await onEnd(true);
                return;
            }
            if (onReasoning && reasoning) {
                const finished = await this.replayText(reasoning, onReasoning);
                if (!finished) {
                    await onEnd(true);
                    return;
                }
            }
            if (content) {
                const finished = await this.replayText(content, onChunk);
                if (!finished) {
                    await onEnd(true);
                    return;
                }
            }
            await onEnd(this._isCancelled);
        } catch (error: unknown) {
            if (this._isCancelled) {
                await onEnd(true);
                return;
            }
            if (error instanceof Error) throw error;
            throw new Error('未知错误');
        } finally {
            this.mobileCancel = null;
            cancelHandle.fire = null;
        }
    }

    /** 把完整文本按节拍分片回放，模拟流式输出；返回 false 表示中途被取消。 */
    private async replayText(text: string, emit: (chunk: string) => void): Promise<boolean> {
        const chars = Array.from(text);
        if (chars.length === 0) return true;
        const chunkCount = Math.min(
            MOBILE_REPLAY_MAX_CHUNKS,
            Math.max(1, Math.ceil(chars.length / 8)),
        );
        const chunkSize = Math.ceil(chars.length / chunkCount);
        for (let i = 0; i < chars.length; i += chunkSize) {
            if (this._isCancelled) return false;
            emit(chars.slice(i, i + chunkSize).join(''));
            await new Promise<void>((resolve) => setTimeout(resolve, MOBILE_REPLAY_TICK_MS));
        }
        return !this._isCancelled;
    }

    cancel(): void {
        this._isCancelled = true;
        // 移动端：立刻结束等待/回放，并收尾（请求本身无法 abort，响应回来后会被丢弃）
        this.mobileCancel?.();
        // cancel reader 会让正在 await 的 read() 返回 { done: true }
        if (this.reader) {
            this.reader.cancel().catch(() => {});
            // 注意：不要立即置 null，finally 中会清理
        }
        // abort 作为后备，确保 fetch 连接断开
        if (this.abortController) {
            this.abortController.abort();
        }
    }
    
    get isCancelled(): boolean {
        return this._isCancelled;
    }
}
