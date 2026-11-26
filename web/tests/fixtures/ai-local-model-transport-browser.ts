import { setLocalServiceOrigin } from '../../src/api';
import { streamChatCompletion, testCustomApiConnection, type CustomApiConfig } from '../../src/aiModelService';

setLocalServiceOrigin('http://127.0.0.1:19095');
const calls: string[] = [];
const fetchOriginal = window.fetch.bind(window);
window.fetch = (input, init) => { calls.push(String(input)); return fetchOriginal(input, init); };
const config: CustomApiConfig = {
  providerPreset: 'custom', endpoint: 'http://127.0.0.1:19093/v1', apiKey: 'local-test-only',
  model: 'horosa-parity-test', temperature: 0.7, maxTokens: 64,
  extraBodyJson: JSON.stringify({ marker: 'PARITY_TEST_19900518' }),
};
const output = document.querySelector<HTMLPreElement>('#output')!;
document.querySelector<HTMLButtonElement>('#run')!.onclick = async () => {
  calls.length = 0;
  try {
    const connection = await testCustomApiConnection(config);
    const text = await streamChatCompletion({ mode: 'custom', customConfig: config,
      messages: [{ role: 'user', content: 'PARITY_TEST_19900518 合成测试' }], onChunk: () => {} });
    output.textContent = JSON.stringify({ connection: connection.ok, text, calls }, null, 2);
  } catch (error) { output.textContent = `失败: ${String(error)}`; }
};
