import type { LocalTool } from "../toolTypes.js";
import { listConversations } from "./contentConversation.js";
import { saveDocument } from "./contentDocuments.js";
import { contentMemoryTools } from "./contentMemory.js";
import { createContentModelTools, type ContentModelChannel } from "./contentModel.js";
import { contentProposalTools } from "./contentProposals.js";

export { applyContentMemory, undoMaterialNote, type ContentMemory } from "./contentMemory.js";
export { importContentConversation } from "./contentConversation.js";
export { localContentModelFromEnv, type ContentModelChannel } from "./contentModel.js";
export { applyContentProposal, type ContentProposal } from "./contentProposals.js";

export function createContentTools({ modelChannel }: { modelChannel?: ContentModelChannel } = {}): LocalTool[] {
  return [...contentMemoryTools, ...contentProposalTools, listConversations, saveDocument, ...createContentModelTools(modelChannel)];
}

export const contentTools = createContentTools();
