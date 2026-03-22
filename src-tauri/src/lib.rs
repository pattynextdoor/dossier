use std::sync::Mutex;

mod commands;
mod connectors;
mod db;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_deep_link::init())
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
            commands::license::refresh_license,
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

            // Deep link handler for license activation (dossier://activate?key=...)
            // The actual activation is performed by the frontend calling activate_license
            // after detecting the deep link URL. This handler logs receipt for diagnostics.
            #[cfg(desktop)]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                app.deep_link().on_open_url(|event| {
                    for url in event.urls() {
                        if url.scheme() == "dossier" && url.host_str() == Some("activate") {
                            eprintln!("[license] deep-link activation URL received");
                        }
                    }
                });
            }

            // Background license refresh on startup (if stale — older than 24h)
            {
                let app_handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let db = app_handle.state::<Mutex<rusqlite::Connection>>();
                    let should_refresh = {
                        let info = commands::license::resolve_tier(&db)
                            .unwrap_or_default();
                        match &info.last_refreshed {
                            Some(ts) => {
                                chrono::DateTime::parse_from_rfc3339(ts)
                                    .map(|dt| {
                                        chrono::Utc::now()
                                            .signed_duration_since(dt)
                                            .num_hours()
                                            >= 24
                                    })
                                    .unwrap_or(true)
                            }
                            None => info.key.is_some(),
                        }
                    };
                    if should_refresh {
                        let _ = commands::license::refresh_license_impl(&db).await;
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
