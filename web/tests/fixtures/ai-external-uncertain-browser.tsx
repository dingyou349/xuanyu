import { createRoot } from "react-dom/client";
import { AiExternalProposalPanel } from "../../src/ai/AiExternalProposalPanel";
import "../../src/styles/entry";
import "../../src/ai/aiChatLayout.css";

// Synthetic preview only: requests are intercepted and never leave this page.
const proposal = { id: "preview-proposal", status: "uncertain", recordId: "preview-record", recordName: "示例命盘", reason: "合成数据：核对备注更正", createdAt: "2026-01-01T00:00:00Z", beforeRevision: 2, acceptedFields: [], fields: [{ key: "notes", label: "备注", before: "原备注", after: "修正后的备注", accepted: false }], operation: { kind: "accept", fields: ["notes"], expectedRevision: 2, startedAt: "2026-01-01T00:00:00Z" } };
window.fetch = async input => {
  const path = String(input);
  if (path.endsWith("/check")) return Response.json({ ok: true, data: { outcome: "unchanged", proposal } });
  if (path.endsWith("/proposals")) return Response.json({ ok: true, data: { proposals: [proposal] } });
  if (path.endsWith("/actions")) return Response.json({ ok: true, data: { actions: [] } });
  return Response.json({ ok: false }, { status: 404 });
};
createRoot(document.getElementById("root")!).render(<main className="ai-side-panel" style={{ maxWidth: 640, margin: "auto", padding: 16 }}><AiExternalProposalPanel endpoint="http://127.0.0.1:39981" token="preview-token" /></main>);
