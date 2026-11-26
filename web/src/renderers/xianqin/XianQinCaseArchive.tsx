import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
// 演禽事盘存档控件：只调用既有 archiveRepository，不另造存储。
//
// 保存：把面板当前真实输入 + 当前实算结果 + 演法设置写入本地档案（recordType=case）。
// 载入：读取同一 kind 的事盘，经 parseXianQinCase 严格校验后交给面板原样渲染；
//       坏档/旧档明确报错，绝不改当前盘面、绝不显示示例盘。
import { useEffect, useRef, useState } from "react";
import { archiveRepository, type ArchiveRepository } from "../../archive/repository";
import type { ArchiveMetadata, ArchiveSummary } from "../../archive/types";
import { archiveError } from "../../archive/SavePanel";
import type { Chart } from "../../types";

import { XQSelect } from "../../components/xq-ui/XQSelect";
import { XQToastNotice } from "../../components/xq-ui/XQToast";
import { parseXianQinCase, type XianQinCaseSnapshot } from "./xianqinCase";

export interface XianQinCaseSavePayload {
	chart: Chart;
	metadata: ArchiveMetadata;
}

type Notice = { tone: "ok" | "error"; text: string } | null;

export interface XianQinCaseArchiveProps {
	/** 测试注入；生产缺省用全局本地档案库。 */
	repository?: ArchiveRepository;
	/** 由面板提供当前真实输入/结果/设置；不可保存时抛错（中文原因）。 */
	buildSave: () => XianQinCaseSavePayload;
	/** 非空表示禁止保存，并作为原因展示。 */
	saveBlockedReason: string;
	loadedId: string | null;
	loadedName?: string;
	onLoad: (snapshot: XianQinCaseSnapshot) => void;
	onClearLoaded: () => void;
}

export function XianQinCaseArchive({
	repository, buildSave, saveBlockedReason, loadedId, loadedName, onLoad, onClearLoaded,
}: XianQinCaseArchiveProps) {
	const repo = repository ?? archiveRepository;
	const [records, setRecords] = useState<ArchiveSummary[]>([]);
	const [selectedId, setSelectedId] = useState("");
	const [busy, setBusy] = useState<"save" | "load" | null>(null);
	const [notice, setNotice] = useState<Notice>(null);
	const [listError, setListError] = useState("");
	const [refreshToken, setRefreshToken] = useState(0);
	const alive = useRef(true);
	const inFlight = useRef(false);
	const epoch = useRef(0);

	useEffect(() => () => {
		alive.current = false;
		epoch.current += 1;
	}, []);

	useEffect(() => {
		let cancelled = false;
		const token = ++epoch.current;
		setListError("");
		repo.listLocal({ kind: "xianqin", recordType: "case" })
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
			const snapshot = parseXianQinCase(record);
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
			className={`${INFO_CARD} xianqin-case-archive mb-2 box-border max-w-full gap-2`}
			data-testid="xianqin-case-archive"
			aria-label="演禽事盘存档"
		>
			<SectionHeader title="事盘存档 · 存为 / 载入" titleAs="h4" />
			<div className="flex min-w-0 flex-wrap items-center gap-1.5">
				<Button size="sm" disabled={busy !== null || !!saveBlockedReason} title={saveBlockedReason || "保存当前真实输入、实算结果与演法设置"} onClick={() => { void save(); }} variant="outline" type="button">
					{busy === "save" ? "保存中…" : "存为事盘"}
				</Button>
				<div className="min-w-0 max-w-full flex-[1_1_8rem]">
					<XQSelect ariaLabel="已存事盘" value={records.length ? selectedId : "no-records"}
						disabled={busy !== null || !records.length}
						onChange={(value) => { setSelectedId(value); setNotice(null); }}
						options={records.length ? records.map((row) => ({ value: row.id, label: row.name })) : [{ value: "no-records", label: "暂无已存事盘" }]} />
				</div>
				<Button size="sm" disabled={busy !== null || !selectedId} onClick={() => { void load(); }} variant="outline" type="button">
					{busy === "load" ? "载入中…" : "载入事盘"}
				</Button>
				{loadedId ? (
					<Button size="sm" disabled={busy !== null} onClick={clearLoaded} variant="outline" type="button">
						返回当前盘
					</Button>
				) : null}
			</div>
			{saveBlockedReason ? <div className="text-xs leading-relaxed text-xy-text-secondary" role="status">{saveBlockedReason}</div> : null}
			{listError ? <div className="text-xs leading-relaxed text-xy-danger" role="status">{listError}</div> : null}
			<XQToastNotice message={notice?.text ?? ""} tone={notice?.tone === "error" ? "danger" : "success"} onConsumed={() => setNotice(null)} />
			{loadedId ? (
				<div className="text-xs leading-relaxed text-xy-text-secondary">
					当前显示档案原结果（不重算）{loadedName ? `：${loadedName}` : ""}。
				</div>
			) : null}
		</Card>
	);
}
