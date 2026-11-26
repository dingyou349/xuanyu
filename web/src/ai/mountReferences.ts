import type { AiLocalMaterial, AiPromptTemplate, AiWorkspaceBundle } from './aiWorkspaceStore';

/** null preserves the existing workspace-wide enabled-material selection. */
export function resolveMountReferences(ids: string[] | null, materials: AiLocalMaterial[], bundles: AiWorkspaceBundle[], templates: AiPromptTemplate[]) {
  const selected = new Set(ids ?? materials.filter(item => item.enabled).map(item => `material:${item.id}`));
  const selectedBundles = bundles.filter(item => selected.has(`bundle:${item.id}`));
  const materialIds = new Set(materials.filter(item => selected.has(`material:${item.id}`)).map(item => item.id));
  const templateIds = new Set<string>();
  const missing: string[] = [];
  for (const bundle of selectedBundles) {
    for (const id of bundle.materialIds) {
      if (materials.some(item => item.id === id)) materialIds.add(id);
      else missing.push(`组合「${bundle.name}」中的资料已删除`);
    }
    if (bundle.templateId) {
      if (templates.some(item => item.id === bundle.templateId)) templateIds.add(bundle.templateId);
      else missing.push(`组合「${bundle.name}」中的模版已删除`);
    }
  }
  for (const id of selected) {
    if (id.startsWith('material:') && !materials.some(item => `material:${item.id}` === id)) missing.push('所选资料已删除或不在本机');
    if (id.startsWith('bundle:') && !bundles.some(item => `bundle:${item.id}` === id)) missing.push('所选组合已删除或不在本机');
  }
  return {
    selected,
    materials: materials.map(item => ({ ...item, enabled: materialIds.has(item.id) })),
    templates: templates.filter(item => templateIds.has(item.id)),
    prompts: selectedBundles.filter(item => item.systemPrompt.trim()).map(item => ({ name: item.name, text: item.systemPrompt })),
    missing: [...new Set(missing)],
  };
}
