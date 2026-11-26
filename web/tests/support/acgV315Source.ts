export function restoreV314AcgSource(name: string, text: string): string {
  if (name !== 'acgSnapshot.js') return text;

  const original = 'export function buildAcgSectionText(){\r\n';
  const v315 = original + '\treturn buildAcgTextFor(latest);\n}\n\nexport function buildAcgTextFor(latest){\n';
  if (text.split(v315).length !== 2) throw Error('Missing v3.15 ACG snapshot wrapper');
  return text.replace(v315, original);
}
