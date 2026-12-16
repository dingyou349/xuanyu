import {
  AI_WORKSPACE_LIMITS,
  AI_WORKSPACE_STORAGE_KEYS,
  createMaterialRecord,
  loadMaterials,
  type AiLocalMaterial,
  type AiMaterialFolder,
} from "./aiWorkspaceStore";

const MAX_MATERIAL_FILE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_PAGES = 200;

class MaterialImportError extends Error {}

function readFile(file: File): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new MaterialImportError("无法读取文件"));
    reader.onabort = () => reject(new MaterialImportError("文件读取已取消"));
    reader.onload = () => reader.result instanceof ArrayBuffer
      ? resolve(reader.result)
      : reject(new MaterialImportError("无法读取文件"));
    reader.readAsArrayBuffer(file);
  });
}

function textFromBytes(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le"
    : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  try {
    const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    if (text.includes("\0")) throw new Error("binary data");
    return text.replace(/^\uFEFF/, "");
  } catch {
    throw new MaterialImportError("请使用 UTF-8 或带字节序标记的 UTF-16 文本");
  }
}

async function textFromPdf(buffer: ArrayBuffer): Promise<string> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  try {
    const document = await task.promise;
    if (document.numPages > MAX_PDF_PAGES) {
      throw new MaterialImportError(`PDF 最多支持 ${MAX_PDF_PAGES} 页`);
    }
    const pages: string[] = [];
    let length = 0;
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      try {
        const content = await page.getTextContent();
        const text = content.items.map((item) =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
        ).join("").trim();
        length += text.length + 2;
        if (length > AI_WORKSPACE_LIMITS.maxMaterialChars) {
          throw new MaterialImportError(`提取的正文超过 ${AI_WORKSPACE_LIMITS.maxMaterialChars} 字，请拆分文件`);
        }
        pages.push(text);
      } finally {
        page.cleanup();
      }
    }
    return pages.join("\n\n");
  } finally {
    await task.destroy();
  }
}

/** Extract locally; the original file is never sent to a server. */
export async function extractMaterialFile(file: File): Promise<string> {
  const extension = file.name.toLowerCase().split(".").pop() || "";
  if (extension === "doc") throw new MaterialImportError("旧版 DOC 请先另存为 DOCX 或 PDF");
  if (!["txt", "md", "markdown", "docx", "pdf"].includes(extension)) {
    throw new MaterialImportError("仅支持 TXT、Markdown、DOCX 和 PDF");
  }
  if (!file.size) throw new MaterialImportError("文件为空");
  if (file.size > MAX_MATERIAL_FILE_BYTES) throw new MaterialImportError("文件不能超过 10 MB");
  const buffer = await readFile(file);
  let result: string;
  try {
    if (extension === "pdf") result = await textFromPdf(buffer);
    else if (extension === "docx") {
      const mammoth = await import("mammoth");
      result = (await mammoth.default.extractRawText({ arrayBuffer: buffer })).value;
    } else result = textFromBytes(buffer);
  } catch (error) {
    if (error instanceof MaterialImportError) throw error;
    throw new MaterialImportError(extension === "pdf"
      ? "无法解析 PDF；请检查文件是否损坏或加密"
      : "无法解析 DOCX；请检查文件是否损坏或加密");
  }
  const text = result.trim();
  if (!text) throw new MaterialImportError("未提取到文字；图片或扫描件需先识别文字");
  if (text.length > AI_WORKSPACE_LIMITS.maxMaterialChars) {
    throw new MaterialImportError(`提取的正文超过 ${AI_WORKSPACE_LIMITS.maxMaterialChars} 字，请拆分文件`);
  }
  return text;
}

export const materialSignature = (items: AiLocalMaterial[]) =>
  JSON.stringify(items.map((item) => [item.id, item.name, item.folderId, item.content, item.enabled, item.createdAt, item.updatedAt]));

/** Refuse to overwrite another tab's changes or an unreadable stored library. */
export function materialStorageMatches(materials: AiLocalMaterial[]): boolean {
  try {
    const raw = window.localStorage.getItem(AI_WORKSPACE_STORAGE_KEYS.materials);
    if (raw === null) return materials.length === 0;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return false;
    const persisted = loadMaterials();
    return parsed.length === persisted.length && materialSignature(persisted) === materialSignature(materials);
  } catch {
    return false;
  }
}

export async function runMaterialFileBatchImport(params: {
  files: File[];
  targetFolder: string | null;
  getMaterials: () => AiLocalMaterial[];
  getFolders: () => AiMaterialFolder[];
  onCommit: (next: AiLocalMaterial[]) => void;
  extractFile?: (file: File) => Promise<string>;
}): Promise<{ error: string; notice: string }> {
  const { files, targetFolder, getMaterials, getFolders, onCommit, extractFile = extractMaterialFile } = params;
  const extracted: { name: string; content: string }[] = [];
  const failures: string[] = [];
  for (const file of files) {
    try {
      const name = file.name.trim();
      if (!name || name.length > AI_WORKSPACE_LIMITS.maxMaterialNameChars) {
        throw new Error(`文件名不能超过 ${AI_WORKSPACE_LIMITS.maxMaterialNameChars} 字`);
      }
      extracted.push({ name, content: await extractFile(file) });
    } catch (reason) {
      failures.push(`${file.name}：${reason instanceof Error ? reason.message : "导入失败"}`);
    }
  }
  const existing = getMaterials();
  if (extracted.length && !materialStorageMatches(existing)) {
    return {
      error: [...failures, "资料库已在其他窗口变化或无法读取，未导入；请刷新后重新选择文件。"].join("\n"),
      notice: "",
    };
  }
  const folderId = targetFolder && getFolders().some((folder) => folder.id === targetFolder) ? targetFolder : null;
  let total = existing.reduce((sum, item) => sum + item.content.length, 0);
  const added: AiLocalMaterial[] = [];
  for (const item of extracted) {
    if (existing.length + added.length >= AI_WORKSPACE_LIMITS.maxMaterials) {
      failures.push(`${item.name}：本机资料数量已达上限`);
    } else if (total + item.content.length > AI_WORKSPACE_LIMITS.maxTotalMaterialChars) {
      failures.push(`${item.name}：本机资料总字数已达上限`);
    } else {
      added.push(createMaterialRecord({ ...item, folderId, enabled: false }));
      total += item.content.length;
    }
  }
  if (added.length) onCommit([...added, ...existing]);
  return {
    error: failures.join("\n"),
    notice: added.length ? `已导入 ${added.length} 份资料，启用后可加入对话` : "",
  };
}
