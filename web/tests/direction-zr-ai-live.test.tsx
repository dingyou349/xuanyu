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

it('AI 页面随黄道星释快照的生效、失效和换盘更新预览及就绪状态',async()=>{
 const chart:any={name:'甲',kind:'astrology',params:{date:'1990-01-01',time:'12:00:00',zone:'+08:00',lon:120,lat:30},result:{objects:{}}};
 const {rerender}=render(<AIPanel currentChart={chart} requiredSourceSignature={sourceSignature(chart)}/>);
  await openAiTechniqueDetails();
 const checkbox=screen.getByRole('checkbox',{name:'星运-黄道星释'}); const option=checkbox.closest<HTMLElement>('.dropdown-option-row')!;
 fireEvent.click(checkbox);
 const preview=()=>document.querySelector('pre.ai-context-preview-pre')?.textContent||'';
 await waitFor(()=>expect(within(option).getByText('未成盘')).toBeTruthy());
 expect(preview()).not.toContain('第一份真实运期');
 act(()=>{saveTechniqueSnapshot('zodialrelease','第一份真实运期',{sourceSignature:sourceSignature(chart),settingsFingerprint:directedFigureSettingsFingerprint(['zodialrelease'])});});
 await waitFor(()=>expect(preview()).toContain('第一份真实运期'));
 expect(within(option).getByText('已就绪')).toBeTruthy();
 act(()=>{invalidateTechniqueSnapshot('zodialrelease');});
 await waitFor(()=>expect(preview()).not.toContain('第一份真实运期'));
 await waitFor(()=>expect(within(option).getByText('未成盘')).toBeTruthy());
 act(()=>{saveTechniqueSnapshot('zodialrelease','第二份真实运期',{sourceSignature:sourceSignature(chart),settingsFingerprint:directedFigureSettingsFingerprint(['zodialrelease'])});});
 await waitFor(()=>expect(preview()).toContain('第二份真实运期'));
 const other={...chart,name:'乙',params:{...chart.params,lon:121}};
 rerender(<AIPanel currentChart={other} requiredSourceSignature={sourceSignature(other)}/>);
 await waitFor(()=>expect(preview()).not.toContain('第二份真实运期'));
 await waitFor(()=>expect(within(option).getByText('未成盘')).toBeTruthy());
});
