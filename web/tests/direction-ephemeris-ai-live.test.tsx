import {afterEach,expect,it,vi} from 'vitest';
import {openAiTechniqueDetails,closeAiTechniqueDetails} from './helpers/aiWorkspaceNavigation';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AIPanel} from '../src/AIPanel';
import {__resetTechniqueSnapshots,invalidateTechniqueSnapshot,saveTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {directedFigureSettingsFingerprint} from '../src/direction/directedFigureSettings';

vi.mock('../src/ai/pairComputation', async importOriginal => ({
 ...await importOriginal<typeof import('../src/ai/pairComputation')>(),
 prepareSingleDirectedFigureResults: async (_chart: unknown, keys: string[]) => Object.fromEntries(keys.map(key => [key, {status:'missing', content:'未提供：测试中无自动结果'}])),
}));

afterEach(()=>__resetTechniqueSnapshots());

it('AI 只挂载来源匹配且有效的星历快照，并随失效与换盘更新',async()=>{
 const chart:any={name:'甲',kind:'astrology',params:{date:'1990-01-01',time:'12:00:00',zone:'+08:00',lon:120,lat:30},result:{objects:{}}};
 saveTechniqueSnapshot('ephemeris','旧版来源不明的星历');
 const {rerender}=render(<AIPanel currentChart={chart} requiredSourceSignature={sourceSignature(chart)}/>);
  await openAiTechniqueDetails();
 const checkbox=screen.getByRole('checkbox',{name:'星运-星历'}); const option=checkbox.closest<HTMLElement>('.dropdown-option-row')!;fireEvent.click(checkbox);
 const preview=()=>document.querySelector('pre.ai-context-preview-pre')?.textContent||'';
 await waitFor(()=>expect(within(option).getByText('未成盘')).toBeTruthy());
 expect(preview()).not.toContain('旧版来源不明的星历');
 act(()=>{saveTechniqueSnapshot('ephemeris','当前命盘真实食相',{sourceSignature:sourceSignature(chart),settingsFingerprint:directedFigureSettingsFingerprint(['ephemeris'])});});
 await waitFor(()=>expect(preview()).toContain('当前命盘真实食相'));
 expect(within(option).getByText('已就绪')).toBeTruthy();
 act(()=>invalidateTechniqueSnapshot('ephemeris'));
 await waitFor(()=>expect(preview()).not.toContain('当前命盘真实食相'));
 await waitFor(()=>expect(within(option).getByText('未成盘')).toBeTruthy());
 act(()=>{saveTechniqueSnapshot('ephemeris','更新后的食相',{sourceSignature:sourceSignature(chart),settingsFingerprint:directedFigureSettingsFingerprint(['ephemeris'])});});
 await waitFor(()=>expect(preview()).toContain('更新后的食相'));
 const other={...chart,params:{...chart.params,lon:121}};
 rerender(<AIPanel currentChart={other} requiredSourceSignature={sourceSignature(other)}/>);
 await waitFor(()=>expect(preview()).not.toContain('更新后的食相'));
 await waitFor(()=>expect(within(option).getByText('未成盘')).toBeTruthy());
});
