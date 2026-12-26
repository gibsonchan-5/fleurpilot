// core/web-viewer-context.ts — 读取 Obsidian 内建网页标签页（Web viewer）内容
//
// Obsidian 的 Web viewer 属于内部核心插件（"webviewer"），公开的 obsidian.d.ts 没有导出
// 它的视图类型，但运行时视图类型固定为 'webviewer'，视图内部持有一个 Electron
// <webview> 元素，可通过 executeJavaScript 在页面里读取标题 / URL / 选中文本 / 正文。
// 这里所有入口都做了逐级兜底：读不到就返回 null，不影响插件其余功能。
import { App, Platform, WorkspaceLeaf } from 'obsidian';

/** Obsidian 网页标签页的视图类型（内部常量）。 */
export const WEB_VIEWER_VIEW_TYPE = 'webviewer';

/** 网页正文外发上限（字符），由聊天视图统一裁剪。 */
export const WEB_PAGE_CONTEXT_LIMIT = 12000;
/** 网页选中文本外发上限（字符）。 */
export const WEB_PAGE_SELECTION_LIMIT = 2000;
/** 单次从网页取回的正文原始上限（字符），之后再由聊天视图裁剪。 */
const WEB_PAGE_RAW_TEXT_LIMIT = 60000;
/** 读取网页内容的超时（毫秒）：超时按读取失败处理，避免发送消息被卡住。 */
const WEB_PAGE_READ_TIMEOUT_MS = 4000;

export interface WebPageContent {
    title: string;
    url: string;
    selectedText: string;
    bodyText: string;
}

interface WebviewElement extends HTMLElement {
    executeJavaScript?: (code: string) => Promise<unknown>;
}

interface WebviewerViewLike {
    getState?: () => unknown;
    webview?: WebviewElement;
}

interface ProbeResult {
    title?: unknown;
    url?: unknown;
    selected?: unknown;
    text?: unknown;
}

const PROBE_SCRIPT = `(() => {
    try {
        const selection = window.getSelection ? window.getSelection() : null;
        const body = document.body ? (document.body.innerText || document.body.textContent || '') : '';
        return {
            title: String(document.title || ''),
            url: String(location.href || ''),
            selected: String(selection || '').slice(0, ${WEB_PAGE_SELECTION_LIMIT}),
            text: String(body).slice(0, ${WEB_PAGE_RAW_TEXT_LIMIT}),
        };
    } catch (e) {
        return null;
    }
})()`;

/** 网页标签页仅在桌面端（Electron）可用；移动端没有 Electron <webview>。 */
export function isWebViewerSupported(): boolean {
    return !Platform.isMobile;
}

/** 该叶子是否为 Obsidian 网页标签页。 */
export function isWebViewerLeaf(leaf: WorkspaceLeaf | null | undefined): leaf is WorkspaceLeaf {
    if (!leaf) return false;
    try {
        return leaf.view?.getViewType?.() === WEB_VIEWER_VIEW_TYPE;
    } catch {
        return false;
    }
}

/** 从网页标签页自身状态里取标题与 URL（不执行页面脚本，页签未加载时也能拿到）。 */
export function getWebViewerState(leaf: WorkspaceLeaf): { title: string; url: string } {
    const asRecord = (value: unknown): Record<string, unknown> | undefined =>
        value && typeof value === 'object' ? value as Record<string, unknown> : undefined;
    let live: Record<string, unknown> | undefined;
    try {
        live = asRecord((leaf.view as unknown as WebviewerViewLike | undefined)?.getState?.());
    } catch { live = undefined; }
    let persisted: Record<string, unknown> | undefined;
    try {
        persisted = asRecord(leaf.getViewState()?.state);
    } catch { persisted = undefined; }
    const pick = (key: 'title' | 'url'): string => {
        for (const source of [live, persisted]) {
            const value = source?.[key];
            if (typeof value !== 'string') continue;
            const trimmed = value.trim();
            if (!isPlaceholderValue(trimmed)) return trimmed;
        }
        return '';
    };
    return { title: pick('title'), url: pick('url') };
}

/** 当前激活的叶子若是网页标签页则返回它。 */
export function getActiveWebViewerLeaf(app: App): WorkspaceLeaf | null {
    const leaf = app.workspace.activeLeaf;
    return isWebViewerLeaf(leaf) ? leaf : null;
}

interface LeafWithActiveTime {
    activeTime?: unknown;
}

/** 最近激活的「导航类」标签页（笔记 / 网页 / PDF 等），口径同 Obsidian getActiveFileView。 */
function getMostRecentNavigationLeaf(app: App): WorkspaceLeaf | null {
    let best: WorkspaceLeaf | null = null;
    let bestTime = -Infinity;
    try {
        app.workspace.iterateAllLeaves((leaf) => {
            if (!leaf?.view?.navigation) return;
            const raw = (leaf as unknown as LeafWithActiveTime).activeTime;
            const time = typeof raw === 'number' ? raw : 0;
            if (!best || time > bestTime) {
                best = leaf;
                bestTime = time;
            }
        });
    } catch { /* ignore */ }
    return best;
}

/**
 * 判定聊天发送时的「当前网页」：
 * - 当前激活的叶子就是网页标签页；
 * - 当前焦点不在文件类标签页（例如点在聊天面板 / 侧边栏）时，回退到最近激活的
 *   导航标签页（与 Obsidian getActiveFileView 的取法一致），它是网页标签页才算。
 */
export function getCurrentWebViewerLeaf(app: App): WorkspaceLeaf | null {
    const active = getActiveWebViewerLeaf(app);
    if (active) return active;
    const activeLeaf = app.workspace.activeLeaf;
    try {
        if (activeLeaf && activeLeaf.view?.navigation) return null;
    } catch {
        return null;
    }
    const recent = getMostRecentNavigationLeaf(app);
    return isWebViewerLeaf(recent) ? recent : null;
}

/**
 * 查找用于读取的网页标签页：
 * 1. 当前激活的网页标签页；
 * 2. 上次激活且仍存在的网页标签页；
 * 3. 任意已加载的网页标签页（优先非延迟加载）。
 */
export function getTargetWebViewerLeaf(app: App, preferred?: WorkspaceLeaf | null): WorkspaceLeaf | null {
    const active = getActiveWebViewerLeaf(app);
    if (active) return active;

    let leaves: WorkspaceLeaf[] = [];
    try {
        leaves = app.workspace.getLeavesOfType(WEB_VIEWER_VIEW_TYPE);
    } catch {
        leaves = [];
    }
    if (leaves.length === 0) return null;

    const candidates: WorkspaceLeaf[] = [];
    if (preferred) candidates.push(preferred);
    for (const leaf of leaves) {
        if (!candidates.includes(leaf)) candidates.push(leaf);
    }
    return candidates.find((leaf) => isWebViewerLeaf(leaf) && !leaf.isDeferred)
        ?? candidates.find((leaf) => isWebViewerLeaf(leaf))
        ?? null;
}

/** 读取网页标签页的标题、URL、选中文本与正文；读不到返回 null。 */
export async function readWebPageContent(leaf: WorkspaceLeaf): Promise<WebPageContent | null> {
    if (!isWebViewerSupported() || !isWebViewerLeaf(leaf)) return null;

    const meta = getWebViewerState(leaf);
    const probe = await probeWebPage(leaf);
    if (!probe && !meta.title && !meta.url) return null;

    const title = firstMeaningful(probe?.title, meta.title);
    const url = firstMeaningful(probe?.url, meta.url);
    const selectedText = typeof probe?.selected === 'string' ? probe.selected.trim() : '';
    const rawBody = typeof probe?.text === 'string' ? probe.text : '';
    if (!title && !url && !selectedText && !rawBody.trim()) return null;

    return {
        title,
        url,
        selectedText: selectedText.slice(0, WEB_PAGE_SELECTION_LIMIT),
        bodyText: rawBody,
    };
}

/** 在页面主世界执行只读探针，带超时保护。 */
async function probeWebPage(leaf: WorkspaceLeaf): Promise<ProbeResult | null> {
    const webview = findWebviewElement(leaf);
    if (!webview || typeof webview.executeJavaScript !== 'function') return null;

    let timer = 0;
    const timeout = new Promise<null>((resolve) => {
        timer = window.setTimeout(() => resolve(null), WEB_PAGE_READ_TIMEOUT_MS);
    });
    try {
        const call = Promise.resolve(webview.executeJavaScript(PROBE_SCRIPT));
        const result = await Promise.race([call, timeout]);
        if (result && typeof result === 'object') return result as ProbeResult;
        return null;
    } catch {
        return null;
    } finally {
        window.clearTimeout(timer);
    }
}

function findWebviewElement(leaf: WorkspaceLeaf): WebviewElement | null {
    try {
        const containerEl = leaf.view?.containerEl;
        const dom = containerEl?.querySelector('webview') as WebviewElement | null;
        if (dom && typeof dom.executeJavaScript === 'function') return dom;
    } catch { /* ignore */ }
    try {
        const view = leaf.view as unknown as WebviewerViewLike | undefined;
        if (view?.webview && typeof view.webview.executeJavaScript === 'function') return view.webview;
    } catch { /* ignore */ }
    return null;
}

function isPlaceholderValue(value: string): boolean {
    return !value || value === 'data:text/plain,' || value === 'about:blank';
}

function firstMeaningful(probeValue: unknown, fallback: string): string {
    if (typeof probeValue === 'string') {
        const trimmed = probeValue.trim();
        if (!isPlaceholderValue(trimmed)) return trimmed;
    }
    return fallback;
}
