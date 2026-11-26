import { createGateway, loadGatewayConfig } from './gateway.mjs';

const config = loadGatewayConfig();
const server = createGateway(config);
server.listen(config.port, '127.0.0.1', () => console.log(`Backend gateway listening at http://127.0.0.1:${config.port}`));

let closing = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  if (closing) return;
  closing = true;
  server.close(() => { process.exitCode = 0; });
});
