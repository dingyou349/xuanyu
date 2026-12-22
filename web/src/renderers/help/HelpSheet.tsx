import { navigateAppPath } from "../../routes/router";
import { lazy, Suspense, useEffect, useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { OverlayShell } from "@/components/ui/overlay-chrome";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useUiEnglish } from "../../locale/uiEnglish";
/**
 * 技法「操作手册」弹层（移动端底部抽屉）：标题 + 滚动正文 + 关闭。
 *
 * 对位原版：PC 用页头「帮助」按钮开一个模态框，标题 `${当前页名} · 操作手册`，
 * 正文 `maxHeight: calc(74 * lvh)` 可滚，底部「知道了」关闭；未登记手册的页回落两段通用说明。
 * 本仓按移动端形态做成**底部抽屉**（遮罩 + 贴底、可上滑滚动、右上关闭钮 + 点遮罩关闭），
 * 正文一律是 helpRegistry 里那份**逐字移植**的手册；取不到手册时显示「该技法暂无操作手册」，
 * 不伪造、不回落成别的技法手册（原版回落的通用说明本仓没有对应文本，故不复刻）。
 *
 * 帮助内容纯展示：不进 AI 快照、不写存储、零副作用。
 */
import {
  AI_BRAND_NAME,
  CANONICAL_THEMES,
  CANONICAL_THEME_SLASH_LABEL,
  formatTechniqueCountLabel,
  formatWanxiangIntentCardsSummary,
} from "../../design/uiCopy";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "../../components/ui/dialog";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { useBodyScrollLock } from "../../hooks/useBodyScrollLock";
import { requestReopenOnboarding } from "../../pages/observatory/onboardingSignal";
import { isWorkspaceHelpKey, type WorkspaceHelpKey } from "./helpKeys";
import { getHelpDoc, getHelpTitle } from "./helpRegistry";
import { HelpBookContext, type HelpContext } from "./HelpBook";
import "./help-book.css";
import "./help-sheet.css";

const LazyTermGlossary = lazy(() => import("./TermGlossary"));

/** 未登记手册时的占位文案（不伪造功能说明）。 */
export const HELP_SHEET_EMPTY_TEXT = "该技法暂无操作手册";

interface WorkspaceManualSection {
	title: string;
	items: Array<{ label: string; desc: string }>;
}

interface WorkspaceManual {
	title: string;
	lead: string;
	sections: WorkspaceManualSection[];
}

const WORKSPACE_MANUALS: Record<WorkspaceHelpKey, WorkspaceManual> = {
	home: {
		title: "星台工作台",
		lead: `左侧「${AI_BRAND_NAME}」与右侧「浑天仪 / 3D 穹顶 / 实时盘面」同屏联动；全站 ${formatTechniqueCountLabel()}排盘与历典均可离线运行。`,
		sections: [
			{
				title: "常用任务",
				items: [
					{ label: "切换右侧星台", desc: "在顶部子栏切换「浑天仪」「3D 穹顶」与「实时盘面」；拖拽中轴可调整左右分屏比例，双击复位。" },
					{ label: "填写个人生辰", desc: "点星台下方的档案条（带「示例」徽标时为默认 1990 盘）即可新建或切换个人生辰，自动校准真太阳时。" },
					{ label: "天象问答与投射", desc: `点「✦ 问天象」把当下节气与命盘发给左侧${AI_BRAND_NAME}；点回答中的星象标签可原地投射到右侧盘面。` },
				],
			},
			{
				title: "快捷键指引",
				items: [
					{ label: "⌘K / Ctrl K", desc: "随时打开灵枢指令盘，搜索技法、档案、功能或输入 ?术语 查释义。" },
					{ label: "Alt+1 ~ Alt+4", desc: "在「星台 / 排盘 / 历典 / 档案」四个主空间之间快速直达。" },
					{ label: "Alt+P / Alt+M / ?", desc: "唤起快速切档抽屉 / 切换简明与专业模式 / 打开全站快捷键速查。" },
				],
			},
		],
	},
	techniques: {
		title: "排盘技法库",
		lead: `汇集东方命理、占测与西方星盘 ${formatTechniqueCountLabel()}，全部基于真实星历与传统算法本地离线计算。`,
		sections: [
			{
				title: "常用任务",
				items: [
					{ label: "择象启盘", desc: `按${formatWanxiangIntentCardsSummary(4)}等意图卡片一步选定合适术数。` },
					{ label: "快筛与搜索", desc: "点击生活场景标签筛选技法，或按 / 聚焦搜索框输入关键词（如「桃花」「搬家」「合盘」）。" },
					{ label: "基准档案与调参", desc: "顶部档案条可一键切换基准生辰，或点「临时排盘 / 调参」改算指定时刻与城市经纬度。" },
					{ label: "简明 / 专业切换", desc: "进入具体排盘工作台后，可在顶栏切换「简明解读」（白话要点与术语微注）或「专业排盘」。" },
				],
			},
		],
	},
	lidian: {
		title: "历典",
		lead: "提供传统老黄历宜忌、二十四节气七十二候实算交节时刻与古籍典籍浏览，全程离线可用。",
		sections: [
			{
				title: "常用任务",
				items: [
					{ label: "老黄历与择日", desc: "按公历或农历查看每日干支、值日神煞、彭祖百忌与日常宜忌参考。" },
					{ label: "节气与辟卦", desc: "核对实时太阳黄经、真实交节时刻、七十二候物候及十二消息卦流转。" },
					{ label: "典籍研读", desc: `阅读内置古籍章节，选中原文段落可一键交给${AI_BRAND_NAME}做逐层白话释读。` },
				],
			},
		],
	},
	profile: {
		title: "档案与设置",
		lead: "集中管理本人、家人、朋友与案例生辰档案，并设定全站外观主题与默认研盘模式。",
		sections: [
			{
				title: "常用任务",
				items: [
					{ label: "一句话智能建档", desc: "新建档案支持直接粘贴文本（如「1995年3月15日 14:20 女 北京」）自动识别日期、时辰与经纬度。" },
					{ label: "示例与真实档案", desc: "首次进入的 1990 命盘带有「示例」标识，保存个人生辰后自动切换为你的常用档案。" },
					{
						label: "主题与备份",
						desc: `可切换「${CANONICAL_THEME_SLASH_LABEL}」（${CANONICAL_THEMES.map((t) => `${t.label}：${t.subtitle}`).join("；")}）三态外观，并支持档案备份文件导出与导入。`,
					},
				],
			},
		],
	},
};

export interface HelpSheetProps {
	open: boolean;
	/** 本仓技法 kind（或页面键 ai / astrodata / xuanshi / home / techniques / lidian / profile）；null / 未知键 → 显示占位文案 */
	kind?: string | null;
	ctx?: HelpContext;
	onClose: () => void;
}

export function HelpSheet({ open, kind, ctx, onClose }: HelpSheetProps) {
	useBodyScrollLock(open);
	const isDesktop = useMediaQuery(RESPONSIVE_QUERIES.shellDesktop, true, { widthFallback: true });
	const uiEnglish = useUiEnglish();
	const [showGlossary, setShowGlossary] = useState(false);

	useEffect(() => {
		if (!open || !uiEnglish) setShowGlossary(false);
	}, [open, uiEnglish, kind]);

	const workspaceManual = isWorkspaceHelpKey(kind)
		? kind === "home" && !isDesktop
			? {
				...WORKSPACE_MANUALS.home,
				lead: `「${AI_BRAND_NAME}」对话与星台排盘一体化联动；全站 ${formatTechniqueCountLabel()}与历典均可离线运行。`,
				sections: [
					{
						title: "移动端常用操作",
						items: [
							{ label: "底部导航切换", desc: "使用底部悬浮栏在「星台 / 排盘 / 历典 / 档案」之间自由切换。" },
							{ label: "切换星台视角", desc: "在星台顶部切页切换「浑天仪」「3D 穹顶」与「实时盘面」。" },
							{ label: "填写个人生辰", desc: "轻点当前档案胶囊即可新建或切换个人生辰，自动校准真太阳时。" },
							{ label: "边缘右滑返回", desc: "进入具体排盘或典籍子页后，从屏幕左侧轻滑或点左上角返回上一页。" },
						],
					},
				],
			}
			: WORKSPACE_MANUALS[kind]
		: null;
	const Doc = workspaceManual ? null : getHelpDoc(kind);
	const title = workspaceManual
		? `${workspaceManual.title} · 操作手册`
		: Doc
			? `${getHelpTitle(kind || "")} · 操作手册`
			: "操作手册";

	const handleReopenOnboarding = () => {
		onClose();
		if (typeof window !== "undefined") {
			if (!window.location.pathname.endsWith("/home")) {
				navigateAppPath("/home");
			}
			window.setTimeout(() => {
				requestReopenOnboarding(1);
			}, 0);
		}
	};

	return (
		<Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
			<DialogPortal>
				<DialogOverlay unstyled className="xy-overlay-backdrop help-sheet-backdrop-layer" data-testid="help-sheet-backdrop" />
				<div className="help-sheet-backdrop">
					<DialogPopup className="help-sheet" data-glassy-float aria-label={title}>
						<OverlayShell
							bodyClassName="help-sheet-body"
							title={<DialogTitle className="help-sheet-title">{title}</DialogTitle>}
							close={
								<ShadcnButton
									type="button"
									variant="ghost"
									size="icon-sm"
									className="help-sheet-close xy-ios-close-orb size-8 rounded-full border border-xy-border/65 bg-xy-text/[0.08] text-xy-text-secondary hover:bg-xy-text/[0.14] hover:text-xy-text"
									aria-label="关闭"
									title="关闭"
									onClick={onClose}
								>
									<X size={16} aria-hidden="true" />
								</ShadcnButton>
							}
							footer={
								<div className="flex w-full flex-wrap items-center justify-between gap-2">
									<span className="help-sheet-kbd-hint text-xs text-xy-text-muted">按 <kbd className="xy-kbd">⌘K</kbd> / <kbd className="xy-kbd">Ctrl K</kbd> 可随时检索全站功能</span>
									<span className="help-sheet-touch-hint text-xs text-xy-text-muted">点底栏或右上角菜单可随时切换全站功能</span>
									<ShadcnButton
										type="button"
										variant="outline"
										size="sm"
										className="min-h-11"
										onClick={handleReopenOnboarding}
									>
										<RotateCcw size={14} aria-hidden="true" />
										重新打开新手引导
									</ShadcnButton>
								</div>
							}
						>
							<HelpBookContext.Provider value={ctx ?? { hostTechnique: kind ?? undefined }}>
								{uiEnglish && kind ? (
									<div className="mb-3 flex items-center gap-2 border-b border-xy-hairline pb-2">
										<ShadcnButton
											type="button"
											size="xs"
											variant={!showGlossary ? "default" : "outline"}
											aria-pressed={!showGlossary}
											onClick={() => setShowGlossary(false)}
										>
											操作手册
										</ShadcnButton>
										<ShadcnButton
											type="button"
											size="xs"
											variant={showGlossary ? "default" : "outline"}
											aria-pressed={showGlossary}
											onClick={() => setShowGlossary(true)}
										>
											术语中英对照
										</ShadcnButton>
									</div>
								) : null}
								{uiEnglish && showGlossary ? (
									<Suspense fallback={<div className="py-4 text-xs text-xy-text-muted">加载中…</div>}>
										<LazyTermGlossary kind={kind} />
									</Suspense>
								) : workspaceManual ? (
									<div className="help-book is-compact">
										<div className="help-book-main" role="region" aria-label={title} tabIndex={0}>
											<p className="help-book-crumb">{workspaceManual.title}</p>
											<h2>{workspaceManual.title}</h2>
											<p className="help-book-lead">{workspaceManual.lead}</p>
											{workspaceManual.sections.map((section) => (
												<section key={section.title} className="help-book-section">
													<h3>{section.title}</h3>
													{section.items.map((item) => (
														<div key={item.label} className="help-book-kv">
															<span>{item.label}</span>
															<span>{item.desc}</span>
														</div>
													))}
												</section>
											))}
										</div>
									</div>
								) : Doc ? (
									<Doc />
								) : (
									<div className="py-[18px] px-[2px] text-xy-text-muted">{HELP_SHEET_EMPTY_TEXT}</div>
								)}
							</HelpBookContext.Provider>
						</OverlayShell>
					</DialogPopup>
				</div>
			</DialogPortal>
		</Dialog>
	);
}


