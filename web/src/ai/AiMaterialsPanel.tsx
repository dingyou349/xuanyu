import { FieldRow } from "@/components/shared/FieldLayout";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useEffect, useMemo, useRef, useState } from "react";
import "./aiMaterialsView.css";
import { XQToastNotice } from "../components/xq-ui";
import { extractMaterialFile } from "./aiMaterialFileImport";
import {
  AI_WORKSPACE_LIMITS,
  AI_WORKSPACE_STORAGE_KEYS,
  createFolderRecord,
  createMaterialRecord,
  loadMaterialView,
  loadMaterials,
  saveMaterialView,
  type AiMaterialView,
  type AiLocalMaterial,
  type AiMaterialFolder,
} from "./aiWorkspaceStore";

export interface AiMaterialsPanelProps {
  materials: AiLocalMaterial[];
  folders: AiMaterialFolder[];
  onChangeMaterials: (next: AiLocalMaterial[]) => void;
  onChangeFolders: (next: AiMaterialFolder[]) => void;
}

interface MaterialDraft {
  id?: string;
  name: string;
  content: string;
  folderId: string;
}

const UNFILED = "__unfiled";

interface DuplicatePlan {
  remove: AiLocalMaterial[];
  protectedCount: number;
  fingerprint: string;
}

/** Fail closed if saved combinations cannot be read: their references must not be broken. */
function referencedMaterialIds(): Set<string> | null {
  try {
    const raw = window.localStorage.getItem(AI_WORKSPACE_STORAGE_KEYS.bundles);
    if (raw === null) return new Set();
    const bundles: unknown = JSON.parse(raw);
    if (!Array.isArray(bundles)) return null;
    const ids = new Set<string>();
    for (const bundle of bundles) {
      if (!bundle || typeof bundle !== "object" || !Array.isArray(bundle.materialIds)
        || !bundle.materialIds.every((id: unknown) => typeof id === "string")) return null;
      for (const id of bundle.materialIds) ids.add(id);
    }
    return ids;
  } catch {
    return null;
  }
}

const materialSignature = (items: AiLocalMaterial[]) => JSON.stringify(items.map((item) => [
  item.id, item.name, item.folderId, item.content, item.enabled, item.createdAt, item.updatedAt,
]));

/** Refuse to overwrite another tab's changes or an unreadable stored library. */
function materialStorageMatches(materials: AiLocalMaterial[]): boolean {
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

function planDuplicates(materials: AiLocalMaterial[]): DuplicatePlan | null {
  if (!materialStorageMatches(materials)) return null;
  const referenced = referencedMaterialIds();
  if (!referenced) return null;
  const seen = new Set<string>();
  const remove: AiLocalMaterial[] = [];
  let protectedCount = 0;
  const ordered = [...materials].sort((a, b) =>
    b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  for (const material of ordered) {
    if (!material.content) continue;
    if (!seen.has(material.content)) {
      seen.add(material.content);
    } else if (referenced.has(material.id)) {
      protectedCount += 1;
    } else {
      remove.push(material);
    }
  }
  return {
    remove,
    protectedCount,
    fingerprint: JSON.stringify([materialSignature(materials), [...referenced].sort()]),
  };
}

function formatTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function AiMaterialsPanel({
  materials,
  folders,
  onChangeMaterials,
  onChangeFolders,
}: AiMaterialsPanelProps) {
  const [keyword, setKeyword] = useState("");
  const [folderFilter, setFolderFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"updated" | "name" | "size">("updated");
  const [materialView, setMaterialView] = useState<AiMaterialView>(loadMaterialView);
  const [viewError, setViewError] = useState("");
  const [draft, setDraft] = useState<MaterialDraft | null>(null);
  const [error, setError] = useState("");
  const [showFolderCreator, setShowFolderCreator] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [folderError, setFolderError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmFolderDelete, setConfirmFolderDelete] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [importNotice, setImportNotice] = useState("");
  const [duplicatePlan, setDuplicatePlan] = useState<DuplicatePlan | null>(null);
  const [duplicateError, setDuplicateError] = useState("");
  const importBusy = useRef(false);
  const alive = useRef(true);
  const currentMaterials = useRef(materials);
  const currentFolders = useRef(folders);
  currentMaterials.current = materials;
  currentFolders.current = folders;
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  async function importFiles(files: File[]) {
    if (!files.length || importBusy.current) return;
    importBusy.current = true;
    setImporting(true);
    setImportError("");
    const targetFolder = folderFilter !== "all" && folderFilter !== UNFILED ? folderFilter : null;
    const extracted: { name: string; content: string }[] = [];
    const failures: string[] = [];
    try {
      for (const file of files) {
        try {
          const name = file.name.trim();
          if (!name || name.length > AI_WORKSPACE_LIMITS.maxMaterialNameChars) {
            throw new Error(`文件名不能超过 ${AI_WORKSPACE_LIMITS.maxMaterialNameChars} 字`);
          }
          extracted.push({ name, content: await extractMaterialFile(file) });
        } catch (reason) {
          failures.push(`${file.name}：${reason instanceof Error ? reason.message : "导入失败"}`);
        }
        if (!alive.current) return;
      }
      // The user may edit the library while files are being parsed; append to its latest state.
      const existing = currentMaterials.current;
      if (extracted.length && !materialStorageMatches(existing)) {
        setImportError([...failures, "资料库已在其他窗口变化或无法读取，未导入；请刷新后重新选择文件。"].join("\n"));
        return;
      }
      const folderId = targetFolder && currentFolders.current.some((folder) => folder.id === targetFolder)
        ? targetFolder : null;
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
      if (added.length) {
        onChangeMaterials([...added, ...existing]);
        setImportNotice(`已导入 ${added.length} 份资料，启用后可加入对话`);
      }
      if (failures.length) setImportError(failures.join("\n"));
    } finally {
      importBusy.current = false;
      if (alive.current) setImporting(false);
    }
  }

  const folderLookup = useMemo(
    () => new Map(folders.map((folder) => [folder.id, folder.name])),
    [folders],
  );

  const folderName = (folderId: string | null) =>
    (folderId && folderLookup.get(folderId)) || "未分组";

  const visible = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    return materials
      .filter((material) => {
        if (folderFilter === "all") {
          // keep all
        } else if (folderFilter === UNFILED) {
          if (material.folderId) return false;
        } else if (material.folderId !== folderFilter) {
          return false;
        }
        if (!query) return true;
        return (
          material.name.toLowerCase().includes(query) ||
          material.content.toLowerCase().includes(query)
        );
      })
      .slice()
      .sort((a, b) => {
        if (sortBy === "name") return a.name.localeCompare(b.name, "zh-CN", { numeric: true }) || b.updatedAt - a.updatedAt;
        if (sortBy === "size") return b.content.length - a.content.length || b.updatedAt - a.updatedAt;
        return b.updatedAt - a.updatedAt;
      });
  }, [materials, folderFilter, keyword, sortBy]);

  const groups = useMemo(() => {
    // The all-folders view is a single ordered list, as in the reference.
    if (folderFilter === "all") return visible.length ? [{ key: "all", title: "", items: visible }] : [];
    const map = new Map<string, AiLocalMaterial[]>();
    visible.forEach((material) => {
      const key =
        material.folderId && folderLookup.has(material.folderId)
          ? material.folderId
          : UNFILED;
      const list = map.get(key) || [];
      list.push(material);
      map.set(key, list);
    });
    const orderedKeys = [
      ...folders.map((folder) => folder.id).filter((id) => map.has(id)),
      ...(map.has(UNFILED) ? [UNFILED] : []),
    ];
    return orderedKeys.map((key) => ({
      key,
      title: key === UNFILED ? "未分组" : folderLookup.get(key) || "未分组",
      items: map.get(key) || [],
    }));
  }, [visible, folders, folderLookup, folderFilter]);

  function startCreate() {
    const preferredFolder =
      folderFilter !== "all" && folderFilter !== UNFILED ? folderFilter : "";
    setDraft({ name: "", content: "", folderId: preferredFolder });
    setError("");
    setConfirmDeleteId(null);
  }

  function startEdit(material: AiLocalMaterial) {
    setDraft({
      id: material.id,
      name: material.name,
      content: material.content,
      folderId: material.folderId || "",
    });
    setError("");
    setConfirmDeleteId(null);
  }

  function saveDraft() {
    if (!draft) return;
    const name = draft.name.trim();
    const content = draft.content.trim();
    if (!name) {
      setError("资料名称不能为空");
      return;
    }
    if (!content) {
      setError("资料正文不能为空");
      return;
    }
    if (name.length > AI_WORKSPACE_LIMITS.maxMaterialNameChars) {
      setError(`资料名称不能超过 ${AI_WORKSPACE_LIMITS.maxMaterialNameChars} 字`);
      return;
    }
    if (content.length > AI_WORKSPACE_LIMITS.maxMaterialChars) {
      setError(`资料正文不能超过 ${AI_WORKSPACE_LIMITS.maxMaterialChars} 字`);
      return;
    }
    const otherTotalChars = materials
      .filter((material) => material.id !== draft.id)
      .reduce((sum, material) => sum + material.content.length, 0);
    if (otherTotalChars + content.length > AI_WORKSPACE_LIMITS.maxTotalMaterialChars) {
      setError(
        `本机资料总字数不能超过 ${AI_WORKSPACE_LIMITS.maxTotalMaterialChars} 字，请删除或精简部分资料`,
      );
      return;
    }
    if (!draft.id && materials.length >= AI_WORKSPACE_LIMITS.maxMaterials) {
      setError(`最多保存 ${AI_WORKSPACE_LIMITS.maxMaterials} 份本机资料`);
      return;
    }

    const folderId = draft.folderId || null;
    if (draft.id) {
      onChangeMaterials(
        materials.map((material) =>
          material.id === draft.id
            ? {
                ...material,
                name,
                content,
                folderId,
                updatedAt: Date.now(),
              }
            : material,
        ),
      );
    } else {
      onChangeMaterials([
        createMaterialRecord({ name, content, folderId, enabled: true }),
        ...materials,
      ]);
    }
    setDraft(null);
    setError("");
  }

  function toggleMaterial(material: AiLocalMaterial) {
    onChangeMaterials(
      materials.map((item) =>
        item.id === material.id ? { ...item, enabled: !item.enabled } : item,
      ),
    );
  }

  function removeMaterial(material: AiLocalMaterial) {
    onChangeMaterials(materials.filter((item) => item.id !== material.id));
    setConfirmDeleteId(null);
    if (draft?.id === material.id) setDraft(null);
  }

  function findDuplicates() {
    setDuplicateError("");
    const plan = planDuplicates(currentMaterials.current);
    if (!plan) {
      setDuplicatePlan(null);
      setDuplicateError("无法读取本机资料或组合，或页面数据已过期。未执行去重，请检查存储并刷新页面。");
    } else if (!plan.remove.length) {
      setDuplicatePlan(null);
      setImportNotice(plan.protectedCount
        ? "重复资料均受已保存组合引用，已保留。"
        : "未发现重复资料");
    } else {
      setDuplicatePlan(plan);
    }
  }

  function confirmDuplicates() {
    if (!duplicatePlan) return;
    const current = planDuplicates(currentMaterials.current);
    if (!current || current.fingerprint !== duplicatePlan.fingerprint) {
      setDuplicatePlan(null);
      setDuplicateError("资料或组合已变化，未删除任何资料，请重新检查。");
      return;
    }
    const removed = new Set(current.remove.map((item) => item.id));
    onChangeMaterials(currentMaterials.current.filter((item) => !removed.has(item.id)));
    if (draft?.id && removed.has(draft.id)) setDraft(null);
    setDuplicatePlan(null);
    setImportNotice(`已删除 ${removed.size} 份重复资料`);
  }

  function createFolder() {
    const name = newFolderName.trim();
    if (!name) {
      setFolderError("文件夹名称不能为空");
      return;
    }
    if (name.length > AI_WORKSPACE_LIMITS.maxFolderNameChars) {
      setFolderError(`文件夹名称不能超过 ${AI_WORKSPACE_LIMITS.maxFolderNameChars} 字`);
      return;
    }
    if (folders.some((folder) => folder.name === name)) {
      setFolderError("同名文件夹已存在");
      return;
    }
    if (folders.length >= AI_WORKSPACE_LIMITS.maxFolders) {
      setFolderError(`最多创建 ${AI_WORKSPACE_LIMITS.maxFolders} 个文件夹`);
      return;
    }
    const record = createFolderRecord(name);
    onChangeFolders([...folders, record]);
    setFolderFilter(record.id);
    setNewFolderName("");
    setShowFolderCreator(false);
    setFolderError("");
  }

  function removeCurrentFolder() {
    if (folderFilter === "all" || folderFilter === UNFILED) return;
    onChangeFolders(folders.filter((folder) => folder.id !== folderFilter));
    onChangeMaterials(
      materials.map((material) =>
        material.folderId === folderFilter ? { ...material, folderId: null } : material,
      ),
    );
    setFolderFilter("all");
    setConfirmFolderDelete(false);
  }

  const currentFolder =
    folderFilter !== "all" && folderFilter !== UNFILED
      ? folders.find((folder) => folder.id === folderFilter) || null
      : null;

  return (
    <section className="ai-workspace-panel ai-materials-panel" aria-label="本机资料库">
      <div className="ai-workspace-panel-head">
        <div>
          <h2 className="ai-workspace-title">资料库</h2>
          <p className="ai-workspace-subtitle">
            支持 TXT、Markdown、DOCX 和文字版 PDF；资料可分组、搜索并按预算加入对话。
          </p>
        </div>
        <span className="ai-workspace-badge local">仅本机</span>
      </div>

      <div className="ai-workspace-notice">
        资料保存在当前浏览器；启用后，提取的文字会随对话发送给所选模型服务。
        清除浏览器站点数据会丢失这些资料。
      </div>

      <div className="ai-workspace-toolbar">
        <ShadcnInput 
          type="search"
          className="ai-workspace-input ai-workspace-search"
          aria-label="搜索资料"
          placeholder="搜索资料名称或正文…"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <ShadcnNativeSelect 
          className="ai-workspace-select ai-workspace-folder-filter"
          aria-label="资料文件夹筛选"
          value={folderFilter}
          onChange={(event) => {
            setFolderFilter(event.target.value);
            setConfirmFolderDelete(false);
          }}
        >
          <option value="all">全部文件夹</option>
          <option value={UNFILED}>未分组</option>
          {folders.map((folder) => (
            <option key={folder.id} value={folder.id}>
              {folder.name}
            </option>
          ))}
        </ShadcnNativeSelect>
        <ShadcnNativeSelect  className="ai-workspace-select" aria-label="资料排序" value={sortBy}
          onChange={(event) => setSortBy(event.target.value as "updated" | "name" | "size")}>
          <option value="updated">按更新时间</option>
          <option value="name">按名称</option>
          <option value="size">按大小（字数）</option>
        </ShadcnNativeSelect>
        <ShadcnNativeSelect  className="ai-workspace-select" aria-label="资料视图" value={materialView}
          onChange={(event) => {
            const next = event.target.value as AiMaterialView;
            setMaterialView(next);
            setViewError(saveMaterialView(next) ? "" : "视图偏好未能保存，当前页面仍可使用。");
          }}>
          <option value="grid">卡片视图</option>
          <option value="list">列表视图</option>
        </ShadcnNativeSelect>
        <ShadcnButton unstyled type="button" className="ai-workspace-btn primary" onClick={startCreate}>
          新建资料
        </ShadcnButton>
        <label className={`ai-workspace-btn ai-material-import-button${importing ? " is-disabled" : ""}`}>
          {importing ? "正在导入…" : "导入文件"}
          <ShadcnInput  type="file" className="ai-material-file-input" aria-label="选择资料文件"
            accept=".txt,.md,.markdown,.docx,.pdf" multiple disabled={importing}
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files || []);
              event.currentTarget.value = "";
              void importFiles(files);
            }} />
        </label>
        <ShadcnButton unstyled type="button" className="ai-workspace-btn" onClick={findDuplicates}>去重</ShadcnButton>
      </div>

      {viewError && <p className="ai-workspace-error" role="alert">{viewError}</p>}
      {duplicateError && <p className="ai-workspace-error" role="alert">{duplicateError}</p>}
      {duplicatePlan && (
        <div className="ai-workspace-editor" role="group" aria-label="确认资料去重">
          <p>正文完全相同的资料中，将删除 {duplicatePlan.remove.length} 份较早副本；保留最新资料和已保存组合引用的副本。
            {duplicatePlan.protectedCount > 0 && ` 已保留 ${duplicatePlan.protectedCount} 份组合引用。`}
          </p>
          <p className="ai-workspace-item-meta">删除后，这些副本各自的名称、文件夹和启用状态也会移除。请先核对：</p>
          <ul>{duplicatePlan.remove.map((item) => <li key={item.id}>{item.name} · {folderName(item.folderId)}</li>)}</ul>
          <div className="ai-workspace-item-actions">
            <ShadcnButton unstyled type="button" className="ai-workspace-btn danger" onClick={confirmDuplicates}>确认删除重复资料</ShadcnButton>
            <ShadcnButton unstyled type="button" className="ai-workspace-btn" onClick={() => setDuplicatePlan(null)}>取消去重</ShadcnButton>
          </div>
        </div>
      )}

      <div className="ai-material-dropzone" onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => { event.preventDefault(); void importFiles(Array.from(event.dataTransfer.files)); }}>
        可拖入文件，单个文件不超过 10 MB；扫描件请先识别文字，旧版 DOC 请另存为 DOCX。
      </div>
      {importError && <p className="ai-workspace-error ai-material-import-error" role="alert">{importError}</p>}
      <XQToastNotice message={importNotice} tone="success" onConsumed={() => setImportNotice("")} />

      <div className="ai-workspace-toolbar ai-workspace-folder-bar">
        <ShadcnButton unstyled
          type="button"
          className="ai-workspace-btn"
          onClick={() => {
            setShowFolderCreator((value) => !value);
            setFolderError("");
            setConfirmFolderDelete(false);
          }}
        >
          {showFolderCreator ? "收起新建文件夹" : "新建文件夹"}
        </ShadcnButton>
        {currentFolder && !confirmFolderDelete && (
          <ShadcnButton unstyled
            type="button"
            className="ai-workspace-btn danger"
            onClick={() => setConfirmFolderDelete(true)}
          >
            删除当前文件夹
          </ShadcnButton>
        )}
        {currentFolder && confirmFolderDelete && (
          <>
            <span className="ai-workspace-item-meta">
              删除「{currentFolder.name}」后，其中资料会移到未分组。
            </span>
            <ShadcnButton unstyled
              type="button"
              className="ai-workspace-btn danger"
              onClick={removeCurrentFolder}
            >
              确认删除文件夹
            </ShadcnButton>
            <ShadcnButton unstyled
              type="button"
              className="ai-workspace-btn"
              onClick={() => setConfirmFolderDelete(false)}
            >
              取消
            </ShadcnButton>
          </>
        )}
        <span className="ai-workspace-item-meta">
          共 {materials.length} 份 · 已启用 {materials.filter((item) => item.enabled).length} 份
        </span>
      </div>

      {showFolderCreator && (
        <div className="ai-workspace-inline-form">
          <ShadcnInput 
            className="ai-workspace-input"
            aria-label="新文件夹名称"
            placeholder="例如：案例库 / 流年笔记"
            value={newFolderName}
            onChange={(event) => setNewFolderName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                createFolder();
              }
            }}
          />
          <ShadcnButton unstyled type="button" className="ai-workspace-btn primary" onClick={createFolder}>
            创建文件夹
          </ShadcnButton>
          {folderError && (
            <p className="ai-workspace-error" role="alert">
              {folderError}
            </p>
          )}
        </div>
      )}

      {draft && (
        <div
          className="ai-workspace-editor"
          role="group"
          aria-label={draft.id ? "编辑资料" : "新建资料"}
        >
          <div className="ai-workspace-field-row">
            <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>资料名称</>}><ShadcnInput 
                className="ai-workspace-input"
                aria-label="资料名称"
                value={draft.name}
                onChange={(event) =>
                  setDraft((current) =>
                    current ? { ...current, name: event.target.value } : current,
                  )
                }
                placeholder="例如：我的八字笔记"
              /></FieldRow>
            <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>所属文件夹</>}><ShadcnNativeSelect 
                className="ai-workspace-select"
                aria-label="资料分组"
                value={draft.folderId}
                onChange={(event) =>
                  setDraft((current) =>
                    current ? { ...current, folderId: event.target.value } : current,
                  )
                }
              >
                <option value="">未分组</option>
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
              </ShadcnNativeSelect></FieldRow>
          </div>
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>资料正文（支持 Markdown / 纯文本）</>}><ShadcnTextarea 
              className="ai-workspace-textarea"
              aria-label="资料正文"
              value={draft.content}
              onChange={(event) =>
                setDraft((current) =>
                  current ? { ...current, content: event.target.value } : current,
                )
              }
              placeholder="粘贴或输入资料正文…"
            /></FieldRow>
          {error && (
            <p className="ai-workspace-error" role="alert">
              {error}
            </p>
          )}
          <div className="ai-workspace-item-actions">
            <ShadcnButton unstyled type="button" className="ai-workspace-btn primary" onClick={saveDraft}>
              保存资料
            </ShadcnButton>
            <ShadcnButton unstyled
              type="button"
              className="ai-workspace-btn"
              onClick={() => {
                setDraft(null);
                setError("");
              }}
            >
              取消编辑
            </ShadcnButton>
          </div>
        </div>
      )}

      {groups.length === 0 ? (
        <p className="ai-workspace-empty">
          {materials.length === 0
            ? "还没有本机资料。可新建资料或导入文件，启用后会进入对话。"
            : "没有匹配的资料，请调整搜索或文件夹筛选。"}
        </p>
      ) : (
        groups.map((group) => (
          <section key={group.key} className="ai-workspace-group">
            {group.title && <h3 className="ai-workspace-folder-heading">
              {group.title}
              <span>{group.items.length}</span>
            </h3>}
            <div className={`ai-workspace-list${materialView === "grid" ? " ai-material-grid" : ""}`}>
              {group.items.map((material) => {
                const isConfirming = confirmDeleteId === material.id;
                return (
                  <article key={material.id} className="ai-workspace-item">
                    <label className="ai-workspace-item-check">
                      <Checkbox
                        aria-label={`启用资料 ${material.name}`}
                        checked={material.enabled}
                        onCheckedChange={() => toggleMaterial(material)}
                      />
                      <span>{material.enabled ? "已启用" : "未启用"}</span>
                    </label>
                    <div className="ai-workspace-item-main">
                      <strong className="ai-workspace-item-title">{material.name}</strong>
                      <span className="ai-workspace-item-meta">
                        {folderName(material.folderId)} · {material.content.length} 字 · 更新{" "}
                        {formatTime(material.updatedAt)}
                      </span>
                      <p className="ai-workspace-item-snippet">
                        {material.content.replace(/\s+/g, " ").slice(0, 140)}
                      </p>
                    </div>
                    <div className="ai-workspace-item-actions">
                      <ShadcnButton unstyled
                        type="button"
                        className="ai-workspace-btn"
                        aria-label={`编辑资料 ${material.name}`}
                        onClick={() => startEdit(material)}
                      >
                        编辑
                      </ShadcnButton>
                      {isConfirming ? (
                        <>
                          <ShadcnButton unstyled
                            type="button"
                            className="ai-workspace-btn danger"
                            aria-label={`确认删除资料 ${material.name}`}
                            onClick={() => removeMaterial(material)}
                          >
                            确认删除
                          </ShadcnButton>
                          <ShadcnButton unstyled
                            type="button"
                            className="ai-workspace-btn"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            取消
                          </ShadcnButton>
                        </>
                      ) : (
                        <ShadcnButton unstyled
                          type="button"
                          className="ai-workspace-btn"
                          aria-label={`删除资料 ${material.name}`}
                          onClick={() => setConfirmDeleteId(material.id)}
                        >
                          删除
                        </ShadcnButton>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))
      )}
    </section>
  );
}
