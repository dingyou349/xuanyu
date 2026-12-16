// The ordinary workbench creates numbers from controls. Some recorded API
// inputs also exercise JSON-only distinctions, such as Python's int vs float.
// Preserve their numeric tokens through the real Web bridge's JSON.stringify
// without altering the application or substituting a direct HTTP request.
export function parseSourceParameters(source) {
  return JSON.parse(source, (_key, value, context) => {
    if (typeof value !== 'number' || context.source === JSON.stringify(value)) return value;
    return JSON.rawJSON(context.source);
  });
}
