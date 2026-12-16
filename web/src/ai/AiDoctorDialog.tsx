import { OverlayShell } from "@/components/ui/overlay-chrome";
import { Icon } from "@/design/icons";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useState } from 'react';
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from '../components/ui/dialog';

import { ToastNotice, type AppToastTone } from '../components/shared/ToastHost';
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
  const model = props.mode === 'custom'
    ? `自定义 API · ${props.model || '未设置模型'}`
    : `云端模型 · ${props.status?.configured ? (props.model || '已就绪') : props.signedIn ? '未确认' : '需登录'}`;
  const sync = props.sync ? ({ idle: '等待同步', syncing: '正在同步', synced: '最近同步完成', offline: '离线待同步',
    'storage-error': '本机存储异常', 'limit-reached': '账号对话已达上限', 'cloud-full': '云端空间不足' } as const)[props.sync.status] : '本机保存';
  const routes = !props.routeValid ? '本机方案数据无法读取'
    : props.mode !== 'custom' ? '只对自定义 API 生效'
    : `${props.routeCount ? `已设置 ${props.routeCount} 个场景模型` : '跟随当前模型'}${props.profileActive ? ' · 已选择方案' : ''}`;
  return [
    row('运行环境', props.desktop ? '桌面端本地直连通道' : '网页浏览器'),
    row('应用服务', base),
    row('云端服务状态', props.status ? (props.status.configured ? '已配置（未在此测试连接）' : '未配置') : '未确认（尚未取得状态）'),
    row('当前模型', model),
    ...(props.mode === 'custom' ? [row('模型服务', originOnly(props.custom.endpoint) || '未配置或地址无效')] : []),
    row('按场景分配模型', routes),
    row('账号与对话', `${props.signedIn ? '已登录' : '未登录'} · ${props.sessionCount} 个对话 · 本对话 ${props.messageCount} 条`),
    row('云端同步', `${sync}${props.sync?.pendingCount ? ` · 待同步 ${props.sync.pendingCount} 项` : ''}`),
    row('附带盘面资料', `${props.sourceEnabled ? `已开启 · 已选 ${props.selectedCount} 项技法` : '已关闭'} · ${props.compacted ? '已精简早期对话' : '完整对话'}`),
    row('后台任务', '目标任务与定时任务可在任务中心使用，结果仅本机保存；需要保持应用打开，并依赖新版浏览器的多标签页协同支持。'),
    row('工具与扩展连接', '只读计划与逐轮工具可在进阶设置中开启；执行前需确认，不支持联网或修改数据。外部工具连接（MCP）和修改审批可在外部连接中配置。'),
  ];
}

export function AiDoctorDialog(props: DoctorProps) {
  const [notice, setNotice] = useState<{ message: string; tone: AppToastTone }>({ message: '', tone: 'info' });
  const rows = reportRows(props);
  const text = ['玄语 · 灵枢问策诊断', ...rows.map(row => `${row.label}：${row.value}`)].join('\n');
  async function copy() {
    const ok = await copyToClipboard(text);
    setNotice({ message: ok ? '诊断已复制' : '复制失败，请检查剪贴板权限', tone: ok ? 'success' : 'danger' });
  }
  return <Dialog open onOpenChange={open => { if (!open) props.onClose(); }}>
    <DialogPortal>
      <DialogOverlay unstyled className="ai-history-overlay" />
      <DialogPopup className="ai-resume-dialog ai-doctor-dialog" aria-label="诊断">
        <OverlayShell headClassName="ai-resume-heading" bodyClassName="ai-dialog-body" title={<DialogTitle>诊断</DialogTitle>} close={<ShadcnButton variant="ghost" size="sm" type="button" className="ai-resume-close" onClick={props.onClose} aria-label="关闭诊断"><Icon name="close" size={17} /></ShadcnButton>}>
        <p>仅展示当前可确认的状态；服务地址只显示域名，不包含密钥或对话正文。</p>
        <dl className="ai-doctor-rows">{rows.map(row => <SharedKeyValueRow as="div" key={row.label} label={<>{row.label}</>} value={<>{row.value}</>} />)}</dl>
        <div className="ai-rewind-actions"><ShadcnButton onClick={() => void copy()} variant="outline" type="button">复制诊断</ShadcnButton></div>
        <ToastNotice message={notice.message} tone={notice.tone} onConsumed={() => setNotice(value => ({ ...value, message: '' }))} />
      </OverlayShell>
      </DialogPopup>
    </DialogPortal>
  </Dialog>;
}
