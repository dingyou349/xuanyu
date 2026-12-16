import { FieldRow } from "@/components/shared/FieldLayout";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Button } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { useState } from 'react';

import { TextInput, TextAreaField } from '../components/shared/FormInputs';
import { FieldSelect } from '../components/shared/FieldSelect';
import { CheckboxField } from '../components/shared/CheckboxField';
import { ToastNotice } from '../components/shared/ToastHost';
import { deleteSkillPack, exportSkillPack, newSkillPack, parseArgSpec, parseSkillImport, saveSkillPack,
  type SkillPack, type SkillPackRead, type SkillRequirement } from './skillPacks';

type Draft = { pack: SkillPack; triggers: string; args: string; editing: boolean };
interface Props { read: SkillPackRead; onChange: (next: SkillPackRead) => void; techniques: Array<{ key: string; name: string }> }
const requirementOptions: Array<{ value: SkillRequirement; label: string }> = [
  { value: 'any', label: '不限制命盘' }, { value: 'chart', label: '需要一张命盘' },
  { value: 'two-charts', label: '需要两张命盘' }, { value: 'timepoint', label: '需要时间或命盘' },
];
const makeDraft = (pack: SkillPack, editing: boolean): Draft => ({ pack: structuredClone(pack), editing,
  triggers: pack.skill.triggers.join(' '), args: pack.skill.argsSpec.map(arg => `${arg.name}:${arg.label}${arg.default ? `=${arg.default}` : ''}`).join(' ') });

export function AiSkillPackPanel({ read, onChange, techniques }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const validKeys = new Set(techniques.map(item => item.key));
  const changeSkill = (patch: Partial<SkillPack['skill']>) => setDraft(current => current && ({ ...current,
    pack: { ...current.pack, skill: { ...current.pack.skill, ...patch } } }));
  function save() {
    if (!draft) return;
    try {
      const old = read.packs.find(item => item.id === draft.pack.id);
      const pack: SkillPack = { ...draft.pack, name: draft.pack.name.trim(),
        history: old ? [...old.history, old.skill].slice(-5) : [],
        skill: { ...draft.pack.skill, triggers: draft.triggers.trim().split(/\s+/).filter(Boolean).map(item => item.replace(/^\//, '')),
          argsSpec: parseArgSpec(draft.args), version: old ? old.skill.version + 1 : draft.pack.skill.version } };
      onChange(saveSkillPack(pack, validKeys)); setDraft(null); setError(''); setNotice('技能已保存');
    } catch (reason) { setError(reason instanceof Error ? reason.message : '技能保存失败，请检查本机存储。'); }
  }
  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 100000) throw Error('技能文件过大。');
      const pack = parseSkillImport(await file.text(), read.packs);
      onChange(saveSkillPack(pack, validKeys)); setError(''); setNotice('技能已导入');
    } catch (reason) { setError(reason instanceof Error ? reason.message : '技能导入失败。'); }
  }
  function download(pack: SkillPack) {
    const blob = new Blob([exportSkillPack(pack)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = `${pack.name.replace(/[\\/:*?"<>|]/g, '_')}.horosa-skill.json`;
    link.click(); URL.revokeObjectURL(url);
  }
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} ai-workspace-card`} aria-label="技能包">
    <ToastNotice message={notice} tone="success" onConsumed={() => setNotice('')} />
    <div className="ai-workspace-panel-head"><div><h3 className="ai-workspace-folder-heading">技能包</h3>
      <p className="ai-workspace-item-meta">组合技法、提示词和输出口径。输入 /触发词 后先查看展开内容，再确认发送；技能只保存在当前浏览器。导入旧版技能文件时保留技能与默认指令，不自动导入资料。</p></div><span className="ai-workspace-badge local">仅本机</span></div>
    {!read.valid && <p role="alert" className="ai-workspace-error">技能库无法读取，未覆盖原数据。</p>}
    <div className="ai-workspace-toolbar">
      <Button variant="default" disabled={!read.valid} onClick={() => { setDraft(makeDraft(newSkillPack(), false)); setError(''); }} type="button">新建技能</Button>
      <label className="ai-workspace-btn">导入技能<ShadcnInput  aria-label="导入技能文件" type="file" accept=".json,application/json" disabled={!read.valid}
        onChange={event => { void importFile(event.target.files?.[0]); event.target.value = ''; }} /></label>
    </div>
    {draft && <div className="ai-workspace-editor" aria-label="技能编辑">
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>名称</>}><TextInput aria-label="技能名称" maxLength={120} value={draft.pack.name}
        onChange={event => setDraft({ ...draft, pack: { ...draft.pack, name: event.target.value } })} /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>触发词（空格分隔，最多四个）</>}><TextInput aria-label="技能触发词" value={draft.triggers}
        onChange={event => setDraft({ ...draft, triggers: event.target.value })} placeholder="例如 职业 career" /></FieldRow>
      <FieldSelect label="命盘前提" value={draft.pack.skill.requires} options={requirementOptions} onChange={value => changeSkill({ requires: value })} />
      <details><summary>选择触发时启用的技法（留空保持现状）</summary><div className="ai-skill-techniques">{techniques.map(item =>
        <CheckboxField key={item.key} label={item.name} checked={draft.pack.skill.techniqueKeys.includes(item.key)} onChange={checked => changeSkill({
          techniqueKeys: checked ? [...draft.pack.skill.techniqueKeys, item.key].slice(0, 12) : draft.pack.skill.techniqueKeys.filter(key => key !== item.key),
        })} />)}</div></details>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>提示词模板</>}><TextAreaField aria-label="技能提示词模板" maxLength={6000} value={draft.pack.skill.promptTemplate}
        onChange={event => changeSkill({ promptTemplate: event.target.value })} placeholder="例如：分析 {{source}} 的 {{args}}" /></FieldRow>
      <p className="ai-workspace-field-hint">支持 {'{{source}}'}（当前命盘）、{'{{other}}'}（合盘对方）、{'{{args}}'}（输入参数）和下列参数名；仅做文本替换，不会执行代码。</p>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>参数（可选）</>}><TextInput aria-label="技能参数" value={draft.args} onChange={event => setDraft({ ...draft, args: event.target.value })} placeholder="year:年份=今年 target:目标" /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>输出格式（仅本轮）</>}><TextInput aria-label="技能输出格式" maxLength={1000} value={draft.pack.skill.outputFormat} onChange={event => changeSkill({ outputFormat: event.target.value })} /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>口径备注（仅本轮）</>}><TextInput aria-label="技能口径" maxLength={1000} value={draft.pack.skill.schoolNote} onChange={event => changeSkill({ schoolNote: event.target.value })} /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>技能指令（可选，仅本轮）</>}><TextAreaField aria-label="技能指令" maxLength={6000} value={draft.pack.systemPrompt || ''}
        onChange={event => setDraft({ ...draft, pack: { ...draft.pack, systemPrompt: event.target.value } })} /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>说明（可选）</>}><TextInput aria-label="技能说明" maxLength={200} value={draft.pack.skill.description} onChange={event => changeSkill({ description: event.target.value })} /></FieldRow>
      <div className="ai-workspace-item-actions"><Button variant="default" onClick={save} type="button">保存技能</Button><Button onClick={() => { setDraft(null); setError(''); }} variant="outline" type="button">取消</Button></div>
    </div>}
    {error && <p role="alert" className="ai-workspace-error">{error}</p>}
    {read.packs.length === 0 ? <p className="ai-workspace-empty">还没有自定义技能。</p> : <div className="ai-workspace-list">{read.packs.map(pack =>
      <article key={pack.id} className="ai-workspace-item"><div className="ai-workspace-item-main"><strong>{pack.name}</strong>
        <span className="ai-workspace-item-meta">{pack.skill.triggers.map(item => `/${item}`).join('、')} · 版本 {pack.skill.version}</span>
        <details><summary>查看内容</summary><p>{pack.skill.description || '无说明'}</p><p>{pack.skill.promptTemplate}</p>
          <p>口径：{pack.skill.schoolNote || '无'}；格式：{pack.skill.outputFormat || '无'}</p><p>技能指令：{pack.systemPrompt || '无'}</p></details></div>
        <div className="ai-workspace-item-actions"><Button aria-label={`编辑技能 ${pack.name}`} onClick={() => { setDraft(makeDraft(pack, true)); setError(''); }} variant="outline" type="button">编辑</Button>
          <Button aria-label={`导出技能 ${pack.name}`} onClick={() => download(pack)} variant="outline" type="button">导出</Button>
          {confirmDelete === pack.id ? <><Button aria-label={`确认删除技能 ${pack.name}`} onClick={() => {
            try { onChange(deleteSkillPack(pack.id)); setConfirmDelete(null); setNotice('技能已删除'); } catch { setError('技能删除失败，请检查本机存储。'); }
          }} variant="outline" type="button">确认删除</Button><Button onClick={() => setConfirmDelete(null)} variant="outline" type="button">取消</Button></> :
            <Button aria-label={`删除技能 ${pack.name}`} onClick={() => setConfirmDelete(pack.id)} variant="outline" type="button">删除</Button>}</div>
      </article>)}</div>}
  </SharedCard>;
}
