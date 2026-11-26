import webview from '@ohos.web.webview';
import common from '@ohos.app.ability.common';
import uri from '@ohos.uri';
import { DEBUG } from 'BuildProfile';
import bundleManager from '@ohos.bundle.bundleManager';
import { ArchiveFiles, ArchivePayload, ArchiveData, ArchiveReply, ArchiveCapabilities } from '../archive/ArchiveFiles';

interface BridgePayload extends ArchivePayload { url?: string; provider?: string; orderId?: string; }
interface BridgeRequest { id: string; type: string; payload?: BridgePayload; }
interface BridgeError { code: string; message: string; }
interface PlatformData { platform: string; version: string; archive: ArchiveCapabilities; }
interface BridgeResponse { id: string; ok: boolean; data?: PlatformData | ArchiveData; error?: BridgeError; }
interface OAuthAuthorizationProvider { name: string; host: string; path: string; }

function oauthAuthorizationProvider(type: string): OAuthAuthorizationProvider | undefined {
  switch (type) {
    case 'openGitHubAuthorization': return { name: 'GitHub', host: 'github.com', path: '/login/oauth/authorize' };
    case 'openGoogleAuthorization': return { name: 'Google', host: 'accounts.google.com', path: '/o/oauth2/v2/auth' };
    case 'openDiscordAuthorization': return { name: 'Discord', host: 'discord.com', path: '/oauth2/authorize' };
    case 'openQqAuthorization': return { name: 'QQ', host: 'graph.qq.com', path: '/oauth2.0/authorize' };
    case 'openLinuxDoAuthorization': return { name: 'LINUX DO', host: 'connect.linux.do', path: '/oauth2/authorize' };
    default: return undefined;
  }
}

function isOAuthAuthorizationUrl(url: string, provider: OAuthAuthorizationProvider): boolean {
  if (url.length > 4096) return false;
  const separator = url.indexOf('?');
  const endpoint = separator < 0 ? url : url.substring(0, separator);
  const host = provider.host;
  const path = provider.path;
  if (endpoint !== 'https://' + host + path && endpoint !== 'https://' + host + ':443' + path) return false;
  return separator < 0 || !/[^-A-Za-z0-9._~!$&'()*+,;=:@\/?%]|%(?![0-9A-Fa-f]{2})/.test(url.substring(separator + 1));
}

class NativeBridge {
  controller: webview.WebviewController;
  context: common.UIAbilityContext;
  archive: ArchiveFiles;
  lifetime: number = 0;
  constructor(controller: webview.WebviewController, context: common.UIAbilityContext) {
    this.controller = controller; this.context = context;
    this.archive = new ArchiveFiles(context, () => this.page());
  }
  page(): string { try { return this.controller.getUrl(); } catch (_) { return ''; } }
  trusted(page: string): boolean {
    try { const source = new uri.URI(page); return source.scheme === 'https' && source.host === 'horosa.local' && !source.userInfo && (source.port === '-1' || source.port === '443') && source.path.startsWith('/web/'); } catch (_) { return false; }
  }
  invalidate(): void { this.lifetime++; this.archive.invalidate(); }
  destroy(): void { this.lifetime++; this.archive.destroy(); }
  postMessage(raw: string): void {
    const page = this.page(); const lifetime = this.lifetime;
    if (!this.trusted(page)) return;
    let response: BridgeResponse = { id: '', ok: false, error: { code: 'BRIDGE_REQUEST_REJECTED', message: '桥接请求无效' } };
    try {
      if (raw.length > 65536) { throw new Error('oversized'); }
      const request: BridgeRequest = JSON.parse(raw) as BridgeRequest;
      if (!request.id || request.id.length > 128) { throw new Error('invalid id'); }
      response.id = request.id;
      const authorization = oauthAuthorizationProvider(request.type);
      if (request.type === 'getPlatform') {
        response = { id: request.id, ok: true, data: { platform: 'harmony', version: bundleManager.getBundleInfoForSelfSync(bundleManager.BundleFlag.GET_BUNDLE_INFO_DEFAULT).versionName, archive: ArchiveFiles.capabilities() } };
      } else if (['archiveExportStart', 'archiveWrite', 'archiveFinish', 'archiveImportStart', 'archiveRead', 'archiveCancel'].indexOf(request.type) >= 0) {
        this.archive.request(request.id, request.type, request.payload ?? {}).then((result: ArchiveReply) => {
          if (this.lifetime === lifetime && this.page() === page) {
            if (result.current()) this.respond({ id: request.id, ok: true, data: result.data });
            else this.respond({ id: request.id, ok: false, error: { code: 'ARCHIVE_FILE_CANCELLED', message: '备份操作已取消或超时，请重选文件。' } });
          }
        }).catch((error: Error) => {
          if (this.lifetime === lifetime && this.page() === page) this.respond({ id: request.id, ok: false, error: { code: 'ARCHIVE_FILE_FAILED', message: error.message || '备份文件操作失败，请重试。' } });
        });
        return;
      } else if (request.type === 'pay') {
        response.error = { code: 'PAYMENT_SDK_UNAVAILABLE', message: '尚未取得并验证鸿蒙官方支付 SDK，请使用网页支付并查询订单状态' };
      } else if (authorization) {
        const url = request.payload?.url;
        if (typeof url !== 'string' || !isOAuthAuthorizationUrl(url, authorization)) throw new Error('untrusted');
        const provider = authorization.name;
        this.context.startAbility({ action: 'ohos.want.action.viewData', entities: ['entity.system.browsable'], uri: url }).then(() => {
          if (this.lifetime === lifetime && this.page() === page) this.respond({ id: request.id, ok: true });
        }).catch(() => {
          if (this.lifetime === lifetime && this.page() === page) this.respond({
            id: request.id, ok: false, error: {
              code: `${provider.toUpperCase()}_AUTHORIZATION_OPEN_FAILED`,
              message: `无法打开 ${provider} 授权页面`
            }
          });
        });
        return;
      } else if (request.type === 'openExternal' && request.payload?.url) {
        const target = new uri.URI(request.payload.url);
        const hosts: string[] = ['mclient.alipay.com', 'openapi.alipay.com', 'mapi.alipay.com', 'qr.alipay.com', 'cashier.alipay.com', 'render.alipay.com', 'wx.tenpay.com', 'pay.weixin.qq.com'];
        if (target.scheme !== 'https' || hosts.indexOf(target.host) < 0 || target.userInfo || (target.port !== '-1' && target.port !== '443')) { throw new Error('untrusted'); }
        this.context.startAbility({ action: 'ohos.want.action.viewData', uri: request.payload.url }).then(() => {
          this.respond({ id: request.id, ok: true });
        }).catch(() => {
          this.respond({ id: request.id, ok: false, error: { code: 'EXTERNAL_OPEN_FAILED', message: '无法打开支付页面' } });
        });
        return;
      }
    } catch (_) { }
    this.respond(response);
  }
  respond(response: BridgeResponse): void {
    if (!this.trusted(this.page())) return;
    this.controller.runJavaScript(`window.dispatchEvent(new CustomEvent('horosa:native-response',{detail:${JSON.stringify(response)}}))`);
  }
}

@Entry
@Component
struct Index {
  controller: webview.WebviewController = new webview.WebviewController();
  bridge: NativeBridge = new NativeBridge(this.controller, getContext(this) as common.UIAbilityContext);
  @State failed: boolean = false;
  aboutToAppear(): void {
    webview.WebviewController.setWebDebuggingAccess(DEBUG);
  }
  aboutToDisappear(): void { this.bridge.destroy(); }
  onBackPress(): boolean {
    if (this.controller.accessBackward()) { this.controller.backward(); return true; }
    return false;
  }
  build() {
    Stack() {
        Web({ src: 'https://horosa.local/web/index.html', controller: this.controller })
          .javaScriptAccess(true)
          .domStorageAccess(true)
          .onPageBegin(() => { this.bridge.invalidate(); })
          .mixedMode(DEBUG ? MixedMode.All : MixedMode.None)
          .javaScriptProxy({ object: this.bridge, name: 'HorosaNative', methodList: ['postMessage'], controller: this.controller,
            permission: '{"javascriptProxyPermission":{"urlPermissionList":[{"scheme":"https","host":"horosa.local","port":"","path":"/web/"}]}}' })
          .onInterceptRequest((event) => {
            const response = new WebResourceResponse();
            if (!event) { return null; }
            const requested = new uri.URI(event.request.getRequestUrl());
            if (requested.host !== 'horosa.local') { return null; }
            try {
              const path = decodeURIComponent(requested.path);
              if (requested.scheme !== 'https' || requested.userInfo || (requested.port !== '-1' && requested.port !== '443') || path.indexOf('..') >= 0 || path.indexOf('\\') >= 0) { throw new Error('invalid'); }
              const resourcePath = path.startsWith('/web/') ? path.substring(1) : ('web' + path);
              const content = (getContext(this) as common.UIAbilityContext).resourceManager.getRawFileContentSync(resourcePath);
              response.setResponseData(content.buffer);
              response.setResponseCode(200); response.setReasonMessage('OK'); response.setResponseEncoding('utf-8');
              let mime = 'application/octet-stream';
              if (path.endsWith('.html')) { mime = 'text/html'; }
              else if (path.endsWith('.js')) { mime = 'application/javascript'; }
              else if (path.endsWith('.css')) { mime = 'text/css'; }
              else if (path.endsWith('.svg')) { mime = 'image/svg+xml'; }
              else if (path.endsWith('.json')) { mime = 'application/json'; }
              else if (path.endsWith('.png')) { mime = 'image/png'; }
              else if (path.endsWith('.jpg') || path.endsWith('.jpeg')) { mime = 'image/jpeg'; }
              else if (path.endsWith('.wasm')) { mime = 'application/wasm'; }
              response.setResponseMimeType(mime);
            } catch (_) {
              response.setResponseData(''); response.setResponseCode(404); response.setReasonMessage('Not Found');
            }
            return response;
          })
          .onOverrideUrlLoading((request: WebResourceRequest) => {
            const target = new uri.URI(request.getRequestUrl());
            return target.scheme !== 'https' || target.host !== 'horosa.local' || !!target.userInfo || (target.port !== '-1' && target.port !== '443') || !target.path.startsWith('/web/');
          })
          .onErrorReceive((event) => { if (event?.request.isMainFrame()) { this.failed = true; } })
          .width('100%').height('100%')
      if (this.failed) {
        Column() {
          Text('页面加载失败，请重试').fontSize(20)
          Button('重新加载').onClick(() => { this.failed = false; this.controller.refresh(); })
        }.width('100%').height('100%').justifyContent(FlexAlign.Center).backgroundColor(Color.White)
      }
    }.width('100%').height('100%')
  }
}
