import { useMemo, useRef, useState, type ChangeEvent, type Dispatch, type SetStateAction } from "react";
import { auditTreeAgainstRegistry } from "../../platform/zeri/conditionTypes.js";
import type { ZeriConditionRegistry, ZeriUiNode } from "./zeriRegistries";
import {
  downloadJson,
  schemeConfigOf,
  schemeTreeChildCount,
  type ZeriScanCfg,
  type ZeriScanGeo,
  type ZeriScanSchemeRecord,
  type ZeriSchemeHistoryEntry,
  type ZeriSchemeStore,
} from "./zeriScanHelpers";
import type { ZeriRecord } from "./zeriTypes";
import { ZeriButton, ZeriInput } from "./zeriUi";

export interface UseZeriScanSchemesParams {
  schemeStore: ZeriSchemeStore;
  registry: ZeriConditionRegistry;
  cfg: ZeriScanCfg;
  geo: ZeriScanGeo;
  options: ZeriRecord;
  uiTree: ZeriUiNode;
  scanEpoch: number;
  setCfg: Dispatch<SetStateAction<ZeriScanCfg>>;
  setGeo: Dispatch<SetStateAction<ZeriScanGeo>>;
  onLoadScheme?: (rec: ZeriScanSchemeRecord) => void;
  onTreeChange?: (tree: ZeriUiNode) => void;
  onSchemeLoaded: () => void;
}

export function useZeriScanSchemes({
  schemeStore,
  registry,
  cfg,
  geo,
  options,
  uiTree,
  scanEpoch,
  setCfg,
  setGeo,
  onLoadScheme,
  onTreeChange,
  onSchemeLoaded,
}: UseZeriScanSchemesParams) {
  const [schemeName, setSchemeName] = useState("");
  const [schemeMsg, setSchemeMsg] = useState("");
  const [schemeTick, setSchemeTick] = useState(0);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");

  const bumpSchemes = () => setSchemeTick((t) => t + 1);

  const schemes = useMemo<ZeriScanSchemeRecord[]>(() => {
    try { return schemeStore.listSchemes() || []; } catch { return []; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schemeStore, schemeTick]);

  const history = useMemo<ZeriSchemeHistoryEntry[]>(() => {
    try { return schemeStore.listHistory() || []; } catch { return []; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schemeStore, schemeTick, scanEpoch]);

  const applyScheme = (rec: ZeriScanSchemeRecord) => {
    try {
      const issues = rec && rec.tree ? (auditTreeAgainstRegistry(rec.tree, registry.types) as string[]) : [];
      if (issues.length) {
        setSchemeMsg(`方案「${rec?.name || ""}」有 ${issues.length} 处已失效设置：${issues.slice(0, 2).join("；")}${issues.length > 2 ? "；…" : ""}`);
      }
    } catch { /* 审计失败不拦载入 */ }
    if (rec?.tree) onTreeChange?.(rec.tree);
    if (rec?.config) {
      if (rec.config.cfg && rec.config.cfg.startDate) setCfg((c) => ({ ...c, ...rec.config!.cfg }));
      if (rec.config.geo && typeof rec.config.geo === "object") {
        const loaded = rec.config.geo;
        setGeo((g) => ({ ...g, lonDms: undefined, ...loaded }));
      }
      onLoadScheme?.(rec);
    }
    onSchemeLoaded();
  };

  const saveCurrent = () => {
    const r = schemeStore.saveScheme(schemeName, schemeConfigOf(cfg, geo, options), uiTree);
    if (r.ok) { setSchemeName(""); setSchemeMsg(""); bumpSchemes(); }
    else setSchemeMsg(r.msg || "保存失败");
  };

  const commitRename = (id?: string) => {
    if (!id) return;
    const r = schemeStore.renameScheme(id, renameText);
    setSchemeMsg(r.ok ? "已重命名" : r.msg || "重命名失败");
    setRenameId(null);
    bumpSchemes();
  };

  const deleteScheme = (id?: string) => {
    if (id) schemeStore.deleteScheme(id);
    bumpSchemes();
  };

  const onImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file || typeof FileReader === "undefined") return;
    const reader = new FileReader();
    reader.onload = () => {
      const r = schemeStore.importSchemes(`${reader.result ?? ""}`);
      setSchemeMsg(r.ok ? `已导入 ${r.added} 个方案（同名覆盖）` : `导入失败：${r.msg}`);
      bumpSchemes();
    };
    reader.readAsText(file);
  };

  return {
    schemes,
    history,
    bumpSchemes,
    schemeName,
    setSchemeName,
    schemeMsg,
    renameId,
    setRenameId,
    renameText,
    setRenameText,
    onSaveCurrent: saveCurrent,
    onImportFile,
    onApplyScheme: applyScheme,
    onCommitRename: commitRename,
    onDeleteScheme: deleteScheme,
  };
}

export interface ZeriScanSchemesTabProps {
  schemeName: string;
  setSchemeName: Dispatch<SetStateAction<string>>;
  schemeMsg: string;
  schemes: ZeriScanSchemeRecord[];
  history: ZeriSchemeHistoryEntry[];
  schemeFileLabel: string;
  schemeStore: ZeriSchemeStore;
  renameId: string | null;
  setRenameId: Dispatch<SetStateAction<string | null>>;
  renameText: string;
  setRenameText: Dispatch<SetStateAction<string>>;
  onSaveCurrent: () => void;
  onImportFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onApplyScheme: (rec: ZeriScanSchemeRecord) => void;
  onCommitRename: (id?: string) => void;
  onDeleteScheme: (id?: string) => void;
}

export function ZeriScanSchemesTab({
  schemeName,
  setSchemeName,
  schemeMsg,
  schemes,
  history,
  schemeFileLabel,
  schemeStore,
  renameId,
  setRenameId,
  renameText,
  setRenameText,
  onSaveCurrent,
  onImportFile,
  onApplyScheme,
  onCommitRename,
  onDeleteScheme,
}: ZeriScanSchemesTabProps) {
  const schemeImportInputRef = useRef<HTMLInputElement>(null);

  return (
    <div>
      <div className="zeri-scan-row">
        <ZeriInput
          ariaLabel="方案名"
          width={150}
          placeholder="方案名…"
          value={schemeName}
          onChange={setSchemeName}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "Enter" && schemeName.trim()) {
              event.preventDefault();
              onSaveCurrent();
            }
          }}
        />
        <ZeriButton text="保存方案" disabled={!schemeName.trim()} onClick={onSaveCurrent} />
        <ZeriButton
          text="导出全部方案"
          disabled={!schemes.length}
          onClick={() => downloadJson(schemeStore.exportSchemes(), `${schemeFileLabel}_${new Date().toISOString().slice(0, 10)}.json`)}
        />
        <ZeriButton text="导入方案" onClick={() => schemeImportInputRef.current?.click()} />
        <input
          ref={schemeImportInputRef}
          type="file"
          accept=".json,application/json"
          aria-label="导入方案文件"
          className="zeri-import-hidden"
          onChange={onImportFile}
        />
      </div>
      {schemeMsg ? <div className="zeri-scan-label">{schemeMsg}</div> : null}

      <div className="zeri-scan-label">已存方案（{schemes.length}）</div>
      {!schemes.length ? <div className="zeri-scan-label">暂无已存方案——上方「保存方案」。</div> : null}
      {schemes.map((s) => (
        <div key={s.id || s.name} className="zeri-scheme-row">
          {renameId === s.id ? (
            <>
              <ZeriInput
                ariaLabel="方案新名"
                width={150}
                value={renameText}
                onChange={setRenameText}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                  if (event.key === "Enter") {
                    event.preventDefault();
                    onCommitRename(s.id);
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    setRenameId(null);
                  }
                }}
              />
              <ZeriButton text="存" primary onClick={() => onCommitRename(s.id)} />
              <ZeriButton text="取消" onClick={() => setRenameId(null)} />
            </>
          ) : (
            <>
              <span className="zeri-scheme-name">{s.name}</span>
              <span className="zeri-scheme-meta">{(s.savedAt || "").replace("T", " ").slice(0, 16)}</span>
              <span className="zeri-scheme-meta">{schemeTreeChildCount(s.tree)} 条</span>
              <ZeriButton text="载入" onClick={() => onApplyScheme(s)} />
              <ZeriButton text="改名" onClick={() => { setRenameId(s.id || null); setRenameText(s.name); }} />
              <ZeriButton
                text="导出"
                onClick={() => downloadJson(schemeStore.exportSchemes([s.id as string]), `${schemeFileLabel}_${s.name}.json`)}
              />
              <ZeriButton text="删除" danger onClick={() => onDeleteScheme(s.id)} />
            </>
          )}
        </div>
      ))}

      {history.length ? (
        <div className="zeri-history-block">
          <div className="zeri-scan-label">最近找局（{history.length}）</div>
          {history.slice(0, 10).map((h, i) => (
            <div key={i} className="zeri-scheme-row">
              <span className="zeri-history-time">{(h.at || "").replace("T", " ").slice(0, 16)}</span>
              <span className="zeri-scheme-meta">
                {h.config?.cfg ? `${h.config.cfg.startDate} ~ ${h.config.cfg.endDate}` : ""}
              </span>
              <ZeriButton text="载入" onClick={() => onApplyScheme({ name: "最近找局", config: h.config, tree: h.tree })} />
            </div>
          ))}
        </div>
      ) : null}

      <div className="zeri-hint-text">
        导出的方案文件可跨设备分享；导入同名方案将覆盖本地记录，文件格式不符时会自动拦截。
      </div>
    </div>
  );
}
