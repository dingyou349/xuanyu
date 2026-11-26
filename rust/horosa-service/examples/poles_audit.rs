// Isolated HTTP instance for scripts/audit/direction-primary-poles-v312.mjs.
#[tokio::main]
async fn main() {
    let address=std::env::var("HOROSA_RUST_ADDR").unwrap_or("127.0.0.1:28765".into());
    horosa_service::serve(&address).await.unwrap();
}
