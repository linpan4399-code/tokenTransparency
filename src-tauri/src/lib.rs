use reqwest::header::{HeaderMap, HeaderName, HeaderValue, USER_AGENT};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::HashMap, fs, path::{Path, PathBuf}};
use tauri::Manager;

const APP_DIR_NAME: &str = "Token Transparency Tool";
const CONFIG_FILE_NAME: &str = "config.json";
const CHROME_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ToolConfigResult {
  api_key: String,
  #[serde(rename = "baseURL")]
  base_url: String,
  config_path: String,
  success: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AppConfig {
  api_key: String,
  #[serde(rename = "baseURL", alias = "baseUrl")]
  base_url: String,
  model_id: String,
  api_format: String,
}

impl Default for AppConfig {
  fn default() -> Self {
    Self {
      api_key: String::new(),
      base_url: String::new(),
      model_id: String::new(),
      api_format: "Anthropic Messages".to_string(),
    }
  }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct RequestPayload {
  url: String,
  headers: HashMap<String, String>,
  body: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RequestResult {
  ok: bool,
  status: u16,
  status_text: String,
  raw_text: String,
  headers: HashMap<String, String>,
}

fn safe_json_read(path: &Path) -> Option<Value> {
  fs::read_to_string(path).ok().and_then(|content| serde_json::from_str(&content).ok())
}

fn first_non_empty(values: &[Option<String>]) -> String {
  values
    .iter()
    .flatten()
    .map(|value| value.trim())
    .find(|value| !value.is_empty())
    .unwrap_or_default()
    .to_string()
}

fn string_from_object(value: &Value, key: &str) -> Option<String> {
  value.get(key).and_then(Value::as_str).map(ToString::to_string)
}

fn config_base_dir() -> Result<PathBuf, String> {
  let app_data = std::env::var("APPDATA").map_err(|_| "未找到 APPDATA 环境变量".to_string())?;
  let dir = PathBuf::from(app_data).join(APP_DIR_NAME);
  fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
  Ok(dir)
}

fn config_file_path() -> Result<PathBuf, String> {
  Ok(config_base_dir()?.join(CONFIG_FILE_NAME))
}

fn read_app_config() -> AppConfig {
  let Ok(path) = config_file_path() else {
    return AppConfig::default();
  };

  safe_json_read(&path)
    .and_then(|value| serde_json::from_value::<AppConfig>(value).ok())
    .unwrap_or_default()
}

fn write_app_config(config: &AppConfig) -> Result<(), String> {
  let path = config_file_path()?;
  let content = serde_json::to_string_pretty(config).map_err(|error| error.to_string())?;
  fs::write(path, content).map_err(|error| error.to_string())
}

fn success_result(api_key: String, base_url: String, config_path: PathBuf) -> ToolConfigResult {
  ToolConfigResult {
    api_key,
    base_url,
    config_path: config_path.to_string_lossy().to_string(),
    success: true,
  }
}

fn empty_tool_result() -> ToolConfigResult {
  ToolConfigResult {
    api_key: String::new(),
    base_url: String::new(),
    config_path: String::new(),
    success: false,
  }
}

fn load_claude_code_config(user_home: &Path) -> Option<ToolConfigResult> {
  let config_path = user_home.join(".claude").join("settings.json");
  let config = safe_json_read(&config_path)?;
  let env = config.get("env")?;
  let api_key = first_non_empty(&[
    string_from_object(env, "ANTHROPIC_AUTH_TOKEN"),
    string_from_object(env, "ANTHROPIC_API_KEY"),
  ]);
  let base_url = first_non_empty(&[string_from_object(env, "ANTHROPIC_BASE_URL")]);
  if api_key.is_empty() && base_url.is_empty() {
    None
  } else {
    Some(success_result(api_key, base_url, config_path))
  }
}

fn load_codex_config(user_home: &Path) -> Option<ToolConfigResult> {
  let auth_path = user_home.join(".codex").join("auth.json");
  let auth = safe_json_read(&auth_path);
  let api_key = first_non_empty(&[
    auth.as_ref().and_then(|value| string_from_object(value, "OPENAI_API_KEY")),
    auth.as_ref().and_then(|value| string_from_object(value, "apiKey")),
    auth.as_ref().and_then(|value| string_from_object(value, "api_key")),
  ]);

  let state_path = user_home.join(".codex").join(".codex-global-state.json");
  let state = safe_json_read(&state_path);
  let base_url = first_non_empty(&[
    std::env::var("OPENAI_BASE_URL").ok(),
    state.as_ref().and_then(|value| string_from_object(value, "customOpenAIBaseURL")),
    state.as_ref().and_then(|value| string_from_object(value, "openaiBaseURL")),
    state.as_ref().and_then(|value| string_from_object(value, "apiBaseUrl")),
  ]);

  if api_key.is_empty() && base_url.is_empty() {
    None
  } else {
    let config_path = if !api_key.is_empty() { auth_path } else { state_path };
    Some(success_result(api_key, base_url, config_path))
  }
}

fn load_open_code_config(user_home: &Path, app_data: &Path) -> Option<ToolConfigResult> {
  let candidates = [
    user_home.join(".opencode").join("config.json"),
    user_home.join(".opencode").join(".env.json"),
    app_data.join("ai.opencode.desktop").join("config.json"),
    app_data.join("ai.opencode.desktop").join("settings.json"),
    app_data.join("OpenCode").join("config.json"),
  ];

  for config_path in candidates {
    let Some(config) = safe_json_read(&config_path) else {
      continue;
    };

    let api_key = first_non_empty(&[
      string_from_object(&config, "apiKey"),
      string_from_object(&config, "api_key"),
      string_from_object(&config, "key"),
      string_from_object(&config, "OPENAI_API_KEY"),
      string_from_object(&config, "ANTHROPIC_API_KEY"),
    ]);
    let base_url = first_non_empty(&[
      string_from_object(&config, "baseURL"),
      string_from_object(&config, "base_url"),
      string_from_object(&config, "endpoint"),
      string_from_object(&config, "url"),
      string_from_object(&config, "OPENAI_BASE_URL"),
      string_from_object(&config, "ANTHROPIC_BASE_URL"),
    ]);

    if !api_key.is_empty() || !base_url.is_empty() {
      return Some(success_result(api_key, base_url, config_path));
    }
  }

  None
}

fn load_open_claw_config(user_home: &Path, app_data: &Path) -> Option<ToolConfigResult> {
  let state_path = app_data.join("openclaw").join("openclaw-state.json");
  if let Some(state) = safe_json_read(&state_path) {
    for group_name in ["providers", "aiProviders", "providerConfigs"] {
      if let Some(group) = state.get(group_name).and_then(Value::as_object) {
        for provider in group.values() {
          let api_key = first_non_empty(&[
            string_from_object(provider, "apiKey"),
            string_from_object(provider, "api_key"),
            string_from_object(provider, "key"),
            string_from_object(provider, "token"),
          ]);
          let base_url = first_non_empty(&[
            string_from_object(provider, "baseURL"),
            string_from_object(provider, "base_url"),
            string_from_object(provider, "endpoint"),
            string_from_object(provider, "url"),
          ]);
          if !api_key.is_empty() || !base_url.is_empty() {
            return Some(success_result(api_key, base_url, state_path));
          }
        }
      }
    }
  }

  let auth_path = user_home
    .join(".openclaw")
    .join("agents")
    .join("main")
    .join("agent")
    .join("auth-profiles.json");
  let auth = safe_json_read(&auth_path)?;
  let profiles = auth.get("profiles")?.as_object()?;
  for profile in profiles.values() {
    let api_key = first_non_empty(&[
      string_from_object(profile, "key"),
      string_from_object(profile, "apiKey"),
    ]);
    let base_url = first_non_empty(&[
      string_from_object(profile, "baseURL"),
      string_from_object(profile, "base_url"),
      string_from_object(profile, "endpoint"),
      string_from_object(profile, "url"),
    ]);
    if !api_key.is_empty() || !base_url.is_empty() {
      return Some(success_result(api_key, base_url, auth_path));
    }
  }

  None
}

#[tauri::command]
fn load_tool_config(tool_name: String) -> ToolConfigResult {
  let user_home = std::env::var("USERPROFILE").map(PathBuf::from).unwrap_or_default();
  let app_data = std::env::var("APPDATA").map(PathBuf::from).unwrap_or_default();

  let result = match tool_name.as_str() {
    "Claude Code" => load_claude_code_config(&user_home),
    "Codex" => load_codex_config(&user_home),
    "OpenCode" => load_open_code_config(&user_home, &app_data),
    "OpenClaw" => load_open_claw_config(&user_home, &app_data),
    _ => None,
  };

  result.unwrap_or_else(empty_tool_result)
}

#[tauri::command]
fn get_config() -> AppConfig {
  read_app_config()
}

#[tauri::command]
fn save_config(config: AppConfig) -> Result<bool, String> {
  write_app_config(&config)?;
  Ok(true)
}

#[tauri::command]
async fn send_request(payload: RequestPayload) -> Result<RequestResult, String> {
  let mut headers = HeaderMap::new();

  for (key, value) in &payload.headers {
    let header_name = HeaderName::from_bytes(key.as_bytes()).map_err(|error| error.to_string())?;
    let header_value = HeaderValue::from_str(value).map_err(|error| error.to_string())?;
    headers.insert(header_name, header_value);
  }

  headers.insert(USER_AGENT, HeaderValue::from_static(CHROME_UA));

  let raw_body = serde_json::to_string(&payload.body).map_err(|error| error.to_string())?;

  let client = reqwest::Client::builder()
    .build()
    .map_err(|error| error.to_string())?;

  let response = client
    .post(&payload.url)
    .headers(headers)
    .body(raw_body)
    .send()
    .await
    .map_err(|error| error.to_string())?;

  let status = response.status();
  let status_text = status.canonical_reason().unwrap_or_default().to_string();
  let mut response_headers = HashMap::new();
  for (key, value) in response.headers().iter() {
    response_headers.insert(key.to_string(), value.to_str().unwrap_or_default().to_string());
  }
  let raw_text = response.text().await.map_err(|error| error.to_string())?;

  Ok(RequestResult {
    ok: status.is_success(),
    status: status.as_u16(),
    status_text,
    raw_text,
    headers: response_headers,
  })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_log::Builder::default().level(log::LevelFilter::Info).build())
    .setup(|app| {
      let _ = app.remove_menu();
      if let Some(window) = app.get_webview_window("main") {
        let _ = window.remove_menu();
        let _ = window.show();
      }
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![get_config, load_tool_config, save_config, send_request])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
}
