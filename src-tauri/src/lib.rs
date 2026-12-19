//! HEX Color Picker for Windows.
//!
//! How picking works: on the hotkey we take a screenshot of every monitor, then
//! cover each monitor with a borderless, always-on-top window that shows that
//! screenshot. The page in the window draws the magnifier and reads pixels from
//! the screenshot, so clicks never reach the apps underneath and the colour is
//! exactly what was on screen.

use std::io::Cursor;
use std::sync::Mutex;

use image::{ImageFormat, RgbaImage};
use tauri::{
    http::{header, Response, StatusCode},
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder,
    WindowEvent,
};

/// Screenshots of each monitor, kept while a pick is in progress.
#[derive(Default)]
struct Shots(Mutex<Vec<RgbaImage>>);

/// Physical position and size of each captured monitor: (x, y, width, height).
#[derive(Default)]
struct Geometry(Mutex<Vec<(i32, i32, u32, u32)>>);

const PICK_PREFIX: &str = "pick-";

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn close_pickers(app: &AppHandle) {
    for (label, w) in app.webview_windows() {
        if label.starts_with(PICK_PREFIX) {
            let _ = w.destroy();
        }
    }
    let state = app.state::<Shots>();
    if let Ok(mut shots) = state.0.lock() {
        shots.clear();
    };
}

/// Capture all monitors and open one overlay window per monitor.
#[tauri::command]
async fn start_pick(app: AppHandle) -> Result<(), String> {
    // A second hotkey press while picking cancels it.
    if app.webview_windows().keys().any(|l| l.starts_with(PICK_PREFIX)) {
        close_pickers(&app);
        return Ok(());
    }

    let captured = tauri::async_runtime::spawn_blocking(|| -> Result<Vec<(i32, i32, RgbaImage)>, String> {
        let monitors = xcap::Monitor::all().map_err(|e| e.to_string())?;
        let mut out = Vec::new();
        for m in monitors {
            let x = m.x().map_err(|e| e.to_string())?;
            let y = m.y().map_err(|e| e.to_string())?;
            let img = m.capture_image().map_err(|e| e.to_string())?;
            out.push((x, y, img));
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())??;

    let geometry: Vec<(i32, i32, u32, u32)> =
        captured.iter().map(|(x, y, img)| (*x, *y, img.width(), img.height())).collect();
    *app.state::<Geometry>().0.lock().map_err(|e| e.to_string())? = geometry.clone();
    *app.state::<Shots>().0.lock().map_err(|e| e.to_string())? =
        captured.into_iter().map(|(_, _, img)| img).collect();

    for (i, (x, y, w, h)) in geometry.into_iter().enumerate() {
        let win = WebviewWindowBuilder::new(&app, format!("{PICK_PREFIX}{i}"), WebviewUrl::App("picker.html".into()))
            .title("Pick a color")
            .decorations(false)
            .resizable(false)
            .maximizable(false)
            .minimizable(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .shadow(false)
            .visible(false)
            .build()
            .map_err(|e| e.to_string())?;
        // Physical units so mixed-DPI setups line up with the screenshot.
        let _ = win.set_position(PhysicalPosition::new(x, y));
        let _ = win.set_size(PhysicalSize::new(w, h));
        // Borderless full screen on the monitor the window now sits on: Windows
        // sizes it exactly to that monitor, whatever its scaling.
        let _ = win.set_fullscreen(true);
        // The page shows the window once the screenshot has loaded.
    }
    Ok(())
}

/// Where monitor `index` is on the desktop, in physical pixels.
#[tauri::command]
fn pick_geometry(app: AppHandle, index: usize) -> Option<(i32, i32, u32, u32)> {
    app.state::<Geometry>().0.lock().ok()?.get(index).copied()
}

/// True when running from an MSIX package (Microsoft Store install). There,
/// start-up is managed by Windows (Settings > Apps > Startup), not the Run key.
#[tauri::command]
fn is_packaged() -> bool {
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::Foundation::{APPMODEL_ERROR_NO_PACKAGE, ERROR_INSUFFICIENT_BUFFER};
        use windows_sys::Win32::Storage::Packaging::Appx::GetCurrentPackageFullName;
        let mut len: u32 = 0;
        let rc = GetCurrentPackageFullName(&mut len, std::ptr::null_mut());
        return rc == ERROR_INSUFFICIENT_BUFFER && rc != APPMODEL_ERROR_NO_PACKAGE;
    }
    #[allow(unreachable_code)]
    false
}

/// Close the overlays. `hex` is the picked colour, or None when cancelled.
#[tauri::command]
fn finish_pick(app: AppHandle, hex: Option<String>) {
    close_pickers(&app);
    if let Some(hex) = hex {
        let _ = app.emit_to("main", "picked", hex);
    }
}

fn shot_response(app: &AppHandle, path: &str) -> Response<Vec<u8>> {
    let index: Option<usize> = path.trim_start_matches('/').split(['?', '/']).next().and_then(|s| s.parse().ok());
    let state = app.state::<Shots>();
    let bytes = index.and_then(|i| {
        let shots = state.0.lock().ok()?;
        let img = shots.get(i)?;
        let mut buf = Cursor::new(Vec::with_capacity(img.len() + 1024));
        img.write_to(&mut buf, ImageFormat::Bmp).ok()?;
        Some(buf.into_inner())
    });
    match bytes {
        Some(b) => Response::builder()
            .header(header::CONTENT_TYPE, "image/bmp")
            // The page reads pixels with a canvas, which needs CORS for another origin.
            .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
            .header(header::CACHE_CONTROL, "no-store")
            .body(b)
            .unwrap(),
        None => Response::builder().status(StatusCode::NOT_FOUND).body(Vec::new()).unwrap(),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Must be first: a second launch just brings the running app forward.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--hidden"]),
        ))
        .plugin(tauri_plugin_opener::init())
        .manage(Shots::default())
        .manage(Geometry::default())
        .register_uri_scheme_protocol("shot", |ctx, req| shot_response(ctx.app_handle(), req.uri().path()))
        .invoke_handler(tauri::generate_handler![start_pick, finish_pick, pick_geometry, is_packaged])
        .setup(|app| {
            let pick = MenuItem::with_id(app, "pick", "Pick color", true, None::<&str>)?;
            let open = MenuItem::with_id(app, "open", "Open HEX Color Picker", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let menu = Menu::with_items(app, &[&pick, &open, &sep, &quit])?;

            TrayIconBuilder::with_id("tray")
                .icon(app.default_window_icon().cloned().expect("app icon"))
                .tooltip("HEX Color Picker")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "pick" => {
                        let app = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = start_pick(app).await;
                        });
                    }
                    "open" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                        show_main(tray.app_handle());
                    }
                })
                .build(app)?;

            // Started by Windows at sign-in: stay in the tray.
            if !std::env::args().any(|a| a == "--hidden") {
                show_main(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the main window keeps the app running in the tray.
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running HEX Color Picker");
}
