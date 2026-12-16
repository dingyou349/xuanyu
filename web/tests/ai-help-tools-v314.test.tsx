import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {describe,expect,it,vi} from 'vitest';
import {buildReadOnlyToolMessages,buildToolResultMessage,encodedToolContentLength,parseReadOnlyToolResponse,prepareReadOnlyToolData,type ReadOnlyToolCall} from '../src/ai/readOnlyTools';
import {AiReadOnlyToolsDialog} from '../src/ai/AiReadOnlyToolsDialog';
import {helpTextOf} from '../src/renderers/help/helpText';

const source={sourceText:'私人命盘',sourceEnabled:false,materialsText:'私人资料',materialsEnabled:false,records:[]};
const action=(name:string,args:unknown={})=>'```xuanyu-action\n'+JSON.stringify({__xuanyuType:'action',__schema:1,calls:[{id:'h1',name,args}]})+'\n```';
const parsed=(name:string,args:unknown={})=>{const response=parseReadOnlyToolResponse(action(name,args));if(response.kind!=='calls')throw Error('expected calls');return response.calls;};

describe('v3.14 local help resources',()=>{
  it('advertises bounded local queries without sending manual text in the initial request',()=>{
    const text=JSON.stringify(buildReadOnlyToolMessages('怎样切换时主法？'));
    expect(text).toContain('list_help');expect(text).toContain('get_help');
    expect(text).not.toContain('时主轮转以');expect(text).not.toContain('私人命盘');
  });
  it('validates explicit help keys, chapter keys and bounded pagination',()=>{
    expect(parsed('get_help',{tab:'direction',chapter:'timelords',offset:0,maxChars:1000})[0]).toMatchObject({name:'get_help',args:{tab:'direction',chapter:'timelords',offset:0,maxChars:1000}});
    for(const args of [{},{tab:'__proto__'},{tab:'https://example.com'},{tab:'direction',maxChars:6001},{tab:'direction',offset:-1},{tab:'direction',chapter:'../secrets'},{tab:'direction',path:'x'}])expect(()=>parsed('get_help',args)).toThrow();
    for(const args of [{query:'x'.repeat(61)},{limit:41},{offset:1.5},{offset:100001},{url:'https://example.com'}])expect(()=>parsed('list_help',args)).toThrow();
  });
  it('lists all 34 canonical books in pages and reads exact chapter text with continuation offsets',async()=>{
    const {readHelpToolData}=await import('../src/ai/helpReadTools');
    const [first]=await readHelpToolData(parsed('list_help',{limit:5}));
    const page=JSON.parse(first.content);expect(page.total).toBe(34);expect(page.items).toHaveLength(5);expect(page.nextOffset).toBe(5);
    const [next]=await readHelpToolData(parsed('list_help',{offset:5,limit:5}));expect(JSON.parse(next.content).items[0].tab).not.toBe(page.items[0].tab);
    const chunks:string[]=[];let offset=0;
    for(let i=0;i<30;i++){
      const [data]=await readHelpToolData(parsed('get_help',{tab:'direction',chapter:'timelords',offset,maxChars:500}));
      expect(encodedToolContentLength(data.content)).toBeLessThanOrEqual(8000);
      const payload=JSON.parse(data.content);chunks.push(payload.text);
      expect(payload.offset).toBe(offset);expect(payload.chapter).toBe('timelords');
      if(payload.nextOffset===null)break;
      expect(payload.nextOffset).toBeGreaterThan(offset);offset=payload.nextOffset;
    }
    const joined=chunks.join('');expect(joined).toContain('时主轮转');
    expect(helpTextOf('direction').replace(/\s/g,'')).toContain(joined.replace(/\s/g,''));
    const [missing]=await readHelpToolData(parsed('get_help',{tab:'direction',chapter:'missing'}));expect(JSON.parse(missing.content)).toMatchObject({found:false});
  });
  it('keeps help in the untrusted preview envelope and rejects mismatched or oversized resource results',async()=>{
    const {readHelpToolData}=await import('../src/ai/helpReadTools');const calls=parsed('get_help',{tab:'dongya',chapter:'tibetan',maxChars:1000});
    const data=await readHelpToolData(calls,1200);expect(encodedToolContentLength(data[0].content)).toBeLessThanOrEqual(1200);
    const ready=prepareReadOnlyToolData(calls,source,[],undefined,[],[],[],[],[],data);
    const envelope=buildToolResultMessage(calls,ready);expect(envelope.content).toContain('"untrusted":true');expect(envelope.content).not.toContain('私人命盘');
    expect(()=>prepareReadOnlyToolData(calls,source,[],undefined,[],[],[],[],[],[])).toThrow();
    expect(()=>prepareReadOnlyToolData(calls,source,[],undefined,[],[],[],[],[],[{...data[0],content:'x'.repeat(8001)}])).toThrow();
    await expect(readHelpToolData(calls,100)).rejects.toThrow(/预算/);
  });
  it('requires approval before sending the loaded chapter and refuses approval after the owner changes',async()=>{
    let current=true;
    const request=vi.fn().mockResolvedValueOnce(action('get_help',{tab:'direction',chapter:'timelords',maxChars:1000})).mockResolvedValueOnce('已读手册说明');
    render(<AiReadOnlyToolsDialog goal="如何切换时主？" source={source} model="合成模型" contextBlocked={false} isCurrent={()=>current} request={request} onComplete={()=>{}} onClose={()=>{}}/>);
    fireEvent.click(screen.getByRole('button',{name:'开始只读工具对话'}));
    const approve=await screen.findByRole('button',{name:'批准并继续'});
    expect(request).toHaveBeenCalledTimes(1);
    const preview=screen.getByLabelText('本轮完整消息').textContent!;expect(preview).toContain('时主轮转');
    expect(JSON.stringify(request.mock.calls[0][0])).not.toContain('时主轮转以');
    current=false;fireEvent.click(approve);
    await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('已变化'));
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('sends exactly the reviewed help snapshot after approval',async()=>{
    const request=vi.fn().mockResolvedValueOnce(action('get_help',{tab:'zhufang',chapter:'hd',maxChars:500})).mockResolvedValueOnce('请按手册选择交点。');
    const complete=vi.fn();
    render(<AiReadOnlyToolsDialog goal="查看人类图交点口径" source={source} model="合成模型" contextBlocked={false} isCurrent={()=>true} request={request} onComplete={complete} onClose={()=>{}}/>);
    fireEvent.click(screen.getByRole('button',{name:'开始只读工具对话'}));
    const approve=await screen.findByRole('button',{name:'批准并继续'});
    const reviewed=JSON.parse(screen.getByLabelText('本轮完整消息').textContent!);
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.click(approve);
    await screen.findByText('请按手册选择交点。');
    expect(request.mock.calls[1][0]).toEqual(reviewed);
    expect(JSON.stringify(reviewed)).toContain('人类图');
    expect(JSON.stringify(reviewed)).not.toContain('私人资料');
    fireEvent.click(screen.getByRole('button',{name:'加入对话'}));
    expect(complete).toHaveBeenCalledWith('请按手册选择交点。',[expect.stringContaining('操作手册')],false);
  });
});
