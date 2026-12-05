fn main() {
    // Building the context here rather than in `generate_context!` is what
    // makes `cargo:rerun-if-changed` apply to the icons: edit the logo, run
    // the app, see the new one.
    tauri_build::try_build(
        tauri_build::Attributes::new().codegen(tauri_build::CodegenContext::new()),
    )
    .expect("failed to run tauri-build")
}
