use std::{
    fs,
    io::{self, Write},
    path::Path,
};
use tauri::Manager;

fn read(dir: &Path) -> io::Result<Option<String>> {
    match fs::read_to_string(dir.join("planner.json")) {
        Ok(raw) => Ok(Some(raw)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

fn write(dir: &Path, raw: &str) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let tmp = dir.join("planner.tmp");
    let mut file = fs::File::create(&tmp)?;
    file.write_all(raw.as_bytes())?;
    file.sync_all()?;
    drop(file);
    fs::rename(tmp, dir.join("planner.json"))
}

#[tauri::command]
fn load_planner(app: tauri::AppHandle) -> Result<Option<String>, String> {
    read(&app.path().app_data_dir().map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_planner(app: tauri::AppHandle, raw: String) -> Result<(), String> {
    write(&app.path().app_data_dir().map_err(|e| e.to_string())?, &raw).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![load_planner, save_planner])
        .run(tauri::generate_context!())
        .expect("error while running Rollcall");
}

#[test]
fn survives_reopen_and_replace() {
    let dir = std::env::temp_dir().join(format!("rollcall-test-{}", std::process::id()));
    assert_eq!(read(&dir).unwrap(), None);
    write(&dir, "first").unwrap();
    write(&dir, "second").unwrap();
    assert_eq!(read(&dir).unwrap().as_deref(), Some("second"));
    fs::remove_file(dir.join("planner.json")).unwrap();
    fs::remove_dir(dir).unwrap();
}
