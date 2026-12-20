mod backup;
mod host;
mod library;
mod wifi;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    host::builder()
        .invoke_handler(tauri::generate_handler![
            wifi::wifi_start,
            wifi::wifi_poll,
            wifi::wifi_read,
            wifi::wifi_finish,
            wifi::wifi_stop,
            library::library_load,
            library::library_write,
            library::library_stage,
            library::library_discard,
            library::library_file,
            backup::backup_start,
            backup::backup_chunk,
            backup::backup_finish,
            backup::backup_abort,
        ])
        .run(tauri::generate_context!())
        .expect("Afterdot could not initialize the application host");
}
