import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import { ToastNotice } from "../components/shared";
import {
  extractMaterialFile,
  runMaterialFileBatchImport,
} from "./aiMaterialFileImport";
import {
  AI_WORKSPACE_LIMITS,
  createFolderRecord,
  createMaterialRecord,
  loadMaterialView,
  saveMaterialView,
  type AiMaterialView,
  type AiLocalMaterial,
  type AiMaterialFolder,
} from "./aiWorkspaceStore";
import {
  filterAndSortMaterials,
  groupMaterialsByFolder,
  planDuplicates,
  UNFILED,
  validateMaterialDraft,
  type DuplicatePlan,
  type MaterialDraft,
} from "./aiMaterialsHelpers";
import {
  AiMaterialDraftEditor,
  AiMaterialDuplicateConfirm,
  AiMaterialFolderBar,
  AiMaterialGroupList,
} from "./AiMaterialsListSection";

export interface AiMaterialsPanelProps {
  materials: AiLocalMaterial[];
  folders: AiMaterialFolder[];
  importing?: boolean;
  importError?: string;
  importNotice?: string;
  onImportFiles?: (files: File[], targetFolder: string | null) => Promise<void>;
  onClearImportNotice?: () => void;
  onChangeMaterials: (next: AiLocalMaterial[]) => void;
  onChangeFolders: (next: AiMaterialFolder[]) => void;
}

export function AiMaterialsPanel({
  materials,
  folders,
  importing: importingProp,
  importError: importErrorProp,
  importNotice: importNoticeProp,
  onImportFiles,
  onClearImportNotice,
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
  const [localImporting, setLocalImporting] = useState(false);
  const [localImportError, setLocalImportError] = useState("");
  const [localImportNotice, setLocalImportNotice] = useState("");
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
    return () => {
      alive.current = false;
    };
  }, []);

  const importing = importingProp ?? localImporting;
  const importError = importErrorProp ?? localImportError;
  const importNotice = localImportNotice || (importNoticeProp ?? "");

  async function importFiles(files: File[]) {
    if (!files.length) return;
    const targetFolder = folderFilter !== "all" && folderFilter !== UNFILED ? folderFilter : null;
    if (onImportFiles) {
      await onImportFiles(files, targetFolder);
      return;
    }
    if (importBusy.current) return;
    importBusy.current = true;
    setLocalImporting(true);
    setLocalImportError("");
    try {
      const outcome = await runMaterialFileBatchImport({
        files,
        targetFolder,
        getMaterials: () => currentMaterials.current,
        getFolders: () => currentFolders.current,
        onCommit: onChangeMaterials,
        extractFile: extractMaterialFile,
      });
      if (!alive.current) return;
      if (outcome.notice) setLocalImportNotice(outcome.notice);
      if (outcome.error) setLocalImportError(outcome.error);
    } finally {
      importBusy.current = false;
      if (alive.current) setLocalImporting(false);
    }
  }

  const folderLookup = useMemo(
    () => new Map(folders.map((folder) => [folder.id, folder.name])),
    [folders],
  );

  const folderName = (folderId: string | null) =>
    (folderId && folderLookup.get(folderId)) || "未分组";

  const visible = useMemo(
    () => filterAndSortMaterials(materials, folderFilter, keyword, sortBy),
    [materials, folderFilter, keyword, sortBy],
  );

  const groups = useMemo(
    () => groupMaterialsByFolder(visible, folders, folderLookup, folderFilter),
    [visible, folders, folderLookup, folderFilter],
  );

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
    const validationError = validateMaterialDraft(draft, materials);
    if (validationError) {
      setError(validationError);
      return;
    }
    const name = draft.name.trim();
    const content = draft.content.trim();
    const folderId = draft.folderId || null;
    if (draft.id) {
      onChangeMaterials(
        materials.map((material) =>
          material.id === draft.id
            ? { ...material, name, content, folderId, updatedAt: Date.now() }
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
      setLocalImportNotice(
        plan.protectedCount ? "重复资料均受已保存组合引用，已保留。" : "未发现重复资料",
      );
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
    setLocalImportNotice(`已删除 ${removed.size} 份重复资料`);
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
        <Badge variant="secondary">仅本机</Badge>
      </div>

      <div className="ai-workspace-notice">
        资料保存在当前浏览器；启用后，提取的文字会随对话发送给所选模型服务。
        清除浏览器站点数据会丢失这些资料。
      </div>

      <div className="ai-workspace-toolbar">
        <ShadcnInput
          type="search"
          className="ai-workspace-input ai-workspace-search md:w-auto! md:flex-[1_1_220px]!"
          aria-label="搜索资料"
          placeholder="搜索资料名称或正文…"
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
        />
        <ShadcnNativeSelect
          className="ai-workspace-select ai-workspace-folder-filter md:w-auto! md:flex-[0_1_150px]!"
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
        <ShadcnNativeSelect
          className="ai-workspace-select md:w-auto! md:flex-[0_1_150px]!"
          aria-label="资料排序"
          value={sortBy}
          onChange={(event) => setSortBy(event.target.value as "updated" | "name" | "size")}
        >
          <option value="updated">按更新时间</option>
          <option value="name">按名称</option>
          <option value="size">按大小（字数）</option>
        </ShadcnNativeSelect>
        <ShadcnNativeSelect
          className="ai-workspace-select md:w-auto! md:flex-[0_1_150px]!"
          aria-label="资料视图"
          value={materialView}
          onChange={(event) => {
            const next = event.target.value as AiMaterialView;
            setMaterialView(next);
            setViewError(saveMaterialView(next) ? "" : "视图偏好未能保存，当前页面仍可使用。");
          }}
        >
          <option value="grid">卡片视图</option>
          <option value="list">列表视图</option>
        </ShadcnNativeSelect>
        <ShadcnButton type="button" variant="default" size="xs" className="ai-workspace-btn primary" onClick={startCreate}>
          新建资料
        </ShadcnButton>
        <label className={`ai-workspace-btn ai-material-import-button${importing ? " is-disabled" : ""}`}>
          {importing ? "正在导入…" : "导入文件"}
          <ShadcnInput
            type="file"
            className="ai-material-file-input"
            aria-label="选择资料文件"
            accept=".txt,.md,.markdown,.docx,.pdf"
            multiple
            disabled={importing}
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files || []);
              event.currentTarget.value = "";
              void importFiles(files);
            }}
          />
        </label>
        <ShadcnButton type="button" variant="outline" size="xs" className="ai-workspace-btn" onClick={findDuplicates}>
          去重
        </ShadcnButton>
      </div>

      {viewError && <p className="ai-workspace-error" role="alert">{viewError}</p>}
      {duplicateError && <p className="ai-workspace-error" role="alert">{duplicateError}</p>}
      {duplicatePlan && (
        <AiMaterialDuplicateConfirm
          plan={duplicatePlan}
          folderName={folderName}
          onConfirm={confirmDuplicates}
          onCancel={() => setDuplicatePlan(null)}
        />
      )}

      <div
        className="ai-material-dropzone"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void importFiles(Array.from(event.dataTransfer.files));
        }}
      >
        可拖入文件，单个文件不超过 10 MB；扫描件请先识别文字，旧版 DOC 请另存为 DOCX。
      </div>
      {importError && <p className="ai-workspace-error ai-material-import-error" role="alert">{importError}</p>}
      <ToastNotice
        message={importNotice}
        tone="success"
        onConsumed={() => {
          setLocalImportNotice("");
          onClearImportNotice?.();
        }}
      />

      <AiMaterialFolderBar
        showFolderCreator={showFolderCreator}
        newFolderName={newFolderName}
        folderError={folderError}
        currentFolder={currentFolder}
        confirmFolderDelete={confirmFolderDelete}
        totalCount={materials.length}
        enabledCount={materials.filter((item) => item.enabled).length}
        onToggleCreator={() => {
          setShowFolderCreator((value) => !value);
          setFolderError("");
          setConfirmFolderDelete(false);
        }}
        onChangeNewFolderName={setNewFolderName}
        onCreateFolder={createFolder}
        onRequestDeleteFolder={() => setConfirmFolderDelete(true)}
        onConfirmDeleteFolder={removeCurrentFolder}
        onCancelDeleteFolder={() => setConfirmFolderDelete(false)}
      />

      {draft && (
        <AiMaterialDraftEditor
          draft={draft}
          folders={folders}
          error={error}
          onChangeDraft={setDraft}
          onSave={saveDraft}
          onCancel={() => {
            setDraft(null);
            setError("");
          }}
        />
      )}

      <AiMaterialGroupList
        groups={groups}
        totalCount={materials.length}
        materialView={materialView}
        confirmDeleteId={confirmDeleteId}
        folderName={folderName}
        onToggleMaterial={toggleMaterial}
        onStartEdit={startEdit}
        onRequestDelete={setConfirmDeleteId}
        onConfirmDelete={removeMaterial}
        onCancelDelete={() => setConfirmDeleteId(null)}
      />
    </section>
  );
}
