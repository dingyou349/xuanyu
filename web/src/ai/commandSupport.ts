import {findCommand,listCommandItems,listCommandArgItems,parseSlashInput,type SlashCommandDescriptor} from './commands';
import type { SkillPack } from './skillPacks';
import { pairSourceSuggestions, type PairSourceOption } from './pairSources';
import { annualMentionCompletion } from './annualCommand';

export type CommandContext={hasChart?:boolean;hasSource?:boolean;hasPartner?:boolean;pairLocked?:boolean;pairSources?:PairSourceOption[];annualSources?:PairSourceOption[];profiles?:string[];skills?:SkillPack[];custom?:boolean;server?:boolean;readOnlyPlanEnabled?:boolean;messageCount?:number;isStreaming?:boolean};
export interface CommandSuggestion {value:string;label:string;hint:string;available:boolean;kind:'command'|'argument'}
const supported=new Set(['help','status','命主','简报','流年','合盘','择日','compact','init','多模型','审阅','fork','resume','side','profile','doctor','编排','任务','goal','plan','tools']);
const dependencies:Record<string,string>={};
export function commandAvailability(command:SlashCommandDescriptor|null|undefined,ctx:CommandContext={}) {
  if(!command)return {available:false,why:'未知命令；输入 /help 查看命令'};
  if(command.kind==='skill'){
    if(ctx.isStreaming)return {available:false,why:'请等待本轮结束或停止生成'};
    if(command.requires==='chart'&&!ctx.hasChart)return {available:false,why:'请先挂载本人命盘'};
    if(command.requires==='two-charts'&&(!ctx.hasChart||!ctx.hasPartner))return {available:false,why:'请先挂载本人和对方命盘'};
    if(command.requires==='timepoint'&&!ctx.hasSource)return {available:false,why:'请先挂载时间或命盘'};
    return {available:true,why:''};
  }
  if(!supported.has(command.name))return {available:false,why:dependencies[command.name]||'此命令的运行器尚未接入'};
  if(ctx.isStreaming&&!command.allowWhileSending)return {available:false,why:'请等待本轮结束或停止生成'};
  if(['plan','tools'].includes(command.name)&&!ctx.readOnlyPlanEnabled)return {available:false,why:'请先在「设置 → 进阶 → 只读工具」开启「AI 只读计划」'};
  if(['plan','tools'].includes(command.name)&&!ctx.custom&&!ctx.server)return {available:false,why:'请先登录使用云端模型，或配置自定义 API。'};
  if(['多模型','审阅','编排'].includes(command.name)&&!ctx.custom&&!ctx.server)return {available:false,why:'请先登录使用云端模型，或配置自定义 API。'};
  if(['compact','init'].includes(command.name)){
    if(!ctx.custom&&!ctx.server)return {available:false,why:'请先登录使用云端模型，或配置自定义 API 以生成对话摘要或个人口径'};
    if((ctx.messageCount||0)<(command.name==='compact'?4:2))return {available:false,why:command.name==='compact'?'压缩需至少四条对话':'先聊一轮再生成个人口径'};
  }
  if(['命主','简报','流年','合盘','编排'].includes(command.name)&&!ctx.hasChart)return {available:false,why:'请先挂载本人命盘'};
  if(command.name==='合盘'&&ctx.pairLocked)return {available:false,why:'当前星运盘已锁定，无法挂载对方'};
  return {available:true,why:''};
}
export function commandSuggestions(input:string,ctx:CommandContext={}):CommandSuggestion[]{
  if(!input.startsWith('/')||input.startsWith('//'))return [];
  const match=/^\/([^\s]*)(\s[\s\S]*)?$/.exec(input);if(!match)return [];
  if(match[2]!==undefined){
    const command=findCommand(match[1]);
    if(command?.name==='流年'){
      const mention=annualMentionCompletion(match[2].trim());
      if(mention)return pairSourceSuggestions(mention.query,ctx.annualSources||ctx.pairSources||[]).map(item=>({
        value:`/${match[1]} ${mention.prefix ? `${mention.prefix} ` : ''}${item.value}`,label:item.label,hint:item.hint,available:true,kind:'argument' as const,
      }));
    }
    if(command?.name==='合盘')return pairSourceSuggestions(match[2],ctx.pairSources||[]).map(item=>({
      value:`/${match[1]} ${item.value}`,label:item.label,hint:item.hint,available:true,kind:'argument' as const,
    }));
    return (listCommandArgItems({cmd:command,argsText:match[2].trim(),ctx:{profiles:ctx.profiles||[]}}).items as Array<{value:string;label:string;hint:string}>).map((item)=>({
      value:`/${match[1]} ${item.value}`,label:item.label,hint:item.hint,available:true,kind:'argument' as const,
    }));
  }
  return (listCommandItems({prefix:match[1],skills:ctx.skills}) as SlashCommandDescriptor[]).map((command)=>({
    value:`/${command.name}${command.argsHint?' ':''}`,label:`/${command.name} ${command.argsHint||''}`.trim(),
    hint:commandAvailability(command,ctx).why||command.help||'',...commandAvailability(command,ctx),kind:'command' as const,
  }));
}
export {findCommand,parseSlashInput};
