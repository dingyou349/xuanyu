# Xuanyu Open-Source Community Edition Deployment

Self-host Xuanyu locally or on any server with Docker Compose:

```bash
docker compose up -d --build
```

- Web App: `http://127.0.0.1:8080/app/`
- Brand Site: `http://127.0.0.1:8080/`
- Nginx config: [deploy/oss/nginx.conf](./oss/nginx.conf)

All 29 metaphysical calculation engines run locally in browser WASM / Rust core, and AI Q&A connects directly to your own OpenAI-compatible API key or local Ollama endpoint (BYOK).
