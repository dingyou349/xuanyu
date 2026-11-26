import { createRoot } from "react-dom/client";
import App from "./App";
// 逐文件引入样式（而非 CSS 的 @import 链）：后者不会被登记进 Vite 模块图，改样式不热更新。
import "./styles/entry";
import { registerOfflineShell } from "./offline";
import { initSecurityShield } from "./security/securityShield";
import { bootScriptMode, prebootScriptMode } from "./locale/scriptMode.js";

initSecurityShield();
prebootScriptMode();
bootScriptMode();

createRoot(document.getElementById("root")!).render(<App />);
void registerOfflineShell();
