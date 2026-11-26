import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useState, useEffect } from "react";
import { triggerHaptic, openExternalUrl, copyToClipboard } from "../platform/tauriBridge";
import liquidGlassLicense from "../vendor/liquid-glass-oss/LICENSE?raw";
import glassyUiLicense from "../vendor/glassyui/LICENSE?raw";
import shadcnLicense from "../vendor/glassyui/LICENSE-shadcn?raw";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "./ui/dialog";
import { useBodyScrollLock } from "./xq-ui/useBodyScrollLock";

export interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  appVersion?: string;
  defaultTab?: "about" | "legal";
}

export function AboutModal({
  isOpen,
  onClose,
  appVersion = "0.3.0",
  defaultTab = "about",
}: AboutModalProps) {
  const [activeTab, setActiveTab] = useState<"about" | "legal">(defaultTab);
  const [copiedRepo, setCopiedRepo] = useState(false);
  const [copiedLegal, setCopiedLegal] = useState(false);
  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(defaultTab);
    }
  }, [isOpen, defaultTab]);

  const GITHUB_REPO_URL = "https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows";
  const GITHUB_LEGAL_URL = "https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows/tree/main/docs/legal";

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} disablePointerDismissal onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPortal>
        <div className="xy-overlay xy-overlay-dialog about-overlay">
          <DialogOverlay unstyled className="xy-overlay-backdrop" onClick={onClose} />
          <DialogPopup className="xy-dialog about-modal" aria-labelledby="about-title">
            <div className="about-modal-scroll">
              <ShadcnButton unstyled
                type="button"
                className="xy-icon-btn"
                style={{
                  position: "absolute",
                  top: "18px",
                  right: "20px",
                  background: "transparent",
                  border: "none",
                  color: "var(--xy-text-secondary)",
                  fontSize: "24px",
                  cursor: "pointer",
                  lineHeight: 1,
                }}
                onClick={() => {
                  triggerHaptic("light");
                  onClose();
                }}
                aria-label="关闭关于对话框"
              >
                ×
              </ShadcnButton>

              {/* 顶部标题与图标 */}
              <div className="about-modal-header" style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "16px" }}>
                <div
                  style={{
                    width: "48px",
                    height: "48px",
                    background: "var(--xy-accent-fill)",
                    borderRadius: "12px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--xy-accent-contrast)",
                    fontSize: "24px",
                    fontWeight: 700,
                    fontFamily: "serif",
                    boxShadow: "0 4px 14px rgba(184, 59, 38, 0.4)",
                  }}
                >
                  玄
                </div>
                <div className="about-modal-title">
                  <span
                    className="about-modal-kicker"
                    style={{
                      fontSize: "11px",
                      letterSpacing: "0.2em",
                      fontWeight: 600,
                      color: "var(--xy-accent)",
                      textTransform: "uppercase",
                    }}
                  >
                    ABOUT · 开源致谢与项目渊源
                  </span>
                  <DialogTitle unstyled id="about-title" render={<h2 style={{ margin: "2px 0 0", fontSize: "22px", fontWeight: 700, color: "var(--xy-text)" }} />}>
                    玄语
                  </DialogTitle>
                </div>
                <span
                  className="about-modal-version"
                  style={{
                    fontSize: "13px",
                    padding: "4px 10px",
                    borderRadius: "999px",
                    background: "var(--xy-surface-sunken)",
                    color: "var(--xy-text-secondary)",
                  }}
                >
                  版本 {appVersion}
                </span>
              </div>

              {/* 选项卡切换器：开源致谢 vs 法律与隐私 */}
              <div
                className="xy-shared-tab-list"
                style={{
                  display: "flex",
                  marginBottom: "20px",
                }}
              >
                <ShadcnButton unstyled
                  type="button"
                  className="xy-shared-tab"
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveTab("about");
                  }}
                  aria-pressed={activeTab === "about"}
                  style={{
                    flex: 1,
                  }}
                >
                  开源致谢与源流
                </ShadcnButton>
                <ShadcnButton unstyled
                  type="button"
                  className="xy-shared-tab"
                  onClick={() => {
                    triggerHaptic("light");
                    setActiveTab("legal");
                  }}
                  aria-pressed={activeTab === "legal"}
                  style={{
                    flex: 1,
                  }}
                >
                  法律声明与隐私政策
                </ShadcnButton>
              </div>

              {/* Tab 1: 开源致谢与项目渊源 */}
              {activeTab === "about" && (
                <div>
                  {/* 核心致谢：星阙 (XingQue) 开源项目 */}
                  <div
                    style={{
                      background: "var(--xy-accent-soft)",
                      border: "1px solid var(--xy-border-strong)",
                      borderRadius: "14px",
                      padding: "18px 20px",
                      marginBottom: "20px",
                    }}
                  >
                    <div className="about-section-heading" style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                      <h3 style={{ margin: 0, fontSize: "16px", color: "var(--xy-text)", fontWeight: 700 }}>
                        星阙 (XingQue) 开源项目引用与致谢
                      </h3>
                      <span
                        style={{
                          fontSize: "10.5px",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          background: "var(--xy-accent-fill)",
                          color: "var(--xy-accent-contrast)",
                          fontWeight: 600,
                        }}
                      >
                        CORE ARCHITECTURE
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginTop: "6px", marginBottom: "8px" }}>
                      <a
                        href={GITHUB_REPO_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          e.preventDefault();
                          triggerHaptic("medium");
                          openExternalUrl(GITHUB_REPO_URL);
                        }}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          fontSize: "13px",
                          color: "var(--xy-accent)",
                          textDecoration: "none",
                          background: "var(--xy-accent-soft)",
                          padding: "6px 12px",
                          borderRadius: "8px",
                          border: "1px solid var(--xy-border-strong)",
                          fontWeight: 500,
                          cursor: "pointer",
                        }}
                        title="点击直接在浏览器中打开项目主页"
                      >
                        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>
                        </svg>
                        <span>GitHub · Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows ↗</span>
                      </a>

                      <ShadcnButton unstyled
                        type="button"
                        onClick={async () => {
                          triggerHaptic("light");
                          const ok = await copyToClipboard(GITHUB_REPO_URL);
                          if (ok) {
                            setCopiedRepo(true);
                            setTimeout(() => setCopiedRepo(false), 2500);
                          }
                        }}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          fontSize: "13px",
                          padding: "6px 12px",
                          borderRadius: "8px",
                          background: copiedRepo ? "color-mix(in srgb, var(--xy-success) 15%, transparent)" : "var(--xy-surface-sunken)",
                          border: copiedRepo ? "1px solid var(--xy-border-strong)" : "1px solid var(--xy-border)",
                          color: copiedRepo ? "var(--xy-success)" : "var(--xy-text-secondary)",
                          cursor: "pointer",
                          fontWeight: 500,
                          transition: "all 0.2s ease",
                        }}
                        title="复制 GitHub 仓库地址到剪贴板"
                      >
                        <span>{copiedRepo ? "已复制仓库地址" : "复制链接"}</span>
                      </ShadcnButton>
                    </div>

                    <div
                      style={{
                        fontSize: "13px",
                        color: "var(--xy-text-secondary)",
                        marginBottom: "12px",
                        opacity: 0.9,
                        lineHeight: "1.5",
                      }}
                    >
                      提示：若点击未能自动跳转，多因浏览器开启了弹窗拦截、内嵌环境限制或网络需代理，点击「复制链接」即可在浏览器中直接粘贴打开。
                    </div>

                    <div
                      style={{
                        background: "var(--xy-surface-sunken)",
                        borderRadius: "8px",
                        padding: "10px 12px",
                        marginBottom: "12px",
                        fontSize: "13px",
                        color: "var(--xy-text-secondary)",
                        lineHeight: "1.65",
                      }}
                    >
                      <div><strong>原始创建者</strong>：最早的星阙由 <strong>郑大哥</strong> 一手创建，<strong>荀爽-Herakleios（爽哥）</strong> 参与辅助设计并公开发布源码；</div>
                      <div style={{ marginTop: "4px" }}><strong>Windows 改良工作站</strong>：由 <strong>Horace-Maxwell</strong> 制作与维护，打造了涵盖 26 门主技法与 60+ 子流派的桌面工作站；</div>
                      <div style={{ marginTop: "4px" }}><strong>传统术数算法基石</strong>：致谢 <strong>kentang2017</strong> 长期开源分享的传统术数 Python 计算引擎库。</div>
                    </div>

                    <p style={{ margin: "0 0 12px", fontSize: "13.5px", lineHeight: "1.65", color: "var(--xy-text-secondary)" }}>
                      本项目（玄语）深度借鉴、引用并移植了 <strong>「星阙 (XingQue)」</strong> 专业级天文与传统术数开源排盘系统的核心架构、文史数据库与推演模型。在此向星阙项目奠基者、改良者及所有贡献者致以崇高的敬意与由衷感谢！
                    </p>

                    <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "13px", lineHeight: "1.6" }}>
                      <div style={{ background: "var(--xy-surface-sunken)", borderRadius: "8px", padding: "10px 12px" }}>
                        <strong style={{ color: "var(--xy-accent)" }}>1. 中国玄学史 (XuanShi) 完整移植：</strong>
                        <div style={{ color: "var(--xy-text-secondary)", marginTop: "2px" }}>
                          全量移植并移动化适配了星阙端「中国玄学史」体系，涵盖 <strong>7,921 条重大玄学事件</strong>（二十四史与诸子野载）、<strong>27,196 条历代天象记录</strong>、<strong>3,469 位先贤宗师列传</strong>、50 篇经典公案秘录、12 大核心术数源流百科与 22 朝代编年图谱，并支持 100% 离线脱机极速加载与一键排盘联动。
                        </div>
                      </div>

                      <div style={{ background: "var(--xy-surface-sunken)", borderRadius: "8px", padding: "10px 12px" }}>
                        <strong style={{ color: "var(--xy-accent)" }}>2. 名人星盘数据库 (Astrodata)：</strong>
                        <div style={{ color: "var(--xy-text-secondary)", marginTop: "2px" }}>
                          借鉴星阙将 Astro-Databank 与客户端 SQLite WASM 架构融合的设计，收录并本地化了 <strong>59,199 份权威名人星盘档案</strong>，支持纯离线多维检索与一键导入命盘推演。
                        </div>
                      </div>

                      <div style={{ background: "var(--xy-surface-sunken)", borderRadius: "8px", padding: "10px 12px" }}>
                        <strong style={{ color: "var(--xy-accent)" }}>3. 多技法排盘与数理模型借鉴：</strong>
                        <div style={{ color: "var(--xy-text-secondary)", marginTop: "2px" }}>
                          继承与融合了星阙中的 Swiss Ephemeris 高精度星历、四柱八字神煞大运流年流月流日、紫微斗数三方四正、印度吠陀占星、七政四余（果老星宗）天盘、六壬神将与奇门遁甲置闰拆补等经典数理模型。
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 上游开源与学术数据许可 */}
                  <div style={{ marginBottom: "20px" }}>
                    <h4 style={{ margin: "0 0 10px", fontSize: "14px", fontWeight: 600, color: "var(--xy-text-secondary)" }}>
                      上游学术与开源数据许可说明
                    </h4>
                    <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px", color: "var(--xy-text-secondary)", lineHeight: "1.7" }}>
                      <li>
                        <strong>Astro-Databank / Astrodienst AG</strong>：出生与生平数据仅供非商业占星学术研究使用，Rodden Rating 信用评级完整保留。
                      </li>
                      <li>
                        <strong>Swiss Ephemeris (pyswisseph)</strong>：高精度天体与黄道历算引擎，遵循 GNU AGPL-3.0 许可。
                      </li>
                      <li>
                        <strong>d3-celestial</strong>：天球坐标与华夏三垣星官边界推算，遵循 BSD 3-Clause License。
                      </li>
                      <li>
                        <strong>Wikipedia (维基百科)</strong>：人物传记与历史考证摘要依据 CC BY-SA 4.0 协议使用并标注来源。
                      </li>
                      <li>
                        <details>
                          <summary><strong>Liquid Glass OSS</strong>：镜片渲染器，MIT License。</summary>
                          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit" }}>{liquidGlassLicense}</pre>
                        </details>
                      </li>
                      <li>
                        <details>
                          <summary><strong>Glassy UI</strong>：玻璃材质引擎，MIT License。</summary>
                          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit" }}>{glassyUiLicense}</pre>
                        </details>
                      </li>
                      <li>
                        <details>
                          <summary><strong>shadcn/ui</strong>：上游组件许可，MIT License。</summary>
                          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit" }}>{shadcnLicense}</pre>
                        </details>
                      </li>
                    </ul>
                  </div>

                  {/* 快速通往法律声明的指引卡片 */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "10px",
                      background: "var(--xy-surface-sunken)",
                      border: "1px dashed var(--xy-border)",
                      borderRadius: "10px",
                      padding: "10px 14px",
                      marginBottom: "20px",
                      fontSize: "13px",
                    }}
                  >
                    <div style={{ color: "var(--xy-text-secondary)" }}>
                      本项目遵循 AGPL-3.0 许可，承诺 <strong>本地优先与零追踪</strong>，排盘推演 <strong>仅供传统文化研学与娱乐交流</strong>。
                    </div>
                    <ShadcnButton unstyled
                      type="button"
                      onClick={() => {
                        triggerHaptic("light");
                        setActiveTab("legal");
                      }}
                      style={{
                        background: "var(--xy-accent-soft)",
                        border: "1px solid var(--xy-border-strong)",
                        borderRadius: "6px",
                        color: "var(--xy-accent)",
                        padding: "4px 10px",
                        fontSize: "13px",
                        cursor: "pointer",
                        fontWeight: 500,
                      }}
                    >
                      查看完整法律免责与隐私规范 →
                    </ShadcnButton>
                  </div>
                </div>
              )}

              {/* Tab 2: 法律声明与隐私政策 */}
              {activeTab === "legal" && (
                <div>
                  {/* 1. 重大免责声明 */}
                  <div
                    style={{
                      background: "var(--xy-accent-soft)",
                      border: "1px solid var(--xy-border-strong)",
                      borderRadius: "14px",
                      padding: "18px 20px",
                      marginBottom: "16px",
                    }}
                  >
                    <div className="about-section-heading" style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                      <h3 style={{ margin: 0, fontSize: "15px", color: "var(--xy-text)", fontWeight: 700 }}>
                        传统文化研学与重大免责声明 (Disclaimer)
                      </h3>
                      <span
                        style={{
                          fontSize: "10.5px",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          background: "var(--xy-accent-fill)",
                          color: "var(--xy-accent-contrast)",
                          fontWeight: 600,
                        }}
                      >
                        DISCLAIMER
                      </span>
                    </div>
                    <div style={{ fontSize: "13px", lineHeight: "1.7", color: "var(--xy-text-secondary)" }}>
                      <p style={{ margin: "0 0 8px" }}>
                        <strong>1. 文化研学与娱乐性质：</strong>
                        本软件所呈现的西方占星、子平八字、紫微斗数、果老星宗七政四余、印度吠陀、大六壬、奇门遁甲等排盘与推运图表，皆源自古代天文历法文献、民俗哲学与历史典籍，<strong>属于传统文化研究、文史考据与娱乐交流性质</strong>。
                      </p>
                      <p style={{ margin: "0 0 8px" }}>
                        <strong>2. 绝对非专业建议：</strong>
                        本软件的所有图表判定、神煞大运及 AI 解读文本，<strong>绝不构成、亦不可被解释为医学诊断与治疗、心理咨询干预、投资理财分析或法律诉讼决策等专业意见</strong>。
                      </p>
                      <p style={{ margin: 0 }}>
                        <strong>3. 决策自负与理性认知：</strong>
                        用户应坚持唯物辩证与科学理性认知。基于本软件推演结果所作出的任何个人决策与行动，全部后果均由用户本人独立承担。面对人生重大事项与身心问题，请务必咨询具有国家法定执业资质的专业人士。
                      </p>
                    </div>
                  </div>

                  {/* 2. 本地优先隐私承诺 */}
                  <div
                    style={{
                      background: "color-mix(in srgb, var(--xy-success) 8%, transparent)",
                      border: "1px solid var(--xy-border-strong)",
                      borderRadius: "14px",
                      padding: "18px 20px",
                      marginBottom: "16px",
                    }}
                  >
                    <div className="about-section-heading" style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                      <h3 style={{ margin: 0, fontSize: "15px", color: "var(--xy-success)", fontWeight: 700 }}>
                        本地优先与隐私安全保障 (Local-First Privacy)
                      </h3>
                      <span
                        style={{
                          fontSize: "10.5px",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          background: "color-mix(in srgb, var(--xy-success) 15%, transparent)",
                          color: "var(--xy-success)",
                          fontWeight: 600,
                        }}
                      >
                        ZERO-TELEMETRY
                      </span>
                    </div>
                    <div style={{ fontSize: "13px", lineHeight: "1.7", color: "var(--xy-text-secondary)" }}>
                      <p style={{ margin: "0 0 8px" }}>
                        <strong>1. 本地驻留与零中心化收集：</strong>
                        你的生辰八字、经纬度坐标、个人档案与研判笔记，<strong>100% 保存在你的本地设备中（IndexedDB / localStorage / SQLite WASM）</strong>。我们不架设任何中心化服务器收集、存储或分析你的个人信息。
                      </p>
                      <p style={{ margin: "0 0 8px" }}>
                        <strong>2. 零追踪、零埋点、无广告：</strong>
                        软件绝不内置任何商业广告 SDK、绝无第三方用户行为追踪代码、不收集设备指纹与浏览痕迹。
                      </p>
                      <p style={{ margin: "0 0 8px" }}>
                        <strong>3. 用户自备 AI Key (BYOK) 安全隔离：</strong>
                        若使用 AI 空间研判，所填写的 API Key 仅保存在本机。研判发问时由你的设备直接请求用户所选的大模型端点（如 DeepSeek、OpenAI 或本地私有 Ollama），绝无第三方中间代理拦截。
                      </p>
                      <p style={{ margin: 0 }}>
                        <strong>4. 100% 离线脱机支持：</strong>
                        核心排盘、中国玄学史大典（7,921 条事件、27,196 条历代天象）与名人星盘数据库（59,199 份案例）均通过预置数据与客户端 WASM 在本地脱机秒开，绝不产生网络检索。
                      </p>
                    </div>
                  </div>

                  {/* 3. 官方法律与隐私文档体系索引 */}
                  <div style={{ marginBottom: "20px" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
                      <h4 style={{ margin: 0, fontSize: "14px", fontWeight: 600, color: "var(--xy-text-secondary)" }}>
                        官方法律与隐私文档体系 (Docs Matrix)
                      </h4>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <a
                          href={GITHUB_LEGAL_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.preventDefault();
                            triggerHaptic("medium");
                            openExternalUrl(GITHUB_LEGAL_URL);
                          }}
                          style={{
                            fontSize: "11px",
                            color: "var(--xy-accent)",
                            textDecoration: "none",
                            background: "var(--xy-accent-soft)",
                            padding: "3px 8px",
                            borderRadius: "6px",
                            border: "1px solid var(--xy-border-strong)",
                            cursor: "pointer",
                          }}
                        >
                          GitHub 文档库 ↗
                        </a>
                        <ShadcnButton unstyled
                          type="button"
                          onClick={async () => {
                            triggerHaptic("light");
                            const ok = await copyToClipboard(GITHUB_LEGAL_URL);
                            if (ok) {
                              setCopiedLegal(true);
                              setTimeout(() => setCopiedLegal(false), 2500);
                            }
                          }}
                          style={{
                            background: copiedLegal ? "color-mix(in srgb, var(--xy-success) 15%, transparent)" : "var(--xy-surface-sunken)",
                            border: copiedLegal ? "1px solid var(--xy-border-strong)" : "1px solid var(--xy-border)",
                            color: copiedLegal ? "var(--xy-success)" : "var(--xy-text-secondary)",
                            borderRadius: "6px",
                            fontSize: "11px",
                            padding: "3px 8px",
                            cursor: "pointer",
                          }}
                        >
                          {copiedLegal ? "已复制" : "复制链接"}
                        </ShadcnButton>
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "10px" }}>
                      <div style={{ background: "var(--xy-surface-sunken)", borderRadius: "8px", padding: "10px 12px", border: "1px solid var(--xy-border)" }}>
                        <div style={{ fontWeight: 600, fontSize: "13px", color: "var(--xy-text)", marginBottom: "3px" }}>
                          最终用户许可协议与服务条款
                        </div>
                        <div style={{ fontSize: "13px", color: "var(--xy-text-secondary)", lineHeight: "1.5" }}>
                          涵盖 AGPL-3.0 开源边界、文化考据与娱乐重大免责、AI 幻觉警示、可接受使用政策与永久免费承诺。
                        </div>
                      </div>

                      <div style={{ background: "var(--xy-surface-sunken)", borderRadius: "8px", padding: "10px 12px", border: "1px solid var(--xy-border)" }}>
                        <div style={{ fontWeight: 600, fontSize: "13px", color: "var(--xy-text)", marginBottom: "3px" }}>
                          隐私政策 (Privacy Policy)
                        </div>
                        <div style={{ fontSize: "13px", color: "var(--xy-text-secondary)", lineHeight: "1.5" }}>
                          详述本地优先（Local-First）原则、敏感生辰信息保护、零埋点规范及数据完全删除擦除权。
                        </div>
                      </div>

                      <div style={{ background: "var(--xy-surface-sunken)", borderRadius: "8px", padding: "10px 12px", border: "1px solid var(--xy-border)" }}>
                        <div style={{ fontWeight: 600, fontSize: "13px", color: "var(--xy-text)", marginBottom: "3px" }}>
                          安全架构与防护说明
                        </div>
                        <div style={{ fontSize: "13px", color: "var(--xy-text-secondary)", lineHeight: "1.5" }}>
                          本地回环 127.0.0.1 隔离、API 密钥本地隔离、生产环境代码混淆与动态调试防护盾。
                        </div>
                      </div>

                      <div style={{ background: "var(--xy-surface-sunken)", borderRadius: "8px", padding: "10px 12px", border: "1px solid var(--xy-border)" }}>
                        <div style={{ fontWeight: 600, fontSize: "13px", color: "var(--xy-text)", marginBottom: "3px" }}>
                          网络与数据传输说明
                        </div>
                        <div style={{ fontSize: "13px", color: "var(--xy-text-secondary)", lineHeight: "1.5" }}>
                          出站网络请求透明清册（直连大模型 API、检查更新）、100% 离线脱机运行功能支持表。
                        </div>
                      </div>

                      <div style={{ background: "var(--xy-surface-sunken)", borderRadius: "8px", padding: "10px 12px", border: "1px solid var(--xy-border)", gridColumn: "1 / -1" }}>
                        <div style={{ fontWeight: 600, fontSize: "13px", color: "var(--xy-text)", marginBottom: "3px" }}>
                          开源与第三方组件声明
                        </div>
                        <div style={{ fontSize: "13px", color: "var(--xy-text-secondary)", lineHeight: "1.5" }}>
                          AGPL-3.0 协议规范、星阙（XingQue）源流致敬、Swiss Ephemeris、d3-celestial、Astro-Databank 等授权清册。
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 底部按钮 */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "10px" }}>
                <ShadcnButton unstyled
                  type="button"
                  className="primary"
                  style={{
                    padding: "8px 22px",
                    borderRadius: "999px",
                    background: "var(--xy-accent-fill)",
                    color: "var(--xy-accent-contrast)",
                    border: "none",
                    fontWeight: 600,
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                  onClick={() => {
                    triggerHaptic("light");
                    onClose();
                  }}
                >
                  知悉并关闭
                </ShadcnButton>
              </div>
            </div>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}

export default AboutModal;
