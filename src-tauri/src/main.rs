// Prevents additional console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use keyring::Entry;

const KEYRING_SERVICE: &str = "com.geoface.desktop";

fn validate_key_name(key_name: &str) -> Result<String, String> {
    let trimmed = key_name.trim();
    if trimmed.is_empty() || trimmed.len() > 64 {
        return Err("无效的密钥标识名称".into());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return Err("密钥标识仅允许字母、数字、下划线与短横线".into());
    }
    Ok(trimmed.to_string())
}

#[tauri::command]
fn save_byok_secret(key_name: String, secret_value: String) -> Result<(), String> {
    let name = validate_key_name(&key_name)?;
    let entry = Entry::new(KEYRING_SERVICE, &name).map_err(|e| e.to_string())?;
    if secret_value.trim().is_empty() {
        let _ = entry.delete_credential();
        return Ok(());
    }
    entry
        .set_password(secret_value.trim())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn load_byok_secret(key_name: String) -> Result<Option<String>, String> {
    let name = validate_key_name(&key_name)?;
    let entry = Entry::new(KEYRING_SERVICE, &name).map_err(|e| e.to_string())?;
    match entry.get_password() {
        Ok(val) => Ok(Some(val)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn delete_byok_secret(key_name: String) -> Result<(), String> {
    let name = validate_key_name(&key_name)?;
    let entry = Entry::new(KEYRING_SERVICE, &name).map_err(|e| e.to_string())?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            save_byok_secret,
            load_byok_secret,
            delete_byok_secret
        ])
        .run(tauri::generate_context!())
        .expect("启动 GeoFace 桌面端失败");
}
