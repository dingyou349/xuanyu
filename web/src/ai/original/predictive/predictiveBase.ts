/**
 * 星阙原版「推运 AI 快照」共享基础层 —— **转出层**（单一实现，无副本）。
 *
 * 原版来源：`utils/astroAiSnapshot.js:1956-2146`
 *  （buildPredictiveBirthLines / buildPredictiveBirthHeaderLines / buildCurrentMomentLines /
 *    PREDICTIVE_METHOD_NOTES / buildMethodNoteLines；原文件 sha256 FA6C9129…82EA）
 *
 * 历史：本文件早先是「临时自包含」实现（task-14 共享层未落盘时的权宜件）。task-14 已落盘
 * `web/src/ai/original/astro/astroAiSnapshot.ts`（逐字 + @ts-nocheck），故此处改为**纯转出**：
 * 全仓只有一份实现，本族各 builder 的 import 路径保持不变（都指向本文件）。
 */
export {
	// `utils/predictiveAiSnapshot.js` 需要的 5 个
	buildHouseCuspLines,
	buildStarAndLotPositionLines,
	buildInfoSection,
	buildPredictiveBirthLines,
	buildMethodNoteLines,
	// 本族各 builder 直接用的 3 个（同一原版文件 1956-2146 行）
	buildPredictiveBirthHeaderLines,
	buildCurrentMomentLines,
	PREDICTIVE_METHOD_NOTES,
} from "../astro/astroAiSnapshot";
