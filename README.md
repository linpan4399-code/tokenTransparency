# Token 透明度测试工具

一款用于测试和分析不同 LLM API token 用量的桌面应用程序。基于 Tauri、React 和 TypeScript 构建。

## 功能特性

- **多模型支持**：支持测试 Claude、GPT、Gemini 等主流模型
- **多格式兼容**：支持 Anthropic Messages、OpenAI Completions/Responses、Google Generative AI、AWS Bedrock 等 API 格式
- **Token 计算**：实时估算输入 token 数量
- **API 测试**：向 LLM API 发送测试请求并查看真实 token 用量
- **历史记录**：保留每次测试的请求/响应详情
- **配置读取**：可自动读取 Claude Code、Codex 等工具的本地配置

## 安装（普通用户）

Windows 用户直接下载安装包，无需任何依赖环境：

**📥 下载地址：[GitHub Releases v1.0.0](https://github.com/linpan4399-code/tokenTransparency/releases/tag/v1.0.0)**

- **安装版**（推荐）：下载 `TokenTransparencyTool_1.0.0_x64-setup.exe`，运行向导完成安装
- **便携版**：下载 `token_transparency_tool_portable.exe`，免安装，直接双击运行

## 使用方法

1. **选择工具**：从下拉菜单选择工具（可自动读取配置），或选「手动输入」手动填写
2. **填写配置**：输入 Base URL、API Key，选择 API 协议格式和模型 ID
3. **输入测试内容**：手动输入，或点击预设按钮快速填入标准测试文本
4. **发送测试**：点击「发送测试」，等待返回结果
5. **查看结果**：查看输入/输出/总计 token 数，点击「查看详情」可查看完整请求和响应 JSON
6. **历史记录**：点击右上角「历史」查看所有测试记录

> ⚠️ 不同模型的 token 分词机制不同，供应商中转站可能有额外的封装、编码或加入辅助信息等，均会影响实际 token 消耗，测试结果仅供参考。

## 故障排查

### API 连接问题
- 确认 API 密钥正确
- 检查 Base URL 格式（如 `https://api.anthropic.com`）
- 确保网络连通

### Token 计算不一致
- 不同模型使用不同分词器，本工具的估算基于通用规则
- 实际 API 返回的 token 数量为准

---

## 开发者说明

### 环境要求
- Node.js 16+
- npm
- Rust（用于 Tauri 编译）

### 开发命令

```bash
# 安装依赖
npm install

# 开发模式（热重载）
npm run dev

# 打包安装程序（MSI + NSIS）
npm run dist:installer
```

### 构建流程
1. Web 构建：`npm run build:web`（Vite）
2. 打包：`npm run dist:installer`（Tauri）

## 许可证

MIT

---

# Token Transparency Tool

A desktop application for testing and analyzing token usage across different LLM APIs. Built with Tauri, React, and TypeScript.

## Features

- **Multi-Model Support**: Test Claude, GPT, Gemini, and other mainstream models
- **Multi-Format Compatibility**: Supports Anthropic Messages, OpenAI Completions/Responses, Google Generative AI, AWS Bedrock, and more
- **Token Estimation**: Real-time input token count estimation
- **API Testing**: Send test requests to LLM APIs and view real token usage
- **History Tracking**: Retain request/response details for every test
- **Config Auto-Load**: Automatically reads local config from Claude Code, Codex, and other tools

## Installation (End Users)

Windows users can download directly — no dependencies required:

**📥 Download: [GitHub Releases v1.0.0](https://github.com/linpan4399-code/tokenTransparency/releases/tag/v1.0.0)**

- **Installer** (recommended): Download `TokenTransparencyTool_1.0.0_x64-setup.exe` and follow the wizard
- **Portable**: Download `token_transparency_tool_portable.exe` — no installation needed, just double-click

## Usage

1. **Select Tool**: Choose a tool from the dropdown (config auto-loaded), or select "手动输入" to enter manually
2. **Fill Config**: Enter Base URL, API Key, select API format and Model ID
3. **Enter Test Content**: Type manually or click a preset button for standard test text
4. **Send Test**: Click "发送测试" and wait for the response
5. **View Results**: See input/output/total token counts; click "查看详情" for full request and response JSON
6. **History**: Click "历史" in the top-right corner to review all past tests

> ⚠️ Token tokenization differs across models. Proxy providers may add extra wrapping, encoding, or auxiliary data that affects actual token consumption. Results are for reference only.

## Troubleshooting

### API Connection Issues
- Verify API key is correct
- Check Base URL format (e.g. `https://api.anthropic.com`)
- Ensure network connectivity

### Token Count Mismatch
- Different models use different tokenizers; this tool uses a general estimation
- The token count returned by the actual API is the authoritative value

---

## For Developers

### Prerequisites
- Node.js 16+
- npm
- Rust (required for Tauri compilation)

### Commands

```bash
# Install dependencies
npm install

# Development mode (hot reload)
npm run dev

# Build installer (MSI + NSIS)
npm run dist:installer
```

### Build Process
1. Web build: `npm run build:web` (Vite)
2. Package: `npm run dist:installer` (Tauri)

## License

MIT
