import React, { useEffect, useMemo, useState } from 'react';
import './App.css';
import { desktopApi } from './desktop';

const TOOLS = ['手动输入', 'Claude Code', 'Codex', 'OpenCode', 'OpenClaw'];
const TEST_SIZES = [1, 8, 16, 32];
const TEST_PROMPTS: Record<number, string> = {
  1: 'Hi',
  8: 'Hello, how are you today?',
  16: 'Hello, I would like to ask you a question about how to use this tool effectively.',
  32: 'Good morning! I hope you are having a wonderful day. I wanted to reach out and ask if you could help me understand how token counting works in language models.'
};
const API_FORMATS = ['Anthropic Messages', 'OpenAI Completions', 'OpenAI Responses', 'Google Generative AI', 'AWS Bedrock'];

const countTokensByPieces = (text: string): number => {
  if (!text) return 0;
  const matches = text.match(/[A-Za-z0-9_]+|[\u4e00-\u9fff]|[\u{1F300}-\u{1FAFF}]|[^\sA-Za-z0-9_\u4e00-\u9fff]/gu);
  return matches ? matches.length : 0;
};

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const renderHighlightedJson = (jsonText: string, highlightText: string) => {
  if (!highlightText) return jsonText;
  const parts = jsonText.split(new RegExp(`(${escapeRegExp(highlightText)})`, 'g'));
  return parts.map((part, index) =>
    part === highlightText ? <span key={index} className="json-highlight">{part}</span> : part
  );
};

const extractContentFromChunk = (chunk: any, apiFormat: string): string => {
  if (!chunk) return '';
  if (apiFormat === 'Anthropic Messages') {
    if (chunk.type === 'content_block_delta') return chunk.delta?.text || '';
    if (chunk.type === 'message_start') return '';
    return '';
  }
  if (apiFormat === 'OpenAI Completions') return chunk.choices?.[0]?.delta?.content || '';
  if (apiFormat === 'OpenAI Responses') return chunk.output?.[0]?.content?.[0]?.text || chunk.delta || '';
  if (apiFormat === 'Google Generative AI') return chunk.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (apiFormat === 'AWS Bedrock') return chunk.output?.message?.content?.[0]?.text || chunk.delta?.text || '';
  return '';
};

const buildRequest = ({ apiFormat, baseURL, apiKey, modelId, customInput }: any) => {
  const cleanBase = baseURL.replace(/\/+$/, '');
  let body: any = {};
  let url = '';
  let headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  switch (apiFormat) {
    case 'Anthropic Messages':
      body = { model: modelId, max_tokens: 1024, stream: true, messages: [{ role: 'user', content: customInput }] };
      url = cleanBase.includes('/v1') ? `${cleanBase}/messages` : `${cleanBase}/v1/messages`;
      headers['x-api-key'] = apiKey;
      headers['anthropic-version'] = '2023-06-01';
      break;
    case 'OpenAI Completions':
      body = { model: modelId, max_tokens: 1024, stream: true, messages: [{ role: 'user', content: customInput }] };
      url = cleanBase.endsWith('/v1') ? `${cleanBase}/chat/completions` : `${cleanBase}/v1/chat/completions`;
      headers['Authorization'] = `Bearer ${apiKey}`;
      break;
    case 'OpenAI Responses':
      body = { model: modelId, stream: true, input: customInput };
      url = cleanBase.endsWith('/v1') ? `${cleanBase}/responses` : `${cleanBase}/v1/responses`;
      headers['Authorization'] = `Bearer ${apiKey}`;
      break;
    case 'Google Generative AI':
      body = { contents: [{ parts: [{ text: customInput }] }], generationConfig: { maxOutputTokens: 1024 } };
      url = `${cleanBase}/v1beta/models/${modelId}:streamGenerateContent?key=${apiKey}`;
      break;
    case 'AWS Bedrock':
      body = { modelId, messages: [{ role: 'user', content: [{ text: customInput }] }], inferenceConfig: { maxTokens: 1024 } };
      url = `${cleanBase}/model/${modelId}/converse-stream`;
      headers['Authorization'] = `Bearer ${apiKey}`;
      break;
  }

  return { url, headers, body };
};

export const App: React.FC = () => {
  const [selectedTool, setSelectedTool] = useState('手动输入');
  const [baseURL, setBaseURL] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [modelId, setModelId] = useState('claude-3-5-sonnet-20241022');
  const [apiFormat, setApiFormat] = useState('Anthropic Messages');
  const [customInput, setCustomInput] = useState('');
  const [activePreset, setActivePreset] = useState<number | null>(null);
  const [inputTokens, setInputTokens] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resultView, setResultView] = useState(false);
  const [configStatus, setConfigStatus] = useState('');
  const [result, setResult] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedItem, setSelectedItem] = useState<any>(null);

  useEffect(() => {
    setInputTokens(countTokensByPieces(customInput));
  }, [customInput]);

  useEffect(() => {
    (async () => {
      try {
        const cfg = await desktopApi.getConfig();
        if (cfg.apiKey) setApiKey(cfg.apiKey);
        if (cfg.baseURL) setBaseURL(cfg.baseURL);
        if (cfg.modelId) setModelId(cfg.modelId);
        if (cfg.apiFormat) setApiFormat(cfg.apiFormat);
      } catch {}
    })();
  }, []);

  const handleToolChange = async (tool: string) => {
    setSelectedTool(tool);
    setConfigStatus('');
    if (tool === '手动输入') return;
    try {
      const cfg = await desktopApi.loadToolConfig(tool);
      if (cfg.success) {
        setApiKey(cfg.apiKey || '');
        setBaseURL(cfg.baseURL || '');
        setConfigStatus(cfg.baseURL ? `已读取 ${tool} 配置成功\n地址: ${cfg.baseURL}` : `已读取 ${tool} 配置成功`);
      } else {
        setConfigStatus(`未找到 ${tool} 配置`);
      }
    } catch {
      setConfigStatus(`读取 ${tool} 配置失败`);
    }
  };

  const handlePresetClick = (size: number) => {
    setActivePreset(size);
    setCustomInput(TEST_PROMPTS[size]);
    setResult(null);
    setResultView(false);
  };

  const maskedRequestPreview = useMemo(() => {
    const { url, headers, body } = buildRequest({ apiFormat, baseURL, apiKey, modelId, customInput });
    const safeHeaders = { ...headers } as any;
    if (safeHeaders['x-api-key']) safeHeaders['x-api-key'] = '***';
    if (safeHeaders['Authorization']) safeHeaders['Authorization'] = 'Bearer ***';
    return JSON.stringify({ url, headers: safeHeaders, body }, null, 2);
  }, [apiFormat, baseURL, apiKey, modelId, customInput]);

  const handleSendTest = async () => {
    if (!customInput || !baseURL || !apiKey) {
      setConfigStatus('请先填写地址、令牌和测试内容');
      return;
    }

    const fixedInputTokens = inputTokens;
    const payload = buildRequest({ apiFormat, baseURL, apiKey, modelId, customInput });

    setLoading(true);
    setResultView(true);
    setResult(null);

    try {
      await desktopApi.saveConfig({ apiKey, baseURL, modelId, apiFormat });
      const res = await desktopApi.sendRequest(payload);

      let responseJSON = res.rawText;
      let outputText = '';

      if (res.rawText.includes('data: ')) {
        const lines = res.rawText.split(/\r?\n/);
        const chunks: any[] = [];
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const raw = line.slice(6).trim();
          if (!raw || raw === '[DONE]') continue;
          try {
            const parsed = JSON.parse(raw);
            chunks.push(parsed);
            outputText += extractContentFromChunk(parsed, apiFormat);
          } catch {}
        }
        responseJSON = JSON.stringify(chunks, null, 2);
      } else {
        try {
          const parsed = JSON.parse(res.rawText);
          responseJSON = JSON.stringify(parsed, null, 2);
          outputText = extractContentFromChunk(parsed, apiFormat) || JSON.stringify(parsed);
        } catch {
          outputText = res.rawText;
        }
      }

      const outputTokens = countTokensByPieces(outputText);
      const item = {
        id: Date.now(),
        tool: selectedTool,
        apiFormat,
        inputTokens: fixedInputTokens,
        outputTokens,
        totalTokens: fixedInputTokens + outputTokens,
        status: res.ok ? 'success' : 'error',
        requestJSON: maskedRequestPreview,
        responseJSON,
        outputContent: outputText,
        timestamp: new Date().toLocaleString('zh-CN'),
      };

      setResult(item);
      setHistory((prev) => [item, ...prev]);
    } catch (error) {
      const item = {
        id: Date.now(),
        tool: selectedTool,
        apiFormat,
        inputTokens: fixedInputTokens,
        outputTokens: 0,
        totalTokens: fixedInputTokens,
        status: 'error',
        requestJSON: maskedRequestPreview,
        responseJSON: JSON.stringify({ error: (error as Error).message }, null, 2),
        outputContent: '',
        timestamp: new Date().toLocaleString('zh-CN'),
      };
      setResult(item);
      setHistory((prev) => [item, ...prev]);
    } finally {
      setLoading(false);
    }
  };

  if (showHistory) {
    return (
      <div className="app">
        <div className="header compact-header">
          <button className="back-btn" onClick={() => setShowHistory(false)}>← 返回</button>
          <h1>历史记录</h1>
        </div>
        <div className="content history-page">
          {history.length === 0 ? <div className="empty">暂无记录</div> : history.map((item) => (
            <div key={item.id} className="history-item" onClick={() => setSelectedItem(item)}>
              <div className="history-item-header">
                <span className="history-tool">{item.tool}</span>
                <span className={`history-status ${item.status}`}>{item.status === 'success' ? '成功' : '失败'}</span>
              </div>
              <div className="history-item-tokens">
                输入 <span className="token-highlight">{item.inputTokens}</span> · 输出 <span className="token-highlight">{item.outputTokens}</span> · 总计 <span className="token-highlight">{item.totalTokens}</span>
              </div>
              <div className="history-item-time">{item.timestamp}</div>
            </div>
          ))}
        </div>
        {selectedItem && (
          <div className="modal-overlay" onClick={() => setSelectedItem(null)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>测试详情</h3>
                <button className="close-btn" onClick={() => setSelectedItem(null)}>×</button>
              </div>
              <div className="modal-body">
                <div className="detail-tokens">
                  <div className="detail-token-item"><span className="detail-label">输入</span><span className="detail-value">{selectedItem.inputTokens}</span></div>
                  <div className="detail-token-item"><span className="detail-label">输出</span><span className="detail-value">{selectedItem.outputTokens}</span></div>
                  <div className="detail-token-item"><span className="detail-label">总计</span><span className="detail-value">{selectedItem.totalTokens}</span></div>
                </div>
                <div className="json-section"><h4>请求 JSON</h4><pre>{renderHighlightedJson(selectedItem.requestJSON, TEST_PROMPTS[activePreset || 0] || customInput)}</pre></div>
                <div className="json-section"><h4>响应 JSON</h4><pre>{renderHighlightedJson(selectedItem.responseJSON, selectedItem.outputContent || '')}</pre></div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (resultView) {
    return (
      <div className="app result-screen-app">
        <div className={`result-screen ${loading ? 'waiting' : ''}`}>
          {loading ? (
            <>
              <div className="big-spinner"></div>
              <div className="waiting-title">正在等待返回结果</div>
              <div className="waiting-subtitle">正在发送流式请求，请稍候…</div>
            </>
          ) : result && (
            <>
              <div className={`result-status-big ${result.status}`}>{result.status === 'success' ? '成功' : '失败'}</div>
              <div className="result-panel-large">
                <div className="panel-item"><span>输入</span><strong>{result.inputTokens}</strong></div>
                <div className="panel-item"><span>输出</span><strong>{result.outputTokens}</strong></div>
                <div className="panel-item"><span>累计</span><strong>{result.totalTokens}</strong></div>
              </div>
              <div className="result-actions">
                <button className="btn-detail large" onClick={() => setSelectedItem(result)}>查看详情</button>
                <button className="btn-back-main" onClick={() => { setResultView(false); setResult(null); }}>返回重新测试</button>
              </div>
            </>
          )}
        </div>
        {selectedItem && (
          <div className="modal-overlay" onClick={() => setSelectedItem(null)}>
            <div className="modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h3>测试详情</h3>
                <button className="close-btn" onClick={() => setSelectedItem(null)}>×</button>
              </div>
              <div className="modal-body">
                <div className="detail-tokens">
                  <div className="detail-token-item"><span className="detail-label">输入</span><span className="detail-value">{selectedItem.inputTokens}</span></div>
                  <div className="detail-token-item"><span className="detail-label">输出</span><span className="detail-value">{selectedItem.outputTokens}</span></div>
                  <div className="detail-token-item"><span className="detail-label">总计</span><span className="detail-value">{selectedItem.totalTokens}</span></div>
                </div>
                <div className="json-section"><h4>请求 JSON</h4><pre>{renderHighlightedJson(selectedItem.requestJSON, TEST_PROMPTS[activePreset || 0] || customInput)}</pre></div>
                <div className="json-section"><h4>响应 JSON</h4><pre>{renderHighlightedJson(selectedItem.responseJSON, selectedItem.outputContent || '')}</pre></div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="app">
      <div className="header">
        <h1>Token 透明度测试</h1>
        <button className="history-btn" onClick={() => setShowHistory(true)}>历史 ({history.length})</button>
      </div>

      <div className="content main-form">
        <div className="section">
          <label className="section-label">选择工具</label>
          <select value={selectedTool} onChange={(e) => handleToolChange(e.target.value)} className="select">
            {TOOLS.map((tool) => <option key={tool} value={tool}>{tool}</option>)}
          </select>
        </div>

        {configStatus && (
          <div className={`config-status ${configStatus.includes('未找到') || configStatus.includes('失败') || configStatus.includes('请先') ? 'error' : 'success'}`}>{configStatus}</div>
        )}

        <div className="manual-config">
          <input type="url" value={baseURL} onChange={(e) => setBaseURL(e.target.value)} placeholder="Base URL" className="input" autoComplete="off" autoCapitalize="off" spellCheck={false} name="token-base-url" />
          <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="API Key / 令牌" className="input" autoComplete="new-password" autoCapitalize="off" spellCheck={false} name="token-api-key" />
        </div>

        <div className="section">
          <label className="section-label">API 协议格式</label>
          <select value={apiFormat} onChange={(e) => setApiFormat(e.target.value)} className="select">
            {API_FORMATS.map((format) => <option key={format} value={format}>{format}</option>)}
          </select>
        </div>

        <div className="section">
          <label className="section-label">模型 ID</label>
          <input type="text" value={modelId} onChange={(e) => setModelId(e.target.value)} placeholder="输入模型ID" className="input" />
        </div>

        <div className="section">
          <label className="section-label">预设 Token</label>
          <div className="preset-buttons">
            {TEST_SIZES.map((size) => (
              <button key={size} className={`btn-preset ${activePreset === size ? 'active' : ''}`} onClick={() => handlePresetClick(size)}>{size}</button>
            ))}
          </div>
        </div>

        <div className="section">
          <label className="section-label">测试内容 {inputTokens > 0 && <span className="token-badge">~{inputTokens} TOKEN</span>}</label>
          <textarea value={customInput} onChange={(e) => { setCustomInput(e.target.value); setActivePreset(null); }} placeholder="输入测试内容或点击预设按钮..." rows={4} className="textarea" />
        </div>

        <div className="disclaimer-notice">
          <span className="disclaimer-icon">⚠</span>
          <span className="disclaimer-text">不同模型的 token 分词机制不同，供应商中转站可能有额外的封装、编码或加入辅助信息等，均会影响实际 token 消耗，测试结果仅供参考。</span>
        </div>

        <button className="btn-send" onClick={handleSendTest} disabled={loading || !customInput}>发送测试</button>
      </div>
    </div>
  );
};
