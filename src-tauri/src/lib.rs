mod backup;
mod host;
#[cfg(target_os = "ios")]
mod ios_share;
mod library;
mod shared_books;
mod wifi;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    host::builder()
        .invoke_handler(tauri::generate_handler![
            shared_books::shared_list,
            shared_books::shared_read,
            shared_books::shared_remove,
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
