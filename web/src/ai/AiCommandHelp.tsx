import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Button as ShadcnButton } from "@/components/ui/button";
import {BUILTIN_COMMANDS,findCommand,listCommandItems} from './commands';
import {commandAvailability,type CommandContext} from './commandSupport';
export function AiCommandHelp({query,context,onFill,onClose}:{query:string;context:CommandContext;onFill:(value:string)=>void;onClose:()=>void}){
  const found=query?findCommand(query.replace(/^\//,''),context.skills):null;
  const items=query?(found?[found]:[]):[...BUILTIN_COMMANDS,...listCommandItems({skills:context.skills}).filter((item:any)=>item.kind==='skill')];
  return <SharedCard as="section" size="sm" role="region" aria-label="斜杠命令帮助" className={`${INFO_CARD} ai-workspace-card ai-command-help`}>
    <SharedSectionHeader title={<>斜杠命令帮助</>} titleAs="h3" className="ai-workspace-panel-head" action={<><ShadcnButton unstyled type="button" onClick={onClose}>收起帮助</ShadcnButton></>} />
    <p>点选命令填入输入框。不可用项会显示缺少的能力。</p>
    {items.length===0&&<p>未找到 /{query}，输入 /help 查看全部命令。</p>}
    {items.map((command:any)=>{const state=commandAvailability(command,context);return <ShadcnButton unstyled type="button" className="ai-command-help-item" key={command.name} onClick={()=>onFill(`/${command.name}${command.argsHint?' ':''}`)}>
      <strong>/{command.name} {command.argsHint}</strong><span>{command.name==='命主'?'打开当前命盘与实况编辑':command.name==='status'?'查看当前模型、历史条数与压缩摘要':command.help}</span>
      <small>{state.available?'可用':`不可用：${state.why}`}</small>
    </ShadcnButton>;})}
  </SharedCard>;
}
