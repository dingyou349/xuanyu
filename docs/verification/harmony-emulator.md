# 鸿蒙模拟器安装与启动验证

验证日期：2026-10-02。用户要求连接已安装的 DevEco Studio 鸿蒙模拟器并安装应用。本次使用本机 Pura 90 模拟器，HDC target 为 `127.0.0.1:5555`，系统报告 `OpenHarmony-6.1.1.125`，bundle 为 `com.horosa.mobile`。

已安装并启动修正版 0.2.0 / versionCode 2。应用首页显示“核心已连接”，加载 39 个模块目录；本工程后台健康接口返回 `UP` / `coreConfigured: true`。模拟器、应用和本工程本地服务保留运行，便于继续操作。

![鸿蒙模拟器首页，核心已连接](images/0.2.0/harmony-emulator-connected.png)

## 白屏原因与修复

原始交付 HAP 可以在此模拟器安装，但首页是白屏，ArkWeb 日志为主页面 HTTP 404。诊断日志记录 `/web/index.html` 的 `uri.URI.port` 为字符串 `-1`；原校验把未写端口的 URL 当作非法端口。

[OpenHarmony 官方 URI 文档](https://github.com/openharmony/docs/blob/master/zh-cn/application-dev/reference/apis-arkts/js-apis-uri.md) 明确说明默认端口为 `-1`。修复 `Index.ets` 的三个校验点：本地资源拦截、页面导航、外部支付链接，允许 `-1` 或 `443`。原协议、域名、用户信息和资源路径限制继续生效。临时诊断日志已从源码移除。

## 验证结果

- Hvigor debug 构建成功，日志为 `.data/verification/harmony-install/fixed-build.log`。构建仍有既有 deprecated / throwing-function 提示及未配置签名提示。
- 使用原始 HAP 重装复现白屏；同一回归脚本检测首页英文标题与出生信息表单，在原始包失败，在修正版通过。脚本和 red / green 日志位于 `.data/verification/harmony-install/`。
- 修正版的五个 `rawfile/web` 文件与同步源逐字节相等；HAP 元数据确认 0.2.0 / code 2。
- HDC 报告 `install bundle successfully`、`start ability successfully`，安装信息、前台 ability、ArkWeb 日志与布局均保存在上述忽略目录。
- 模拟器使用 `10.0.2.15`，网关 `10.0.2.2`；包内调试 API 地址 `http://10.0.2.2:8088` 在本次模拟器上可用。后台启动前按原脚本验证了独立核心 14,942 个文件。
- 原始 0.1.0 / 0.2.0 交付文件和清单未替换；原包校验仍为 8/8、网页 ZIP 3/3、原生资源 5+5 通过。

本次修正版文件：`artifacts/0.2.0/horosa-harmony-0.2.0-emulator-unsigned.hap`，大小 355,240 bytes，SHA256：

```text
d006a1d21f853bbbcac6c4a8f905577b41f24f37fc69f21d0f9b615821fcfb9f
```

从工程根目录重新安装已运行的此模拟器：

```powershell
$hdcTool = 'C:\Program Files\Huawei\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
& $hdcTool tconn 127.0.0.1:5555
& $hdcTool -t 127.0.0.1:5555 install -r (Join-Path (Get-Location) 'artifacts\0.2.0\horosa-harmony-0.2.0-emulator-unsigned.hap')
& $hdcTool -t 127.0.0.1:5555 shell aa start -a EntryAbility -b com.horosa.mobile
```

本报告仅验证当前模拟器调试安装、页面显示和后台连接。未验证真机签名、真实微信 / 支付宝交易、真实云端 AI 或生产发布。
