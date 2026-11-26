import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
// 一掌经事盘存档控件：只调用既有 archiveRepository，不另造存储。
//
// 保存：当前真实生时/设置 + buildYizhangjingModel 的完整模型写入本地档案（recordType=case）。
// 载入：读取同一 kind 的事盘，经 parseYiZhangJingCase 严格校验后原样渲染模型；
//       坏档/旧档明确报错，绝不改当前盘面、绝不显示示例盘。
import { useEffect, useRef, useState } from "react";
import { archiveRepository, type ArchiveRepository } from "../../archive/repository";
import type { ArchiveMetadata, ArchiveSummary } from "../../archive/types";
import { archiveError } from "../../archive/SavePanel";
import type { Chart } from "../../types";
import { XQSelect, XQToastNotice } from "../../components/xq-ui";
import { parseYiZhangJingCase, type YiZhangJingCaseSnapshot } from "./yizhangjingCase";

export interface YiZhangJingCaseSavePayload {
	chart: Chart;
	metadata: ArchiveMetadata;
}

type Notice = { tone: "ok" | "error"; text: string } | null;

export interface YiZhangJingCaseArchiveProps {
	/** 测试注入；生产缺省用全局本地档案库。 */
	repository?: ArchiveRepository;
	buildSave: () => YiZhangJingCaseSavePayload;
	saveBlockedReason: string;
	loadedId: string | null;
	loadedName?: string;
	onLoad: (snapshot: YiZhangJingCaseSnapshot) => void;
	onClearLoaded: () => void;
}

export function YiZhangJingCaseArchive({
	repository, buildSave, saveBlockedReason, loadedId, loadedName, onLoad, onClearLoaded,
}: YiZhangJingCaseArchiveProps) {
	const repo = repository ?? archiveRepository;
	const [records, setRecords] = useState<ArchiveSummary[] | null>(null);
	const [selectedId, setSelectedId] = useState("");
	const [busy, setBusy] = useState<"save" | "load" | null>(null);
	const [notice, setNotice] = useState<Notice>(null);
	const [listError, setListError] = useState("");
	const [refreshToken, setRefreshToken] = useState(0);
	const alive = useRef(true);
	const inFlight = useRef(false);
	const epoch = useRef(0);

	useEffect(() => {
		alive.current = true;
		return () => { alive.current = false; epoch.current += 1; };
	}, []);

	useEffect(() => {
		let cancelled = false;
		const token = ++epoch.current;
		setListError("");
		repo.listLocal({ kind: "yizhangjing", recordType: "case" })
			.then((rows) => {
				if (cancelled || token !== epoch.current) return;
				setRecords(rows);
				setSelectedId((previous) => {
					if (previous && rows.some((row) => row.id === previous)) return previous;
					if (loadedId && rows.some((row) => row.id === loadedId)) return loadedId;
					return rows[0]?.id ?? "";
				});
			})
			.catch((error) => {
				if (cancelled || token !== epoch.current) return;
				setRecords([]);
				setListError(`读取事盘列表失败：${archiveError(error)}`);
			});
		return () => { cancelled = true; };
	}, [repo, loadedId, refreshToken]);

	async function save() {
		if (inFlight.current) return;
		if (saveBlockedReason) {
			setNotice({ tone: "error", text: saveBlockedReason });
			return;
		}
		inFlight.current = true;
		setBusy("save");
		setNotice(null);
		try {
			const payload = buildSave();
			const saved = await repo.saveLocal(payload.chart, payload.metadata);
			if (!alive.current) return;
			setSelectedId(saved.id);
			setRefreshToken((value) => value + 1);
			setNotice({ tone: "ok", text: `已保存事盘「${saved.name}」（本地档案，仅此设备）。` });
		} catch (error) {
			if (alive.current) setNotice({ tone: "error", text: `保存失败：${archiveError(error)}` });
		} finally {
			inFlight.current = false;
			if (alive.current) setBusy(null);
		}
	}

	async function load() {
		if (inFlight.current) return;
		if (!selectedId) {
			setNotice({ tone: "error", text: "请先选择一则已存事盘。" });
			return;
		}
		inFlight.current = true;
		setBusy("load");
		setNotice(null);
		try {
			const record = await repo.getLocal(selectedId);
			if (!record) throw new Error("未找到该事盘档案（可能已被删除或清理）。");
			const snapshot = parseYiZhangJingCase(record);
			if (!alive.current) return;
			onLoad(snapshot);
			setNotice({ tone: "ok", text: `已载入事盘「${record.name}」：按档案保存的结果显示，未重算。` });
		} catch (error) {
			if (alive.current) setNotice({ tone: "error", text: `载入失败：${archiveError(error)}` });
		} finally {
			inFlight.current = false;
			if (alive.current) setBusy(null);
		}
	}

	function clearLoaded() {
		onClearLoaded();
		setNotice({ tone: "ok", text: "已返回当前盘，不再显示档案结果。" });
	}

	return (
		<Card as="section" size="sm"
			className={`${INFO_CARD} yizhangjing-case-archive gap-2 py-2`}
			data-testid="yizhangjing-case-archive"
			aria-label="一掌经事盘存档"
		>
			<SectionHeader title="事盘存档" titleAs="h3" className="items-center"
				description={!records ? "正在读取事盘…" : records.length === 0 && !listError && !loadedId ? "暂无已存事盘" : undefined}
				action={
					<Button size="sm" disabled={busy !== null || !!saveBlockedReason} title={saveBlockedReason || "保存当前真实输入、完整模型与排盘设置"} onClick={() => { void save(); }} variant="outline" type="button">
						{busy === "save" ? "保存中…" : "存为事盘"}
					</Button>
				}
			/>
			{records && records.length > 0 && (
				<div className="yizhangjing-archive-actions">
					<XQSelect ariaLabel="已存事盘" value={selectedId}
						disabled={busy !== null}
						onChange={(value) => { setSelectedId(value); setNotice(null); }}
						options={records.map((row) => ({ value: row.id, label: row.name }))} />
					<Button size="sm" disabled={busy !== null || !selectedId} onClick={() => { void load(); }} variant="outline" type="button">
						{busy === "load" ? "载入中…" : "载入事盘"}
					</Button>
				</div>
			)}
			{saveBlockedReason && !loadedId ? <div className="yizhangjing-info-note" role="status">{saveBlockedReason}</div> : null}
			{listError ? <div data-inspector-status="error" className="text-xs text-xy-danger" role="status">{listError}</div> : null}
			<XQToastNotice message={notice?.text ?? ""} tone={notice?.tone === "error" ? "danger" : "success"} onConsumed={() => setNotice(null)} />
			{loadedId ? (
				<div className="flex flex-wrap items-center justify-between gap-2 border-t border-xy-border pt-2">
					<p className="yizhangjing-info-note min-w-0 flex-1">当前显示档案原结果（不重算）{loadedName ? `：${loadedName}` : ""}。</p>
					<Button size="sm" disabled={busy !== null} onClick={clearLoaded} variant="outline" type="button">
						返回当前盘
					</Button>
				</div>
			) : null}
		</Card>
	);
}
