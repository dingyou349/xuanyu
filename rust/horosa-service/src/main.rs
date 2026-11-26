#[tokio::main]
async fn main() {
    let addr = std::env::var("HOROSA_RUST_ADDR").unwrap_or_else(|_| "127.0.0.1:8090".to_string());
    horosa_service::serve(&addr).await.expect("serve");
}
