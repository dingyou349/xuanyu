// Isolated local preview for the updated geomancy calculation.
#[tokio::main]
async fn main() {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:8098").await.expect("preview port");
    axum::serve(listener, horosa_service::app()).await.expect("preview service");
}
