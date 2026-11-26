/**
 * 共用文案层级常量：标题 / 正文 / 说明 / 辅助。
 *
 * 适用场景：列表行、控件标签、卡片页眉、抽屉正文等一切「主文案 + 副文案」的地方。
 * 此前「text-xs text-xy-text」与「text-[11px] text-xy-text-muted」这组搭配在
 * XQCard / XQListRow / XQCheckbox / XQSwitch / XQDrawer 里各抄一遍，
 * 字号不一致就是从这里漂移出去的，统一收到这里。
 *
 * 字号说明：--xy-text-xs 是 12px；辅助文案沿用既有的 11px（比令牌再小一档），
 * 保持与改造前视觉一致，不属于随手写死的魔法值。
 */

/** 主文案：列表标题、控件标签、正文。 */
export const TEXT_BODY = "text-xs text-xy-text";

/** 加粗主文案：卡片页眉标题。 */
export const TEXT_TITLE = "text-xs font-semibold text-xy-text";

/** 说明文案：卡片页眉下的补充说明。 */
export const TEXT_DESC = "text-xs text-xy-text-muted";

/** 辅助文案：控件副标题、列表行副标题。 */
export const TEXT_HINT = "text-[11px] text-xy-text-muted";
