// OS-adaptive shortcut parsing, formatting, and ARIA keystrings (⌘ on macOS/iOS, Ctrl elsewhere).

export interface ParsedKeys {
  mod: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
}

const CODE_OF: Readonly<Record<string, string>> = {
  "/": "Slash",
  "[": "BracketLeft",
  "]": "BracketRight",
};

export function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const raw = `${nav.userAgentData?.platform ?? ""} ${navigator.platform ?? ""} ${navigator.userAgent ?? ""}`;
  return /mac|iphone|ipad|ipod/i.test(raw);
}

export function parseKeys(keys: string): ParsedKeys {
  const parts = String(keys ?? "")
    .toLowerCase()
    .split("+")
    .filter(Boolean);
  return {
    mod: parts.includes("mod"),
    shift: parts.includes("shift"),
    alt: parts.includes("alt"),
    key: parts[parts.length - 1] ?? "",
  };
}

export function isModPressed(event: Pick<KeyboardEvent, "metaKey" | "ctrlKey">, apple = isApplePlatform()): boolean {
  return apple ? Boolean(event.metaKey) && !event.ctrlKey : Boolean(event.metaKey || event.ctrlKey);
}

export function eventMatchesKeys(
  event: Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">,
  keys: string,
  apple = isApplePlatform(),
): boolean {
  const parsed = parseKeys(keys);
  if (!parsed.key) return false;
  if (
    parsed.mod !== isModPressed(event, apple) ||
    parsed.shift !== Boolean(event.shiftKey) ||
    parsed.alt !== Boolean(event.altKey)
  ) {
    return false;
  }
  return (
    String(event.key ?? "").toLowerCase() === parsed.key ||
    (Boolean(CODE_OF[parsed.key]) && event.code === CODE_OF[parsed.key])
  );
}

export function formatKeys(keys: string, apple = isApplePlatform()): string {
  const parsed = parseKeys(keys);
  if (!parsed.key) return "";
  const keyName = parsed.key.length === 1 ? parsed.key.toUpperCase() : parsed.key;
  if (apple) {
    return `${parsed.alt ? "⌥" : ""}${parsed.shift ? "⇧" : ""}${parsed.mod ? "⌘" : ""}${keyName}`;
  }
  return [
    parsed.mod ? "Ctrl" : "",
    parsed.alt ? "Alt" : "",
    parsed.shift ? "Shift" : "",
    keyName,
  ]
    .filter(Boolean)
    .join("+");
}

export function formatKeyCaps(keys: string, apple = isApplePlatform()): string[] {
  const parsed = parseKeys(keys);
  if (!parsed.key) return [];
  const keyName = parsed.key.length === 1 ? parsed.key.toUpperCase() : parsed.key;
  return [
    parsed.mod ? (apple ? "⌘" : "Ctrl") : "",
    parsed.alt ? (apple ? "⌥" : "Alt") : "",
    parsed.shift ? (apple ? "⇧" : "Shift") : "",
    keyName,
  ].filter(Boolean);
}

export function ariaKeys(keys: string, apple = isApplePlatform()): string | undefined {
  const parsed = parseKeys(keys);
  if (!parsed.key) return undefined;
  const keyName = parsed.key.length === 1 ? parsed.key.toUpperCase() : parsed.key;
  return [
    parsed.mod ? (apple ? "Meta" : "Control") : "",
    parsed.alt ? "Alt" : "",
    parsed.shift ? "Shift" : "",
    keyName,
  ]
    .filter(Boolean)
    .join("+");
}
