use std::sync::Mutex;

mod commands;
mod connectors;
mod db;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            // Connections
            commands::get_connections,
            commands::get_connection,
            commands::save_connection,
            commands::delete_connection,
            // Settings
            commands::get_setting,
            commands::set_setting,
            commands::delete_setting,
            // Tickets
            commands::get_ticket,
            commands::save_ticket,
            commands::list_recent_tickets,
            // Briefs
            commands::get_brief,
            commands::save_brief,
            commands::list_briefs,
            commands::delete_brief,
            // License
            commands::license::check_quota,
            commands::license::get_license,
            commands::license::activate_license,
            commands::license::deactivate_license,
        ])
        .setup(|app| {
            use tauri::Manager;

            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;

            let conn = db::init_db(&data_dir.join("dossier.db"))
                .expect("failed to initialize database");

            // Store the connection as managed state so Tauri commands can access it
            // via State<Mutex<Connection>>.
            app.manage(Mutex::new(conn));

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
