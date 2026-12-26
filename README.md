# FleurPilot（传彩笔AI）

> An Obsidian AI writing companion built for Chinese users — clean UI, zero learning curve, native Chinese experience.

![Obsidian](https://img.shields.io/badge/Obsidian-1.0+-purple)
![License](https://img.shields.io/badge/license-MIT-green)
[![Release](https://img.shields.io/badge/release-1.5.0-blue)](https://github.com/gibsonchan-5/fleurpilot/releases)

[English](#english) | [中文](#中文)

---

## English

### Why FleurPilot?

Most Obsidian AI plugins are built with English-first users in mind. FleurPilot flips that: **Chinese is the first-class citizen**. From the UI to the AI prompts, every detail is tuned for Chinese writing workflows — while still working beautifully in English, Japanese, and Traditional Chinese.

Compared to Copilot-style plugins, FleurPilot is designed around how Chinese users actually work:

- **Minimal UI, no clutter** — No flashy gradients, no emoji overload, no "AI-looking" interfaces. Clean design inspired by Apple/Linear/Notion aesthetics.
- **Chinese-native experience** — UI labels, skill names, and AI interactions all feel natural in Chinese. Not a translated afterthought.
- **Domestic model support out of the box** — DeepSeek, Qwen (通义千问), GLM (智谱), SiliconFlow (硅基流动) are pre-configured. No hunting for API endpoints.
- **Inline editing that respects your text** — Select, rewrite, preview diff, apply. No copy-paste round-trips to a chat window.
- **Zero configuration pressure** — Pick your provider, enter the API key, start writing. That's it.

### Features

- **AI Chat** — Side panel with streaming responses, context-aware (current note / folder / all notes)
- **Chat / Deep Thinking** — Toggle between quick chat and deep reasoning modes
- **Optional Web Search** — Chat questions can be answered with live retrieval (Qwen/DashScope only): Auto lets the model decide, Forced always searches
- **Inline Editing** — Polish, shorten, expand, translate, proofread selected text directly in the editor
- **Quick Skills** — One-click full-note polish, proofread, and translate (auto-detects Chinese↔English direction)
- **Writing Assistant** — Full-note review, structure analysis, tone analysis, summary generation
- **Right-Click Menu** — Quick AI actions on selected text
- **Multi-Language UI** — Simplified Chinese, Traditional Chinese, English, Japanese

### Supported Model Providers

| Provider | Base URL |
|---|---|
| DeepSeek | `https://api.deepseek.com/v1` |
| Qwen (DashScope) | `https://dashscope.aliyuncs.com/compatible-mode/v1` |
| GLM (ZhiPu) | `https://open.bigmodel.cn/api/paas/v4` |
| SiliconFlow | `https://api.siliconflow.cn/v1` |
| Custom | Any OpenAI-compatible endpoint |

### Installation

> **Desktop and mobile.** Works on desktop Obsidian (Windows / macOS / Linux) and Obsidian Mobile (iOS / Android). On mobile, requests go through Obsidian's `requestUrl` (no CORS restriction), so replies arrive in full first and are then replayed in chunks; stopping generation ends the display immediately but cannot cancel the in-flight request.

**Option A — Manual installation (recommended):**

1. Download `main.js`, `styles.css`, and `manifest.json` from the [latest release](https://github.com/gibsonchan-5/fleurpilot/releases/latest)
2. Create a folder named `fleurpilot` inside your vault's `.obsidian/plugins/` directory
3. Place the three files into that folder
4. Open Obsidian → Settings → Community Plugins → Enable "FleurPilot"
5. Go to plugin settings and enter your API Key

**Option B — Via the Community Plugins browser:**

1. Open Obsidian → Settings → Community Plugins → Turn off Restricted Mode
2. Browse and search for **FleurPilot**, install, then enable
3. Go to plugin settings and enter your API Key

### Build from Source

```bash
git clone https://github.com/gibsonchan-5/fleurpilot.git
cd fleurpilot
npm ci
npm run build
```

---

## 中文

### 为什么选择 FleurPilot（传彩笔AI）？

市面上的 Obsidian AI 插件几乎都以英文用户为第一优先级，中文体验往往是事后补上的翻译。FleurPilot（传彩笔AI）不同——**中文是第一语言**。从界面设计到 AI 交互，每个细节都围绕中文写作场景打磨。

与 Copilot 类插件相比，FleurPilot（传彩笔AI）更贴合国内用户的使用习惯：

- **界面极简，拒绝 AI 味** — 没有渐变特效、没有 emoji 堆砌、没有花哨装饰。设计灵感来自 Apple / Linear / Notion 的克制美学，打开即用，无需学习。
- **中文原生体验** — 界面文案、技能名称、AI 交互语言都是地道的中文，不是机翻产物。繁中、英文、日文同样原生支持。
- **国内模型开箱即用** — DeepSeek、通义千问、智谱 GLM、硅基流动已预置 API 地址，用户只需填入 Key 即可开始使用，不用自己查找接口文档。
- **侵入式编辑，所见即所得** — 选中文本 → 右键改写 → 预览 diff → 一键应用。不用在聊天窗口和编辑器之间来回复制粘贴。
- **零配置压力** — 选模型、填 Key、开始写。三步搞定，没有复杂的参数面板。

### 功能亮点

- **AI 对话** — 侧边栏流式对话，支持携带当前笔记 / 文件夹 / 全部笔记作为上下文；桌面端还可读取 Obsidian 网页标签页（Web viewer）的标题、URL、选中文本与正文作为上下文
- **Chat / 深度思考** — 一键切换普通对话与深度推理模式
- **联网检索（可选）** — 聊天提问可联网检索最新信息，仅通义千问（DashScope）引擎支持；智能档由模型判断，强制档每次必搜
- **侵入式编辑** — 选中文本直接改写（精简、扩写、润色、翻译、校对），编辑器内预览 diff 并应用
- **快捷技能** — 一键全文润色、智能校对、全文翻译（自动识别中英方向）、全文总结；桌面端网页标签页同样可用
- **写作助手** — 全文审读、结构分析、风格分析、内容摘要
- **右键菜单** — 编辑器中选中文本即可快速调用 AI
- **多语言界面** — 简体中文、繁体中文、英文、日文

### 支持模型

| 服务商 | Base URL |
|---|---|
| DeepSeek | `https://api.deepseek.com/v1` |
| 通义千问 (DashScope) | `https://dashscope.aliyuncs.com/compatible-mode/v1` |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` |
| 硅基流动 | `https://api.siliconflow.cn/v1` |
| 自定义 | 任意 OpenAI 兼容接口 |

### 安装

> **支持桌面端与移动端。** 可用于桌面版 Obsidian（Windows / macOS / Linux）以及移动版 Obsidian（iOS / Android）。移动端通过 Obsidian 的 `requestUrl` 发送请求（不受 CORS 限制），回复会先完整取回再分批回放；点击停止可立即结束显示，但无法真正中断已发出的请求。

**方式 A — 手动安装（推荐）：**

1. 从 [最新 Release](https://github.com/gibsonchan-5/fleurpilot/releases/latest) 下载 `main.js`、`styles.css`、`manifest.json` 三个文件
2. 在 vault 的 `.obsidian/plugins/` 目录下创建 `fleurpilot` 文件夹
3. 将三个文件放入该文件夹
4. 打开 Obsidian → 设置 → 社区插件 → 启用「FleurPilot（传彩笔AI）」
5. 进入插件设置，填入 API Key

**方式 B — 通过社区插件浏览安装：**

1. 打开 Obsidian → 设置 → 社区插件 → 关闭「受限模式」
2. 浏览并搜索 **FleurPilot**，安装后启用
3. 进入插件设置，填入 API Key

### 从源码构建

```bash
git clone https://github.com/gibsonchan-5/fleurpilot.git
cd fleurpilot
npm ci
npm run build
```

## ⚠️ Security

By default the API Key lives in your **system keychain** via Obsidian's `secretStorage` (setting: *Key storage* → "System keychain (recommended)"), so it never enters the synced `data.json`. Only when the keychain is unavailable — or you deliberately choose the "data.json" option — is it written to the plugin's `data.json` inside your vault; keep that in mind when syncing or sharing the vault. If a keychain write fails while the keychain mode is selected, the plugin keeps the key in plain text so it is never lost, shows a notice, and reflects the actual fallback state in the settings description.

The API Base URL **must use HTTPS** (plain HTTP is only accepted for `localhost` / `127.0.0.1` / `[::1]` debugging endpoints), so the API key and note content are never sent in clear text.

Note content (including the current note / selected folder notes used as context) is sent **only** to the LLM API endpoint you configure (e.g. DeepSeek, Qwen, GLM, SiliconFlow, or a custom endpoint). Chat context is capped: the active note is excerpted to about 12,000 characters and total context to about 20,000 characters; inline editing attaches at most 12,000 characters of context; the Writing Assistant commands send the whole note. No telemetry, analytics, or third-party tracking is included.

On desktop, when you select the current web page as chat context, the plugin reads the title, URL, selected text and body of the Obsidian web viewer tab (via the tab's Electron `<webview>`) and sends them to your configured LLM endpoint along with your message; the web page body is capped at about 12,000 characters and the selected text at 2,000 characters. This is off-switchable in settings ("Read web page tabs"), only runs for tabs you explicitly use as context, and is unavailable on mobile. Web page content may include information from sites you are logged into — only use this context for tabs you are comfortable sending to your model provider.

Chat history saved as notes is stored in **plain text** inside your vault (and therefore syncs with the vault); the generated file name includes the first 30 characters of the first question. Model output is rendered through Obsidian's Markdown renderer, so remote images or links inside output may be loaded by Obsidian — disable "Display remote images" in Obsidian if you want to avoid those requests. On mobile, stopping generation ends the display immediately, but the in-flight `requestUrl` request may still finish in the background.

> API Key 默认存在**系统钥匙串**（设置项「密钥保存位置」→「系统钥匙串（推荐）」，走 Obsidian 的 `secretStorage`），不会写进会随同步外流的 `data.json`。仅当钥匙串不可用、或你主动改选「data.json（随 vault 同步）」时，才存在库内插件的 `data.json`，此时请注意同步与分享范围。若钥匙串模式下写入失败，插件会保留明文以免丢失密钥、弹出提示，并在设置页如实显示当前实际存储位置。
>
> API Base URL **必须使用 HTTPS**（仅 `localhost` / `127.0.0.1` / `[::1]` 本地调试端点允许 HTTP），避免 API Key 与笔记内容明文传输。
>
> 笔记内容（含作为上下文的当前笔记 / 所选文件夹笔记）**仅**发送至你在设置中配置的 LLM API 地址（如 DeepSeek、通义千问、智谱、硅基流动或自定义端点）。上下文体量受限：聊天时当前笔记节选约 1.2 万字符、上下文合计上限约 2 万字符；内联编辑最多携带 1.2 万字符上下文；写作助手命令会发送整篇笔记。本插件不含任何遥测、统计或第三方追踪代码。
>
> 桌面端选择网页标签页作为聊天上下文时，插件会通过该标签页的 Electron `<webview>` 读取网页标题、URL、选中文本与正文，并随消息一起发送至你配置的 LLM 地址；网页正文外发上限约 1.2 万字符、选中文本上限 2000 字符。该能力可在设置中关闭（「读取网页标签页上下文」），仅对你主动选作上下文的网页标签页生效，移动端不可用。网页内容可能来自你已登录的站点，请只对愿意发送给模型服务商的标签页使用该上下文。
>
> 保存为笔记的对话历史会以**明文**存放在 vault 内（因此会随 vault 同步），文件名包含首条提问前 30 个字符。模型输出通过 Obsidian 的 Markdown 渲染器显示，输出中的远程图片或链接可能由 Obsidian 加载——如不希望产生这些请求，可在 Obsidian 中关闭「显示远程图片」。移动端点击停止会立即结束显示，但已发出的 `requestUrl` 请求仍可能在后台完成。

---

## License

MIT License. See [LICENSE](LICENSE) for details.
