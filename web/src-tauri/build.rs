fn main() {
    // Swiss Ephemeris is compiled once by `horosa-ephe`; the shell only links it.
    tauri_build::build()
}
