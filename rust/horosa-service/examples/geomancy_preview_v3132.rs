// Local temporary preview entry point. Uses the current service library without
// replacing the executable already serving the user's running application.
#[tokio::main]
async fn main() {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:8097").await.expect("preview port");
    axum::serve(listener, horosa_service::app()).await.expect("preview service");
}
