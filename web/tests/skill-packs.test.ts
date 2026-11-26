import { beforeEach, expect, it } from 'vitest';
import { exportSkillPack, parseSkillImport, renderSkill, validateSkillPack } from '../src/ai/skillPacks';
import type { SkillPack } from '../src/ai/skillPacks';

const sample: SkillPack = { id:'skill-test', name:'年度计划', history:[], systemPrompt:'技能的组合指令', skill:{ version:2, triggers:['年度计划'], requires:'chart', techniqueKeys:['bazi'], promptTemplate:'请分析{{source}}在{{year}}年的{{target}}', argsSpec:[{name:'year',label:'年份',default:'今年',type:'year'}, {name:'target',label:'目标',default:'事业'}], schoolNote:'古典', outputFormat:'三点', description:'年度概览' } };
beforeEach(() => localStorage.clear());
it('参考端技能包的默认指令和技法可导入导出，年份与参数按模板渲染', () => {
  const imported = parseSkillImport(exportSkillPack(sample), []);
  expect(imported.systemPrompt).toBe('技能的组合指令');
  expect(imported.skill.techniqueKeys).toEqual(['bazi']);
  expect(renderSkill(imported, '明年 转型', '甲', '', new Date(2026, 1, 1))).toBe('请分析甲在2027年的转型');
  expect(renderSkill(imported, '', '甲', '', new Date(2026, 1, 1))).toBe('请分析甲在2026年的事业');
  expect(validateSkillPack(imported, [], new Set(['bazi']))).toBeNull();
});
it('同名低版本、内置命令和未知技法不会悄悄覆盖或执行', () => {
  expect(() => parseSkillImport(exportSkillPack(sample), [sample])).toThrow(/版本/);
  expect(validateSkillPack({ ...sample, skill:{ ...sample.skill, triggers:['help'] } }, [], new Set(['bazi']))).toMatch(/内置命令/);
  expect(validateSkillPack(sample, [], new Set())).toMatch(/不支持的技法/);
});

it('拒绝未知或残缺变量、超量触发词以及不支持的文件版本，避免悄悄改变技能内容', () => {
  expect(validateSkillPack({ ...sample, skill: { ...sample.skill, promptTemplate: '请分析{{unknown}}' } }, [], new Set(['bazi']))).toMatch(/未知模板变量/);
  expect(validateSkillPack({ ...sample, skill: { ...sample.skill, promptTemplate: '请分析{{year' } }, [], new Set(['bazi']))).toMatch(/模板变量/);
  expect(validateSkillPack({ ...sample, skill: { ...sample.skill, triggers: ['a','b','c','d','e'] } }, [], new Set(['bazi']))).toMatch(/触发词/);
  const file = JSON.parse(exportSkillPack(sample)); file.version = 2;
  expect(() => parseSkillImport(JSON.stringify(file), [])).toThrow(/版本/);
});

it('按参考端处理日期和中文年份参数', () => {
  const dated: SkillPack = { ...sample, skill: { ...sample.skill, promptTemplate: '{{year}} / {{target}}',
    argsSpec: [{ name:'year', label:'年份', default:'', type:'year' }, { name:'target', label:'日期', default:'' }] } };
  expect(renderSkill(dated, '二〇二七年 今天', '', '', new Date(2026, 1, 3))).toBe('2027 / 2026-02-03');
  expect(renderSkill(dated, '大后年 今天', '', '', new Date(2026, 1, 3))).toBe('2029 / 2026-02-03');
});
