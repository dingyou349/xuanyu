import { OverlayShell } from "@/components/shared/OverlayShell";
import { Button as ShadcnButton } from "@/components/ui/button";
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
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "../../components/ui/dialog";
import { useBodyScrollLock } from "../../components/xq-ui/useBodyScrollLock";
import { getHelpDoc, getHelpTitle } from "./helpRegistry";
import { HelpBookContext, type HelpContext } from "./HelpBook";
import './help-sheet.css';

/** 未登记手册时的占位文案（不伪造功能说明）。 */
export const HELP_SHEET_EMPTY_TEXT = "该技法暂无操作手册";

export interface HelpSheetProps {
	open: boolean;
	/** 本仓技法 kind（或页面键 ai / astrodata / xuanshi）；null / 未知键 → 显示占位文案 */
	kind?: string | null;
	ctx?: HelpContext;
	onClose: () => void;
}

export function HelpSheet({ open, kind, ctx, onClose }: HelpSheetProps) {
	useBodyScrollLock(open);

	const Doc = getHelpDoc(kind);
	const title = Doc ? `${getHelpTitle(kind || "")} · 操作手册` : "操作手册";
	return (
		<Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
			<DialogPortal>
				<div className="help-sheet-backdrop">
					<DialogOverlay unstyled className="help-sheet-backdrop-layer" data-testid="help-sheet-backdrop" />
					<DialogPopup className="help-sheet" data-glassy-float aria-label={title}>
						<OverlayShell bodyClassName="help-sheet-body" title={<DialogTitle className="help-sheet-title">{title}</DialogTitle>}
              close={<ShadcnButton type="button" variant="ghost" size="icon-sm" className="help-sheet-close" aria-label="关闭" onClick={onClose}>×</ShadcnButton>}>
							<HelpBookContext.Provider value={ctx??{hostTechnique:kind??undefined}}>
								{Doc ? <Doc /> : <div style={{ color: "var(--xy-text-muted)", padding: "18px 2px" }}>{HELP_SHEET_EMPTY_TEXT}</div>}
							</HelpBookContext.Provider>
						</OverlayShell>
					</DialogPopup>
				</div>
			</DialogPortal>
		</Dialog>
	);
}

export default HelpSheet;
