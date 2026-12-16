import type { Session, SavedCalculation, ResultProvenance } from "../../types";
import { ArchivePanel } from "../../archive/ArchivePanel";

export function ProfileArchive({
  session,
  generation,
  onLogin,
  onOpen,
  onAskCase,
  onSave,
}: {
  session: Session | null;
  generation: number;
  onLogin: () => void;
  onOpen: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onAskCase?: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onSave: (chart: SavedCalculation, provenance: ResultProvenance) => void;
}) {
  return (
    <section aria-label="命盘存档">
      <ArchivePanel session={session} generation={generation} onLogin={onLogin} onOpen={onOpen} onAskCase={onAskCase} onSave={onSave} />
    </section>
  );
}
