export interface ExportPdfHooks {
  cover?: {
    title?: string;
    lead?: string;
    tocLabel?: string;
    meta?: Array<{ k: string; v: string }>;
  };
  theme?: { headerText?: string; footerText?: string; watermarkText?: string };
  fontSources?: { regular: () => Uint8Array; bold: () => Uint8Array; fallback: Array<() => Uint8Array> };
  onTableRow?: (row: { pageIndex: number; isHeader: boolean; firstCell: string }) => void;
}

export function buildExportPdfVectorBlob(payload: { tech: string; text: string }, hooks?: ExportPdfHooks): Promise<Blob>;
