#[tokio::main]
async fn main() {
    let addr = std::env::var("XUANYU_RUST_ADDR").unwrap_or_else(|_| "127.0.0.1:8090".to_string());
    xuanyu_service::serve(&addr).await.expect("serve");
}
