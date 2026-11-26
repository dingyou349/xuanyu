import { OverlayShell } from "@/components/shared/OverlayShell";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useState } from 'react';
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from '../components/ui/dialog';

import { XQToastNotice, type XQToastTone } from '../components/xq-ui/XQToast';
import { copyToClipboard } from '../platform/tauriBridge';
import type { AiMode, CustomApiConfig } from '../aiModelService';
import type { AiStatus } from '../types';
import type { ConversationSyncSnapshot } from './aiConversationSync';

type Row = { label: string; value: string };
interface DoctorProps {
  mode: AiMode;
  custom: CustomApiConfig;
  model: string;
  status: AiStatus | null;
  apiBase: string;
  desktop: boolean;
  sessionSecrets: string[];
  signedIn: boolean;
  sync: ConversationSyncSnapshot | null;
  sessionCount: number;
  messageCount: number;
  compacted: boolean;
  sourceEnabled: boolean;
  selectedCount: number;
  routeValid: boolean;
  routeCount: number;
  profileActive: boolean;
  onClose: () => void;
}

// Never include a path, query, fragment or URL userinfo in the report.
function originOnly(value: string, fallback?: string): string {
  try {
    const url = fallback ? new URL(value, fallback) : new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : '';
  } catch { return ''; }
}

function safeValue(value: string, secrets: string[]): string {
  let text = value.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 180);
  for (const secret of secrets.filter(Boolean)) {
    text = text.split(secret).join('***');
    try { text = text.split(encodeURIComponent(secret)).join('***'); } catch { /* retain literal redaction */ }
  }
  return text.replace(/\b(?:sk|pk)-[A-Za-z0-9_-]{6,}\b|\bBearer\s+[A-Za-z0-9._-]+/gi, '***');
}

function reportRows(props: DoctorProps): Row[] {
  const secrets = [props.custom.apiKey, ...props.sessionSecrets];
  const row = (label: string, value: string) => ({ label, value: safeValue(value, secrets) });
  const base = props.apiBase.startsWith('/') && props.desktop
    ? '未配置远程服务地址'
    : originOnly(props.apiBase, typeof window === 'undefined' ? undefined : window.location.origin) || '未确认';
  const model = props.mode === 'platform' ? '本机规则引擎（非大模型）'
    : props.mode === 'server' ? `服务端模型 · ${props.status?.configured ? (props.model || '已配置') : props.status ? '尚未配置' : '未确认'}`
    : `自定义 API · ${props.model || '未设置模型'}`;
  const sync = props.sync ? ({ idle: '等待同步', syncing: '正在同步', synced: '最近同步完成', offline: '离线待同步',
    'storage-error': '本机存储异常', 'limit-reached': '账号对话已达上限', 'cloud-full': '云端空间不足' } as const)[props.sync.status] : '本机保存';
  const routes = !props.routeValid ? '本机方案数据无法读取'
    : props.mode !== 'custom' ? '只对自定义 API 生效'
    : `${props.routeCount ? `已设置 ${props.routeCount} 个任务槽` : '跟随当前模型'}${props.profileActive ? ' · 已选择方案' : ''}`;
  return [
    row('运行环境', props.desktop ? '检测到 Tauri 桥' : '浏览器'),
    row('应用服务', base),
    row('服务端模型状态', props.status ? (props.status.configured ? '已配置（未在此测试连接）' : '未配置') : '未确认（尚未取得状态）'),
    row('当前模型', model),
    ...(props.mode === 'custom' ? [row('模型接口', originOnly(props.custom.endpoint) || '未配置或地址无效')] : []),
    row('模型路由', routes),
    row('账号与对话', `${props.signedIn ? '已登录' : '未登录'} · ${props.sessionCount} 个对话 · 本对话 ${props.messageCount} 条`),
    row('同步', `${sync}${props.sync?.pendingCount ? ` · 待同步 ${props.sync.pendingCount} 项` : ''}`),
    row('上下文', `${props.sourceEnabled ? `命盘上下文开启 · 选择 ${props.selectedCount} 项技法` : '命盘上下文关闭'} · ${props.compacted ? '使用压缩摘要' : '未压缩'}`),
    row('任务', '目标任务与定时任务可在任务中心使用，结果仅本机保存；需应用打开并由浏览器支持跨标签锁。'),
    row('行动与工具', '只读计划与逐轮工具可在进阶设置中开启；执行前需确认，不支持联网或写入。外部 MCP 服务和提案审批可在外部连接中配置。'),
  ];
}

export function AiDoctorDialog(props: DoctorProps) {
  const [notice, setNotice] = useState<{ message: string; tone: XQToastTone }>({ message: '', tone: 'info' });
  const rows = reportRows(props);
  const text = ['玄语 AI 诊断', ...rows.map(row => `${row.label}：${row.value}`)].join('\n');
  async function copy() {
    const ok = await copyToClipboard(text);
    setNotice({ message: ok ? '诊断已复制' : '复制失败，请检查剪贴板权限', tone: ok ? 'success' : 'danger' });
  }
  return <Dialog open onOpenChange={open => { if (!open) props.onClose(); }}>
    <DialogPortal>
      <DialogOverlay unstyled className="ai-history-overlay" />
      <DialogPopup className="ai-resume-dialog ai-doctor-dialog" aria-label="诊断">
        <OverlayShell headClassName="ai-resume-heading" bodyClassName="ai-dialog-body" title={<DialogTitle>诊断</DialogTitle>} close={<ShadcnButton variant="ghost" size="sm" type="button" className="ai-resume-close" onClick={props.onClose} aria-label="关闭诊断">关闭</ShadcnButton>}>
        <p>仅展示当前可确认的状态；接口地址只显示域名，不包含密钥或对话正文。</p>
        <dl className="ai-doctor-rows">{rows.map(row => <SharedKeyValueRow as="div" key={row.label} label={<>{row.label}</>} value={<>{row.value}</>} />)}</dl>
        <div className="ai-rewind-actions"><ShadcnButton onClick={() => void copy()} variant="outline" type="button">复制诊断</ShadcnButton></div>
        <XQToastNotice message={notice.message} tone={notice.tone} onConsumed={() => setNotice(value => ({ ...value, message: '' }))} />
      </OverlayShell>
      </DialogPopup>
    </DialogPortal>
  </Dialog>;
}
