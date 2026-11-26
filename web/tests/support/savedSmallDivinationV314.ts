import { invokeCnyibuNativeResult } from '../../src/renderers/cnyibuNativeRpc';
import { buildXiaoLiuRenSnapshotText } from '../../src/ai/original/mantic/xiaoliurenSnapshot';
import { castXiaoChengTu, buildXiaoChengTuView, klineOpt, DEFAULT_INPUT } from '../../src/platform/xiaochengtu/adapter';
import { buildXiaoChengTuSnapshotText } from '../../src/ai/original/mantic/xiaochengtuSnapshot';
import { smallDivinationSnapshotMeta, type SmallDivinationKey } from '../../src/platform/smallDivinationCase';
const endpoint='cnyibu/feigong-original-native';
export async function savedSmallDivinationCasesV314(){
 const params={date:'2020-06-01',time:'12:34:56',zone:'+08:00',latitude:30,longitude:120,gender:'male'};
 const moment={...params,cityName:''};delete (moment as any).gender;
 const lines=['时间:2020-06-01 12:34:56 +08:00','地点:未命名地点 120 30'];
 const cases:Array<{key:SmallDivinationKey;chart:any;text:string}>=[];
 const freeze=(key:SmallDivinationKey,state:any,text:string)=>{
  const source:any={kind:key,name:'合成保存'+key,recordType:'case',params,result:{},calculatedAt:'2020-06-01T04:34:56Z'};
  const workspace=smallDivinationSnapshotMeta(source,state,text).smallDivinationWorkspace as any;
  const chart={...source,params:workspace.params,result:{schema:'small-divination-case-v1',workspace}};
  chart.id='saved-'+key+'-'+cases.length;cases.push({key,chart,text});
 };
 const result:any=await invokeCnyibuNativeResult('cnyibu/interpretation-history',{family:'xiaoliuren',method:'qiKe',args:[{m:3,d:5,h:7,school:'dao'}]},{requireFalse:['completeModuleAvailable'],label:'保存测试'});
 const ke={school:'dao',nums:[3,5,7],chuan:result.chuan,analysis:result.analysis,numsFrom:'manual',momentKey:JSON.stringify(moment)};
 freeze('xiaoliuren',{moment,settings:{school:'dao',showOneThree:false},inputs:{useTime:false,m:'3',d:'5',h:'7',askEvent:'合成三数保存'},ke,tab:'shengke',course:null},buildXiaoLiuRenSnapshotText(ke,'合成三数保存',{timeLines:lines,showOneThree:false,numsFrom:'manual'}));
 const ju:any=await invokeCnyibuNativeResult(endpoint,{family:'ju',method:'buildJu',args:[{zhi:'卯',dayGan:'庚',dayZhi:'申'}]},{requireFalse:['completeModuleAvailable'],label:'保存测试'});
 const form={qiMode:'manualZhi',zhi:'卯',num:'',yearZhi:'子',useDayGZ:false,dayGan:'庚',dayZhi:'申',age:'26',gender:'female',ask:'合成飞宫保存',koujing:'yi',month:9};
 const fgText:string=await invokeCnyibuNativeResult(endpoint,{family:'snapshot',method:'buildFeiGongSnapshotText',args:[ju,{askEvent:form.ask,mingAge:26,mingGender:'female',liuYueMonth:9,koujing:'yi',timeLines:lines}]},{requireFalse:['completeModuleAvailable'],label:'保存测试'});
 freeze('feigong',{moment,form,ju,castMoment:JSON.stringify(moment),tab:'minggong',course:null},fgText);
 for(const fa of ['manual','stock'] as const){
  const input={...DEFAULT_INPUT,dongYaos:[1,2,5],open:'10.25',close:'12.31'};
  const qi=castXiaoChengTu(fa,input).qi;if(!qi)throw Error('没有实际小成图');
  const kline={body:'阳' as const,upper:true,lower:false};
  const view=buildXiaoChengTuView({qi,yongGong:9,piKoujing:'yiwen',askEvent:'合成小成图保存',kline});
  if(!view?.pan)throw Error('保存测试缺少小成图盘面');
  const text=buildXiaoChengTuSnapshotText(view.pan,qi,{yongGong:view.yongGong,piKoujing:'yiwen',askEvent:'合成小成图保存',kline:klineOpt(kline),timeLines:[]});
  freeze('xiaochengtu',{fa,input,qi,yongGong:9,koujing:'yiwen',askEvent:'合成小成图保存',kline,tabKey:fa==='stock'?'stock':'tuidao'},text);
 }
 return cases;
}
