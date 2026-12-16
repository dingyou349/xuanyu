import type { AttachedTextNote } from "../hub/AgentComposer";
import { CloudDriveRagPopover } from "./CloudDriveRagPopover";
import { PersonaSlotSelector } from "./PersonaSlotSelector";

interface CompanionComposerToolsProps {
  onAttachNote: (next: AttachedTextNote) => void;
}

export function CompanionComposerTools({ onAttachNote }: CompanionComposerToolsProps) {
  return (
    <>
      <PersonaSlotSelector />
      <CloudDriveRagPopover
        onAttachExcerpt={(name, content) => onAttachNote({ name, content })}
      />
    </>
  );
}
