mod commands;
mod db;

use db::DbState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            let mut path = app.path().app_data_dir().map_err(|error| error.to_string())?;
            path.push("alhamd-print.sqlite");
            let database = DbState::open(path).map_err(|error| error.to_string())?;
            app.manage(database);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_state,
            commands::save_state,
            commands::database_health,
            commands::record_payment,
            commands::post_invoice,
            commands::backup_database,
            commands::set_pin,
            commands::verify_pin,
            commands::open_data_folder,
            commands::exit_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running الحمد برنت");
}
