import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import App from '../src/App';
import {COMPLETE_MODULE_DIRECTORY} from '../src/components/module-form/completeModuleDirectory';
import {saveWorkbenchView} from '../src/routes/workbenchSession';
import {setSession} from '../src/api';

vi.mock('../src/ResultPanel',()=>({ResultPanel:({chart}:any)=><div data-testid="arts-route-result" data-kind={chart.kind}>{chart.name} {chart.params.date} {chart.params.time}</div>}));
const original:any={kind:'zhufang',name:'手动修改后的出生资料',coreVersion:'client-interactive-1.0',calculatedAt:'2026-11-14T10:00:00Z',
  params:{date:'1987-03-15',time:'12:04:00',zone:'+08:00',latitude:30,longitude:120,gender:'female',hsys:1,zodiacal:0},result:{}};
beforeEach(()=>{localStorage.clear();sessionStorage.clear();vi.stubGlobal('fetch',async(input:any)=>String(input).endsWith('/modules')?Response.json(COMPLETE_MODULE_DIRECTORY):Response.json([]));
  saveWorkbenchView('arts-manual',{chart:original,provenance:{origin:'anonymous'}});
  history.replaceState({xuanyu:{page:'chart',step:'result',menu:'mingother',subtab:'zhufang',viewId:'arts-manual'}},'','/#chart/result/mingother/zhufang');
});
afterEach(()=>{cleanup();setSession(null);vi.unstubAllGlobals();vi.restoreAllMocks();});
it('preserves an edited birth when switching between the two arts workbenches and after reload',async()=>{
  const view=render(<App/>);expect(await screen.findByTestId('arts-route-result')).toHaveAttribute('data-kind','zhufang');
  fireEvent.click(within(screen.getByTestId('technique-subtabs')).getByRole('tab',{name:'东亚'}));
  await waitFor(()=>expect(screen.getByTestId('arts-route-result')).toHaveAttribute('data-kind','dongya'));
  expect(screen.getByTestId('arts-route-result')).toHaveTextContent('1987-03-15 12:04:00');
  view.unmount();render(<App/>);
  expect(await screen.findByTestId('arts-route-result')).toHaveAttribute('data-kind','dongya');
  expect(screen.getByTestId('arts-route-result')).toHaveTextContent('1987-03-15 12:04:00');
});
it('resolves an arts hash change from the existing birth source without displaying the previous kind',async()=>{
  render(<App/>);await screen.findByTestId('arts-route-result');
  act(()=>{history.pushState(null,'','/#chart/result/mingother/dongya');window.dispatchEvent(new PopStateEvent('popstate'));});
  await waitFor(()=>expect(screen.getByTestId('arts-route-result')).toHaveAttribute('data-kind','dongya'));
  expect(screen.getByTestId('arts-route-result')).toHaveTextContent('1987-03-15 12:04:00');
  expect(history.state.xuanyu).toMatchObject({menu:'mingother',subtab:'dongya'});
});
