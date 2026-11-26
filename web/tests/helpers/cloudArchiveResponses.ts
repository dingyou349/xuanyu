export function isCloudSummaries(url: string): boolean {
  return url.split("?", 1)[0].endsWith("/charts/summaries");
}

export function cloudSaveReceipt({ clientSaveId: _operation, ...body }: Record<string, unknown>, id = "cloud-1"): Response {
  return Response.json({ ...body, id, revision: 0 });
}
