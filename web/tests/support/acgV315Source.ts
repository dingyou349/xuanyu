import { createHash } from 'node:crypto';
import source from '../fixtures/acg-v314-layers-source.json';

export function restoreV314AcgSource(name: string, text: string): string {
  if (name === 'AcgD3Map.jsx') {
    const journal = source.currentWindowsPalette;
    const hash = (value: string) => createHash('sha256').update(value).digest('hex');
    if (hash(text) !== journal.afterSha256) throw Error('Changed v3.15 ACG palette source');
    for (const edit of journal.edits) {
      if (text.split(edit.after).length !== 2) throw Error('Missing v3.15 ACG palette block');
      text = text.replace(edit.after, edit.before);
    }
    if (hash(text) !== journal.beforeSha256) throw Error('Unexpected v3.14 ACG source after restoring the palette');
    return text;
  }
  if (name !== 'acgSnapshot.js') return text;

  const original = 'export function buildAcgSectionText(){\r\n';
  const v315 = original + '\treturn buildAcgTextFor(latest);\n}\n\nexport function buildAcgTextFor(latest){\n';
  if (text.split(v315).length !== 2) throw Error('Missing v3.15 ACG snapshot wrapper');
  return text.replace(v315, original);
}
