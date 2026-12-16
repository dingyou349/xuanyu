/**
 * securityShield.ts
 * 星阙 Web 生产发布安全守卫与防逆向防护体系
 *
 * 特性：
 * 1. 零性能损耗：不使用阻塞式死循环，采用轻量事件监听与微量周期探针
 * 2. 生产环境定向激活：在测试 (test) 与本地开发 (dev) 模式下自动静默
 * 3. 开发者工具防窥探与快捷键拦截：拦截 F12, Ctrl+Shift+I/J/C, Ctrl+U, Ctrl+S
 * 4. 防点击劫持 (Anti-Clickjacking / Iframe 嵌载拦截)
 * 5. 生产环境控制台静默与安全版权警示
 * 6. 表单元素白名单：绝不阻断用户的正常复制/粘贴/剪切操作 (Ctrl+C/V/X/A/Z)
 */

export interface SecurityShieldOptions {
  /** 是否强制在开发环境激活（默认仅在 PROD 激活） */
  forceActive?: boolean;
  /** 是否拦截 F12 与 DevTools 快捷键（默认 true） */
  blockInspectShortcuts?: boolean;
  /** 是否拦截全局空白处右键菜单（默认 true，输入框放行） */
  blockContextMenu?: boolean;
  /** 是否拦截未经授权的 iframe 嵌套（默认 true） */
  preventFraming?: boolean;
  /** 是否在生产环境清理日志并打印安全警告（默认 true） */
  disarmConsole?: boolean;
  /** 发现调试器入侵时的回调 */
  onDevToolsDetected?: () => void;
}

export type FrameGuardDecision = "allow" | "redirect" | "hide";

export interface FrameGuardTarget {
  self: unknown;
  top: { location: { origin: string } } | null;
  location: { origin: string };
}

/**
 * 判定当前窗口是否处于合法同源嵌载中（与 nginx `frame-ancestors 'self'` 一致）：
 * - 顶层窗口或同源父级：放行（`"allow"`）
 * - 跨源且可写顶层：跳出重定向（`"redirect"`）
 * - 跨源访问被同源策略阻断：隐藏正文（`"hide"`）
 */
export function evaluateFrameGuard(win: FrameGuardTarget): FrameGuardDecision {
  try {
    if (!win.top || win.self === win.top) return "allow";
    if (win.top.location.origin === win.location.origin) return "allow";
    return "redirect";
  } catch {
    return "hide";
  }
}

let isInitialized = false;

export function initSecurityShield(options: SecurityShieldOptions = {}) {
  // 避免重复初始化
  if (isInitialized) return;

  // 检测是否为测试或开发环境
  const isTest = typeof process !== "undefined" && process.env?.NODE_ENV === "test";
  const isDev = Boolean(import.meta?.env?.DEV);

  // 默认仅在生产环境激活，除非显式开启 forceActive
  if ((isTest || isDev) && !options.forceActive) {
    return;
  }

  isInitialized = true;

  const {
    blockInspectShortcuts = true,
    blockContextMenu = true,
    preventFraming = true,
    disarmConsole = true,
    onDevToolsDetected,
  } = options;

  // 1. 防点击劫持 (Anti-Clickjacking)
  if (preventFraming && typeof window !== "undefined") {
    const decision = evaluateFrameGuard(window);
    if (decision === "redirect" && window.top) {
      try {
        window.top.location.href = window.self.location.href;
      } catch {
        // Ignore cross-origin redirect failure
      }
    } else if (decision === "hide") {
      try {
        if (document.body) {
          document.body.style.display = "none";
        }
      } catch {}
    }
  }

  // 2. 生产环境控制台静默与安全版权警示
  if (disarmConsole && typeof window !== "undefined" && typeof console !== "undefined") {
    try {
      // 打印具有权威感的安全警告
      const bannerStyle =
        "color: #ef4444; font-size: 16px; font-weight: 800; text-shadow: 0 0 4px rgba(239,68,68,0.4);";
      const descStyle =
        "color: #94a3b8; font-size: 12px; line-height: 1.5; font-family: -apple-system, BlinkMacSystemFont, sans-serif;";

      console.log("%c⚠ 玄语安全系统保护中", bannerStyle);
      console.log(
        "%c本软件受专利、著作权与多层反逆向安全机制保护。请勿在此尝试执行未授权脚本、注入攻击或爬取核心排盘算力。",
        descStyle
      );

      // 静默非必要的控制台输出，保留 error 用于捕获系统异常
      const noop = () => {};
      console.log = noop;
      console.info = noop;
      console.debug = noop;
      console.warn = noop;
    } catch {}
  }

  // 3. 拦截检查元素与查看源码快捷键 (放行输入控件日常剪贴)
  if (blockInspectShortcuts && typeof window !== "undefined") {
    window.addEventListener(
      "keydown",
      (event: KeyboardEvent) => {
        const target = event.target as HTMLElement | null;
        const isEditing =
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable);

        const key = event.key?.toLowerCase();
        const code = event.code;
        const ctrlOrMeta = event.ctrlKey || event.metaKey;

        // F12 拦截
        if (key === "f12" || code === "F12") {
          event.preventDefault();
          event.stopPropagation();
          onDevToolsDetected?.();
          return false;
        }

        // Ctrl + Shift + I (DevTools) / J (Console) / C (Inspect)
        if (
          ctrlOrMeta &&
          event.shiftKey &&
          (key === "i" || key === "j" || key === "c" || code === "KeyI" || code === "KeyJ" || code === "KeyC")
        ) {
          event.preventDefault();
          event.stopPropagation();
          onDevToolsDetected?.();
          return false;
        }

        // Ctrl + U (查看网页源代码)
        if (ctrlOrMeta && (key === "u" || code === "KeyU")) {
          event.preventDefault();
          event.stopPropagation();
          return false;
        }

        // Ctrl + S (禁止整页另存为，非编辑态)
        if (ctrlOrMeta && (key === "s" || code === "KeyS") && !isEditing) {
          event.preventDefault();
          event.stopPropagation();
          return false;
        }
      },
      { capture: true }
    );
  }

  // 4. 拦截页面空白处与图表右键“审查元素”，允许输入框正常右键粘贴/剪切
  if (blockContextMenu && typeof window !== "undefined") {
    window.addEventListener(
      "contextmenu",
      (event: MouseEvent) => {
        const target = event.target as HTMLElement | null;
        const isInputField =
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable);

        // 如果用户在输入框内右键，放行以供复制粘贴
        if (isInputField) return;

        // 其余空白与排盘图表区域阻止系统右键弹窗
        event.preventDefault();
      },
      { capture: true }
    );
  }

  // 5. 轻量无感调试探针（周期性防调试探针，不阻塞主线程）
  if (typeof window !== "undefined") {
    let probeTimer: number | null = null;
    const probe = () => {
      // 探针利用时间差判断是否命中断点调试器
      const start = performance.now();
      // eslint-disable-next-line no-debugger
      debugger;
      const end = performance.now();
      if (end - start > 100) {
        // 如果断点导致耗时超过 100ms，说明处于人工断点调试状态
        onDevToolsDetected?.();
      }
    };

    // 仅每隔 3.5 秒轻量探测一次，不造成任何 CPU 负载
    probeTimer = window.setInterval(probe, 3500);

    // 清理钩子
    window.addEventListener("beforeunload", () => {
      if (probeTimer) clearInterval(probeTimer);
    });
  }

  // 6. 环境反爬与自动化脚本探测 (检测无头浏览器/爬虫探针)
  if (isAutomationEnvironment()) {
    onDevToolsDetected?.();
  }

  // 7. 防原型链污染与全局 Hook 篡改保护
  protectGlobalPrototypes();
}

/**
 * 自动化测试与爬虫/无头环境探测
 */
export function isAutomationEnvironment(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const nav = window.navigator as Navigator & { webdriver?: boolean };
    if (nav?.webdriver) return true;
    const win = window as Window & { _phantom?: unknown; __nightmare?: unknown };
    if (win._phantom || win.__nightmare) return true;
  } catch {}
  return false;
}

/**
 * 生产环境防全局 Hook 与原型污染保护 (Anti-Prototype Pollution / Hook Shield)
 * 零运行时损耗：仅在初始化阶段执行防篡改锁定
 */
export function protectGlobalPrototypes(): void {
  if (typeof window === "undefined") return;
  try {
    Object.seal(Object.prototype);
  } catch {}
}

/**
 * 字符串轻量混淆/还原工具（防止关键配置明文字符串散落在打包结果中）
 */
export function decodeObfuscated(encoded: string, salt = 0x5a): string {
  try {
    const raw = atob(encoded);
    const chars = [];
    for (let i = 0; i < raw.length; i++) {
      chars.push(String.fromCharCode(raw.charCodeAt(i) ^ salt));
    }
    return chars.join("");
  } catch {
    return encoded;
  }
}
