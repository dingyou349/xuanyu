export interface ModelStreamControls {
  abortIfNeeded: () => void;
  touch: () => void;
  markTerminal: () => void;
}

const MAX_EVENT_LENGTH = 2_000_000;

export async function readModelStreamLines(response: Response, controls: Pick<ModelStreamControls, 'abortIfNeeded' | 'touch'>,
  onLine: (line: string) => void, limit = Infinity): Promise<void> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('该浏览器环境不支持读取流式响应数据');
  const decoder = new TextDecoder();
  let buffer = '';
  let streamDone = false;
  try {
    while (true) {
      controls.abortIfNeeded();
      const next = await reader.read();
      if (next.value?.length) controls.touch();
      controls.abortIfNeeded();
      if (next.done) { streamDone = true; break; }
      buffer += decoder.decode(next.value, { stream: true });
      if (buffer.length > limit) throw new Error('模型返回的流式数据过大');
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) onLine(line);
    }
    buffer += decoder.decode();
    if (buffer) onLine(buffer);
    controls.abortIfNeeded();
  } finally {
    if (!streamDone) { try { await reader.cancel(); } catch { /* The response may already be aborted. */ } }
    reader.releaseLock();
  }
}

export async function readModelEvents(response: Response, controls: Pick<ModelStreamControls, 'abortIfNeeded' | 'touch'>,
  onEvent: (data: string, event: string) => void): Promise<void> {
  let data: string[] = [];
  let event = '';
  let length = 0;
  const consume = () => {
    if (data.length || event === 'error') onEvent(data.join('\n'), event);
    data = [];
    event = '';
    length = 0;
  };
  await readModelStreamLines(response, controls, value => {
    const line = value.endsWith('\r') ? value.slice(0, -1) : value;
    if (!line) { consume(); return; }
    if (line.startsWith('event:')) event = line.slice(6).trim();
    if (line.startsWith('data:')) {
      const part = line.slice(5).replace(/^ /, '');
      length += part.length + 1;
      if (length > MAX_EVENT_LENGTH) throw new Error('模型返回的流式数据过大');
      data.push(part);
    }
  }, MAX_EVENT_LENGTH);
  consume();
  controls.abortIfNeeded();
}
