import { ToastNotice } from "../components/shared/ToastHost";
import { useAppChromeStore } from "./useAppChromeStore";

/** 隔离订阅全局 Toast 通知，避免通知触发与消费引起 AppContent 整树重渲染。 */
export function AppNoticeLeaf() {
  const notice = useAppChromeStore((s) => s.notice);
  const clearNotice = useAppChromeStore((s) => s.clearNotice);
  return <ToastNotice message={notice} onConsumed={clearNotice} />;
}
