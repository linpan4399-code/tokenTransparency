import { invoke, isTauri } from '@tauri-apps/api/core';

export interface LoadedToolConfig {
  apiKey: string;
  baseURL: string;
  configPath: string;
  success: boolean;
}

export interface SavedConfig {
  apiKey: string;
  baseURL: string;
  modelId?: string;
  apiFormat?: string;
}

export interface RequestPayload {
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

export interface RequestResult {
  ok: boolean;
  status: number;
  statusText: string;
  rawText: string;
  headers: Record<string, string>;
}

const ensureTauri = () => {
  if (!isTauri()) {
    throw new Error('当前运行环境不是 Tauri');
  }
};

const normalizeLoadedToolConfig = (value: any): LoadedToolConfig => ({
  apiKey: value?.apiKey || '',
  baseURL: value?.baseURL || value?.baseUrl || '',
  configPath: value?.configPath || '',
  success: Boolean(value?.success),
});

const normalizeSavedConfig = (value: any): SavedConfig => ({
  apiKey: value?.apiKey || '',
  baseURL: value?.baseURL || value?.baseUrl || '',
  modelId: value?.modelId || '',
  apiFormat: value?.apiFormat || '',
});

const normalizeRequestResult = (value: any): RequestResult => ({
  ok: Boolean(value?.ok),
  status: typeof value?.status === 'number' ? value.status : 0,
  statusText: value?.statusText || value?.status_text || '',
  rawText: value?.rawText || value?.raw_text || '',
  headers: value?.headers || {},
});

export const desktopApi = {
  async loadToolConfig(toolName: string): Promise<LoadedToolConfig> {
    ensureTauri();
    return normalizeLoadedToolConfig(await invoke('load_tool_config', { toolName }));
  },

  async saveConfig(config: SavedConfig): Promise<boolean> {
    ensureTauri();
    return invoke<boolean>('save_config', { config });
  },

  async getConfig(): Promise<SavedConfig> {
    ensureTauri();
    return normalizeSavedConfig(await invoke('get_config'));
  },

  async sendRequest(payload: RequestPayload): Promise<RequestResult> {
    ensureTauri();
    return normalizeRequestResult(await invoke('send_request', { payload }));
  },
};
