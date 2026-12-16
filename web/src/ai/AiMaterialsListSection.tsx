import { FieldRow } from "@/components/shared/FieldLayout";
import { AUTO_GRID_COMPACT } from "@/components/shared/surfaces";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { cn } from "@/design/cn";
import {
  formatAiTimestamp,
  type AiLocalMaterial,
  type AiMaterialFolder,
  type AiMaterialView,
} from "./aiWorkspaceStore";
import type { DuplicatePlan, MaterialDraft, MaterialGroup } from "./aiMaterialsHelpers";

export function AiMaterialDuplicateConfirm({
  plan,
  folderName,
  onConfirm,
  onCancel,
}: {
  plan: DuplicatePlan;
  folderName: (folderId: string | null) => string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="ai-workspace-editor" role="group" aria-label="确认资料去重">
      <p>
        正文完全相同的资料中，将删除 {plan.remove.length} 份较早副本；保留最新资料和已保存组合引用的副本。
        {plan.protectedCount > 0 && ` 已保留 ${plan.protectedCount} 份组合引用。`}
      </p>
      <p className="ai-workspace-item-meta">删除后，这些副本各自的名称、文件夹和启用状态也会移除。请先核对：</p>
      <ul>
        {plan.remove.map((item) => (
          <li key={item.id}>
            {item.name} · {folderName(item.folderId)}
          </li>
        ))}
      </ul>
      <div className="ai-workspace-item-actions">
        <ShadcnButton type="button" variant="destructive" size="xs" className="ai-workspace-btn danger" onClick={onConfirm}>
          确认删除重复资料
        </ShadcnButton>
        <ShadcnButton type="button" variant="outline" size="xs" className="ai-workspace-btn" onClick={onCancel}>
          取消去重
        </ShadcnButton>
      </div>
    </div>
  );
}

export function AiMaterialDraftEditor({
  draft,
  folders,
  error,
  onChangeDraft,
  onSave,
  onCancel,
}: {
  draft: MaterialDraft;
  folders: readonly AiMaterialFolder[];
  error: string;
  onChangeDraft: (updater: (current: MaterialDraft | null) => MaterialDraft | null) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="ai-workspace-editor"
      role="group"
      aria-label={draft.id ? "编辑资料" : "新建资料"}
    >
      <div className="ai-workspace-field-row">
        <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>资料名称</>}>
          <ShadcnInput
            className="ai-workspace-input"
            aria-label="资料名称"
            value={draft.name}
            onChange={(event) =>
              onChangeDraft((current) =>
                current ? { ...current, name: event.target.value } : current,
              )
            }
            placeholder="例如：我的八字笔记"
          />
        </FieldRow>
        <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>所属文件夹</>}>
          <ShadcnNativeSelect
            className="ai-workspace-select"
            aria-label="资料分组"
            value={draft.folderId}
            onChange={(event) =>
              onChangeDraft((current) =>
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
          </ShadcnNativeSelect>
        </FieldRow>
      </div>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>资料正文（支持 Markdown / 纯文本）</>}>
        <ShadcnTextarea
          className="ai-workspace-textarea"
          aria-label="资料正文"
          value={draft.content}
          onChange={(event) =>
            onChangeDraft((current) =>
              current ? { ...current, content: event.target.value } : current,
            )
          }
          placeholder="粘贴或输入资料正文…"
        />
      </FieldRow>
      {error && (
        <p className="ai-workspace-error" role="alert">
          {error}
        </p>
      )}
      <div className="ai-workspace-item-actions">
        <ShadcnButton type="button" variant="default" size="xs" className="ai-workspace-btn primary" onClick={onSave}>
          保存资料
        </ShadcnButton>
        <ShadcnButton type="button" variant="outline" size="xs" className="ai-workspace-btn" onClick={onCancel}>
          取消编辑
        </ShadcnButton>
      </div>
    </div>
  );
}

export function AiMaterialGroupList({
  groups,
  totalCount,
  materialView,
  confirmDeleteId,
  folderName,
  onToggleMaterial,
  onStartEdit,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: {
  groups: readonly MaterialGroup[];
  totalCount: number;
  materialView: AiMaterialView;
  confirmDeleteId: string | null;
  folderName: (folderId: string | null) => string;
  onToggleMaterial: (material: AiLocalMaterial) => void;
  onStartEdit: (material: AiLocalMaterial) => void;
  onRequestDelete: (id: string) => void;
  onConfirmDelete: (material: AiLocalMaterial) => void;
  onCancelDelete: () => void;
}) {
  if (groups.length === 0) {
    return (
      <p className="ai-workspace-empty">
        {totalCount === 0
          ? "还没有本机资料。可新建资料或导入文件，启用后会进入对话。"
          : "没有匹配的资料，请调整搜索或文件夹筛选。"}
      </p>
    );
  }

  return (
    <>
      {groups.map((group) => (
        <section key={group.key} className="ai-workspace-group">
          {group.title && (
            <h3 className="ai-workspace-folder-heading">
              {group.title}
              <span>{group.items.length}</span>
            </h3>
          )}
          <div
            className={cn(
              "ai-workspace-list",
              materialView === "grid" && [AUTO_GRID_COMPACT, "ai-material-grid grid!"],
            )}
          >
            {group.items.map((material) => {
              const isConfirming = confirmDeleteId === material.id;
              return (
                <article
                  key={material.id}
                  className={cn("ai-workspace-item", materialView === "grid" && "min-w-0 flex-col!")}
                >
                  <label className="ai-workspace-item-check">
                    <Checkbox
                      aria-label={`启用资料 ${material.name}`}
                      checked={material.enabled}
                      onCheckedChange={() => onToggleMaterial(material)}
                    />
                    <span>{material.enabled ? "已启用" : "未启用"}</span>
                  </label>
                  <div
                    className={cn(
                      "ai-workspace-item-main",
                      materialView === "grid" && "w-full! flex-auto!",
                    )}
                  >
                    <strong className="ai-workspace-item-title">{material.name}</strong>
                    <span className="ai-workspace-item-meta">
                      {folderName(material.folderId)} · {material.content.length} 字 · 更新{" "}
                      {formatAiTimestamp(material.updatedAt)}
                    </span>
                    <p className="ai-workspace-item-snippet">
                      {material.content.replace(/\s+/g, " ").slice(0, 140)}
                    </p>
                  </div>
                  <div className="ai-workspace-item-actions">
                    <ShadcnButton
                      type="button"
                      variant="outline"
                      size="xs"
                      className="ai-workspace-btn"
                      aria-label={`编辑资料 ${material.name}`}
                      onClick={() => onStartEdit(material)}
                    >
                      编辑
                    </ShadcnButton>
                    {isConfirming ? (
                      <>
                        <ShadcnButton
                          type="button"
                          variant="destructive"
                          size="xs"
                          className="ai-workspace-btn danger"
                          aria-label={`确认删除资料 ${material.name}`}
                          onClick={() => onConfirmDelete(material)}
                        >
                          确认删除
                        </ShadcnButton>
                        <ShadcnButton
                          type="button"
                          variant="outline"
                          size="xs"
                          className="ai-workspace-btn"
                          onClick={onCancelDelete}
                        >
                          取消
                        </ShadcnButton>
                      </>
                    ) : (
                      <ShadcnButton
                        type="button"
                        variant="outline"
                        size="xs"
                        className="ai-workspace-btn"
                        aria-label={`删除资料 ${material.name}`}
                        onClick={() => onRequestDelete(material.id)}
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
      ))}
    </>
  );
}

export function AiMaterialFolderBar({
  showFolderCreator,
  newFolderName,
  folderError,
  currentFolder,
  confirmFolderDelete,
  totalCount,
  enabledCount,
  onToggleCreator,
  onChangeNewFolderName,
  onCreateFolder,
  onRequestDeleteFolder,
  onConfirmDeleteFolder,
  onCancelDeleteFolder,
}: {
  showFolderCreator: boolean;
  newFolderName: string;
  folderError: string;
  currentFolder: AiMaterialFolder | null;
  confirmFolderDelete: boolean;
  totalCount: number;
  enabledCount: number;
  onToggleCreator: () => void;
  onChangeNewFolderName: (value: string) => void;
  onCreateFolder: () => void;
  onRequestDeleteFolder: () => void;
  onConfirmDeleteFolder: () => void;
  onCancelDeleteFolder: () => void;
}) {
  return (
    <>
      <div className="ai-workspace-toolbar ai-workspace-folder-bar">
        <ShadcnButton
          type="button"
          variant="outline"
          size="xs"
          className="ai-workspace-btn"
          onClick={onToggleCreator}
        >
          {showFolderCreator ? "收起新建文件夹" : "新建文件夹"}
        </ShadcnButton>
        {currentFolder && !confirmFolderDelete && (
          <ShadcnButton
            type="button"
            variant="destructive"
            size="xs"
            className="ai-workspace-btn danger"
            onClick={onRequestDeleteFolder}
          >
            删除当前文件夹
          </ShadcnButton>
        )}
        {currentFolder && confirmFolderDelete && (
          <>
            <span className="ai-workspace-item-meta">
              删除「{currentFolder.name}」后，其中资料会移到未分组。
            </span>
            <ShadcnButton
              type="button"
              variant="destructive"
              size="xs"
              className="ai-workspace-btn danger"
              onClick={onConfirmDeleteFolder}
            >
              确认删除文件夹
            </ShadcnButton>
            <ShadcnButton
              type="button"
              variant="outline"
              size="xs"
              className="ai-workspace-btn"
              onClick={onCancelDeleteFolder}
            >
              取消
            </ShadcnButton>
          </>
        )}
        <span className="ai-workspace-item-meta">
          共 {totalCount} 份 · 已启用 {enabledCount} 份
        </span>
      </div>

      {showFolderCreator && (
        <div className="ai-workspace-inline-form">
          <ShadcnInput
            className="ai-workspace-input"
            aria-label="新文件夹名称"
            placeholder="例如：案例库 / 流年笔记"
            value={newFolderName}
            onChange={(event) => onChangeNewFolderName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                event.preventDefault();
                onCreateFolder();
              }
            }}
          />
          <ShadcnButton type="button" variant="default" size="xs" className="ai-workspace-btn primary" onClick={onCreateFolder}>
            创建文件夹
          </ShadcnButton>
          {folderError && (
            <p className="ai-workspace-error" role="alert">
              {folderError}
            </p>
          )}
        </div>
      )}
    </>
  );
}
