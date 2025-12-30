fn main() {
    // #region agent log
    let log_path = std::path::Path::new("..").join(".cursor").join("debug.log");
    if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(&log_path) {
        use std::io::Write;
        let _ = writeln!(file, r#"{{"sessionId":"debug-session","runId":"build-debug","hypothesisId":"A","location":"build.rs:main","message":"Build started","data":{{"cwd":"{:?}"}},"timestamp":{}}}"#, std::env::current_dir().unwrap_or_default(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis());
    }
    // #endregion
    
    // #region agent log
    let icons_dir = std::path::Path::new("icons");
    let icon_ico = icons_dir.join("icon.ico");
    let icon_png = icons_dir.join("icon.png");
    let icon_icns = icons_dir.join("icon.icns");
    if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(&log_path) {
        use std::io::Write;
        let _ = writeln!(file, r#"{{"sessionId":"debug-session","runId":"build-debug","hypothesisId":"A","location":"build.rs:main","message":"Checking icons","data":{{"icons_dir_exists":{},"icon_ico_exists":{},"icon_png_exists":{},"icon_icns_exists":{},"icon_ico_path":"{:?}","icon_png_path":"{:?}"}},"timestamp":{}}}"#, icons_dir.exists(), icon_ico.exists(), icon_png.exists(), icon_icns.exists(), icon_ico, icon_png, std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis());
    }
    // #endregion
    
    // #region agent log
    if let Ok(env_vars) = std::env::var("TAURI_CONFIG") {
        if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(&log_path) {
            use std::io::Write;
            let _ = writeln!(file, r#"{{"sessionId":"debug-session","runId":"build-debug","hypothesisId":"B","location":"build.rs:main","message":"TAURI_CONFIG env var","data":{{"value":"{}"}},"timestamp":{}}}"#, env_vars, std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis());
        }
    }
    // #endregion
    
    tauri_build::build();
    
    // #region agent log
    if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(&log_path) {
        use std::io::Write;
        let _ = writeln!(file, r#"{{"sessionId":"debug-session","runId":"build-debug","hypothesisId":"C","location":"build.rs:main","message":"Build completed","data":{{}},"timestamp":{}}}"#, std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap_or_default().as_millis());
    }
    // #endregion
}

