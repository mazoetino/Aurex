#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use tauri::{WebviewUrl, WebviewWindowBuilder};
fn main() {
    tauri::Builder::default().setup(|app| {
        WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
            .title("AUREX").inner_size(900.0, 740.0)
            .on_navigation(|url| {
                matches!(url.host_str(), Some("tauri.localhost")) ||
                (url.scheme()=="http" && url.host_str()==Some("127.0.0.1") && url.port()==Some(4000))
            }).build()?;
        Ok(())
    }).run(tauri::generate_context!()).expect("AUREX could not start");
}
