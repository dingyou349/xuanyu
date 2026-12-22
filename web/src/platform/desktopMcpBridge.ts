import { invokeRustBackend, isMobileDevice, isTauriRuntime } from "./tauriWindowBridge";

export type McpClientId = "claude-code" | "claude-desktop" | "codex" | "antigravity";

export interface McpClientInspection {
  id: McpClientId;
  name: string;
  supportsSkill: boolean;
  detected: boolean;
  configPath: string;
  configExists: boolean;
  configValid: boolean;
  configError: string | null;
  mcpRegistered: boolean;
  registeredCommand: string | null;
  registeredArgs: string[];
  commandExists: boolean;
  readOnlyEnabled: boolean;
  isolatedDataDir: boolean;
  skillPath: string | null;
  skillInstalled: boolean;
  skillUpToDate: boolean;
  needsSync: boolean;
  issues: string[];
}

export interface McpStatusPayload {
  supported: boolean;
  binaryReady?: boolean;
  binaryPath?: string | null;
  version?: string;
  toolCount?: number;
  readOnly?: boolean;
  isolateData?: boolean;
  sharedDataDir?: string;
  isolatedDataDir?: string;
  summary?: {
    total: number;
    detected: number;
    configured: number;
    needsAttention: number;
  };
  clients?: McpClientInspection[];
  snippets?: {
    json: string;
    toml: string;
  };
}

export interface McpActionReport {
  client: string;
  kind: string;
  path: string;
  status: string;
  backup: string | null;
}

export interface McpApplyPayload {
  action: "install" | "uninstall";
  dryRun: boolean;
  reports: McpActionReport[];
  status: McpStatusPayload;
}

export interface McpToolSummary {
  name: string;
  readOnly: boolean;
  description: string;
}

export interface McpDiagnosticsReport {
  version?: string;
  protocolVersion?: string;
  executable?: string;
  binaryReady?: boolean;
  readOnly?: boolean;
  toolCount?: number;
  assets?: {
    ephemeris?: { ok: boolean; path?: string | null };
    dianji?: { ok: boolean; books?: number; path?: string | null; error?: string };
    xuanshi?: {
      ok: boolean;
      summary?: { figures?: number; histories?: number };
      path?: string | null;
      error?: string;
    };
    astrodata?: { ok: boolean; source?: string; bytes?: number };
    archiveStorage?: {
      ok: boolean;
      path?: string;
      archivesCount?: number;
      profilesCount?: number;
      readOnly?: boolean;
    };
  };
  engineSelfTest?: {
    ok: boolean;
    yearGanZi?: string;
    dayGanZi?: string;
    error?: string;
  };
}

export interface McpCheckPayload {
  checkedAt: string;
  status: McpStatusPayload;
  diagnostics: McpDiagnosticsReport;
  tools: McpToolSummary[];
}

export interface McpPreferences {
  readOnly: boolean;
  isolateData: boolean;
}

const MCP_PREFS_STORAGE_KEY = "xuanyu.desktop.mcpPrefs.v1";

export function isDesktopMcpSupported(): boolean {
  return isTauriRuntime() && !isMobileDevice();
}

export function readMcpPreferences(): McpPreferences {
  try {
    const raw = localStorage.getItem(MCP_PREFS_STORAGE_KEY);
    if (!raw) return { readOnly: false, isolateData: false };
    const parsed = JSON.parse(raw) as Partial<McpPreferences>;
    return {
      readOnly: Boolean(parsed.readOnly),
      isolateData: Boolean(parsed.isolateData),
    };
  } catch {
    return { readOnly: false, isolateData: false };
  }
}

export function saveMcpPreferences(prefs: McpPreferences): void {
  try {
    localStorage.setItem(MCP_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export async function fetchDesktopMcpStatus(prefs: McpPreferences): Promise<McpStatusPayload> {
  return await invokeRustBackend<McpStatusPayload>("mcp_get_status", {
    readOnly: prefs.readOnly,
    isolateData: prefs.isolateData,
  });
}

export async function runDesktopMcpCheck(prefs: McpPreferences): Promise<McpCheckPayload> {
  return await invokeRustBackend<McpCheckPayload>("mcp_check_config", {
    readOnly: prefs.readOnly,
    isolateData: prefs.isolateData,
  });
}

export async function applyDesktopMcpConfig(options: {
  targets: string[];
  action: "install" | "uninstall";
  readOnly: boolean;
  isolateData: boolean;
  dryRun?: boolean;
}): Promise<McpApplyPayload> {
  return await invokeRustBackend<McpApplyPayload>("mcp_apply_config", {
    targets: options.targets,
    action: options.action,
    readOnly: options.readOnly,
    isolateData: options.isolateData,
    dryRun: Boolean(options.dryRun),
  });
}

export async function openDesktopMcpConfigDir(targetId: McpClientId): Promise<{ opened: string }> {
  return await invokeRustBackend<{ opened: string }>("mcp_open_config_dir", {
    targetId,
  });
}

export const FALLBACK_MANUAL_SNIPPETS = {
  json: JSON.stringify(
    {
      mcpServers: {
        xuanyu: {
          command: "C:\\Users\\你的用户名\\AppData\\Local\\玄语\\bin\\xuanyu-mcp.exe",
          args: ["serve"],
        },
      },
    },
    null,
    2,
  ),
  toml: `[mcp_servers.xuanyu]\ncommand = "C:\\\\Users\\\\你的用户名\\\\AppData\\\\Local\\\\玄语\\\\bin\\\\xuanyu-mcp.exe"\nargs = ["serve"]\nenabled = true\n`,
};
