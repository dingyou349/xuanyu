fn main() {
    // Swiss Ephemeris is compiled once by `xuanyu-ephe`; the shell only links it.
    tauri_build::build()
}
