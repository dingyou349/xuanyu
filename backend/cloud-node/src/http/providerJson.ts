const MAX_PROVIDER_RESPONSE_BYTES = 64 * 1024;

export async function readProviderJson(response: Response, maxBytes = MAX_PROVIDER_RESPONSE_BYTES): Promise<unknown> {
  if (!response.ok || response.redirected || !response.body) {
    void response.body?.cancel().catch(() => undefined);
    throw new Error("Invalid provider response");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > maxBytes) throw new Error("Provider response too large");
      chunks.push(part.value);
    }
    const decoder = new TextDecoder("utf-8", { fatal: true });
    return JSON.parse(decoder.decode(Buffer.concat(chunks, length)));
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}
