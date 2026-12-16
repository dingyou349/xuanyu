import { Button as ShadcnButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  ATTRIBUTION_CATEGORIES,
  OPEN_SOURCE_CREDITS,
  OPEN_SOURCE_META,
  XINGQUE_LINEAGE,
  XINGQUE_PORTED_PILLARS,
  type AttributionCategoryId,
} from "../../../../shared/legal/openSourceNotices";
import { triggerHaptic, openExternalUrl, copyToClipboard } from "../../platform/tauriBridge";
import { INLINE_LICENSES, PUBLIC_LICENSE_URLS } from "./bundledLicenses";
import {
  AboutSectionBar,
  LicenseTextDisclosure,
  aboutCatChipVariants,
  aboutLicenseTagVariants,
  repoLinkClass,
} from "./AboutModalPrimitives";

export interface AboutCreditsTabProps {
  query: string;
  onQueryChange: (value: string) => void;
  activeCategory: "all" | AttributionCategoryId;
  onCategoryChange: (cat: "all" | AttributionCategoryId) => void;
  onSwitchToLegal: () => void;
}

export function AboutCreditsTab({
  query,
  onQueryChange,
  activeCategory,
  onCategoryChange,
  onSwitchToLegal,
}: AboutCreditsTabProps) {
  const [copiedRepo, setCopiedRepo] = useState(false);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ATTRIBUTION_CATEGORIES
      .filter((cat) => activeCategory === "all" || cat.id === activeCategory)
      .map((cat) => {
        const items = OPEN_SOURCE_CREDITS.filter((item) => {
          if (item.category !== cat.id) return false;
          if (!q) return true;
          return (
            item.name.toLowerCase().includes(q)
            || item.license.toLowerCase().includes(q)
            || item.summaryZh.toLowerCase().includes(q)
            || (item.copyright?.toLowerCase().includes(q) ?? false)
            || (item.noteZh?.toLowerCase().includes(q) ?? false)
          );
        });
        return { category: cat, items };
      })
      .filter((group) => group.items.length > 0);
  }, [query, activeCategory]);

  const githubRepoUrl = OPEN_SOURCE_META.xingqueRepoUrl;

  return (
    <div className="flex flex-col gap-[18px]">
      {/* 一、星阙源流首卡 */}
      <section
        className="flex flex-col gap-3 rounded-lg border border-xy-hairline-strong bg-xy-surface-raised px-[18px] py-4"
        aria-label="星阙源流与致谢"
      >
        <div className="flex flex-wrap items-center gap-2">
          <AboutSectionBar />
          <h3 className="m-0 min-w-0 flex-[1_1_200px] font-serif text-base font-semibold tracking-[0.04em] text-xy-text">
            星阙 (XingQue) 开源项目引用与致谢
          </h3>
          <Badge variant="secondary" size="xs">核心架构 · {OPEN_SOURCE_META.projectLicense}</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={githubRepoUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.preventDefault();
              triggerHaptic("medium");
              openExternalUrl(githubRepoUrl);
            }}
            className={repoLinkClass}
            title="点击在浏览器中打开星阙上游项目主页"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" className="shrink-0" aria-hidden="true">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
            </svg>
            <span>GitHub · {OPEN_SOURCE_META.xingqueRepoLabel} ↗</span>
          </a>

          <ShadcnButton
            type="button"
            variant={copiedRepo ? "secondary" : "outline"}
            size="sm"
            onClick={async () => {
              triggerHaptic("light");
              const ok = await copyToClipboard(githubRepoUrl);
              if (ok) {
                setCopiedRepo(true);
                setTimeout(() => setCopiedRepo(false), 2500);
              }
            }}
            title="复制星阙 GitHub 仓库地址到剪贴板"
          >
            {copiedRepo ? "已复制仓库地址" : "复制链接"}
          </ShadcnButton>
        </div>

        <p className="m-0 text-xs leading-[1.55] text-xy-text-muted">
          {OPEN_SOURCE_META.repositoryPositioningZh} 若点击未能自动跳转，可点击「复制链接」在浏览器中打开。
        </p>

        <div className="grid gap-1.5 border-t border-xy-hairline pt-3 text-[12.5px] leading-[1.6] text-xy-text-secondary">
          {XINGQUE_LINEAGE.map((entry) => (
            <div key={entry.roleZh}>
              <strong className="text-xy-text">{entry.roleZh}</strong>：{entry.detailZh}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-x-4 gap-y-3 border-t border-xy-hairline pt-3 max-md:grid-cols-1">
          {XINGQUE_PORTED_PILLARS.map((pillar, idx) => (
            <div
              key={pillar.id}
              className="flex flex-col gap-1 text-[12.5px] leading-[1.55] text-xy-text-secondary"
            >
              <span className="text-[12.5px] font-semibold text-xy-accent">
                {idx + 1}. {pillar.titleZh}
              </span>
              <span>{pillar.detailZh}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 二、四大分区全量开源与第三方清单（可检索 + 可展开原文） */}
      <section className="flex flex-col gap-3" aria-label="上游学术与开源组件清单">
        <div className="flex flex-wrap items-center gap-2">
          <AboutSectionBar />
          <h4 className="m-0 min-w-0 flex-[1_1_200px] font-serif text-base font-semibold tracking-[0.04em] text-xy-text">
            上游学术、开源组件与数据许可清册
          </h4>
          <Badge variant="outline" size="xs">共 {OPEN_SOURCE_CREDITS.length} 项</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex h-[34px] min-w-0 flex-[1_1_210px] items-center gap-[7px] rounded-md border border-xy-hairline-strong bg-xy-surface-raised px-2.5 text-xy-text-muted focus-within:border-xy-accent focus-within:text-xy-accent">
            <Search size={14} aria-hidden="true" />
            <Input
              unstyled
              type="search"
              className="min-w-0 flex-1 border-0 bg-transparent text-[12.5px] text-xy-text outline-none placeholder:text-xy-text-muted"
              value={query} onChange={(e) => onQueryChange(e.target.value)}
              placeholder="筛选组件、作者或协议…" aria-label="筛选开源组件"
            />
            {query ? (
              <button
                type="button"
                className="cursor-pointer border-0 bg-transparent p-0 text-xy-text-muted"
                onClick={() => onQueryChange("")}
                aria-label="清空筛选"
              >
                <X size={13} aria-hidden="true" />
              </button>
            ) : null}
          </label>

          <div className="flex flex-wrap gap-[5px]" role="group" aria-label="开源组件分类筛选">
            <button
              type="button"
              className={aboutCatChipVariants({ active: activeCategory === "all" })}
              aria-pressed={activeCategory === "all"}
              onClick={() => onCategoryChange("all")}
            >
              全部
            </button>
            {ATTRIBUTION_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={aboutCatChipVariants({ active: activeCategory === cat.id })}
                aria-pressed={activeCategory === cat.id}
                onClick={() => onCategoryChange(cat.id)}
              >
                {cat.index} {cat.labelZh.slice(0, 4)}
              </button>
            ))}
          </div>
        </div>

        {filteredGroups.length === 0 ? (
          <div className="flex flex-col gap-[5px] rounded-md border border-xy-hairline bg-xy-surface-raised px-3 py-2.5">
            <p className="m-0 text-[12.5px] leading-[1.55] text-xy-text-secondary">
              未找到匹配「{query}」的组件或协议条目。
            </p>
          </div>
        ) : (
          filteredGroups.map(({ category, items }) => (
            <div key={category.id} className="flex flex-col gap-2">
              <div className="flex items-baseline gap-2 border-b border-xy-hairline pb-[5px]">
                <span className="font-mono text-[11px] font-semibold text-xy-seal">{category.index}</span>
                <h5 className="m-0 text-[13.5px] font-semibold text-xy-text">{category.labelZh}</h5>
                <span className="ml-auto font-mono text-[11px] text-xy-text-muted">{items.length} 项</span>
              </div>
              <ul className="m-0 grid list-none gap-2 p-0">
                {items.map((item) => {
                  const hasCardViewer = Boolean(
                    item.bundledLicenseId
                    && !INLINE_LICENSES[item.bundledLicenseId]
                    && (PUBLIC_LICENSE_URLS[item.bundledLicenseId] || item.licenseRepoPath),
                  );
                  const tagKind =
                    item.licenseKind === "no-explicit-license" || item.licenseKind === "inspiration"
                      ? item.licenseKind
                      : "standard";
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-[5px] rounded-md border border-xy-hairline bg-xy-surface-raised px-3 py-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5">
                        <span className="text-[13px] font-semibold text-xy-text">
                          {item.url ? (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xy-text no-underline hover:text-xy-accent hover:underline"
                              onClick={(e) => {
                                e.preventDefault();
                                openExternalUrl(item.url!);
                              }}
                            >
                              {item.name} ↗
                            </a>
                          ) : (
                            item.name
                          )}
                        </span>
                        <span className={aboutLicenseTagVariants({ kind: tagKind })} data-kind={item.licenseKind}>
                          {item.license}
                        </span>
                      </div>
                      <p className="m-0 text-[12.5px] leading-[1.55] text-xy-text-secondary">{item.summaryZh}</p>
                      {item.copyright ? (
                        <p className="m-0 text-xs leading-[1.55] text-xy-text-muted">版权归属：{item.copyright}</p>
                      ) : null}
                      {item.noteZh ? (
                        <p className="m-0 border-l-2 border-xy-hairline-strong pl-2 text-xs leading-normal text-xy-text-muted">
                          {item.noteZh}
                        </p>
                      ) : null}
                      {hasCardViewer && item.bundledLicenseId ? (
                        <LicenseTextDisclosure
                          licenseId={item.bundledLicenseId}
                          summaryTitle="查看内置许可原文"
                          summaryMeta={item.license}
                          repoPath={item.licenseRepoPath}
                        />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}

        {/* 随包前端组件 MIT 许可原文快查 */}
        <div className="flex flex-col gap-1.5 rounded-md border border-xy-hairline bg-xy-surface-raised px-3.5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <AboutSectionBar />
            <h5 className="m-0 text-[13.5px] font-semibold text-xy-text">内嵌 UI 与材质适配层完整 MIT 许可原文</h5>
          </div>
          <LicenseTextDisclosure licenseId="liquid-glass-oss" summaryTitle="Liquid Glass OSS" summaryMeta="镜片渲染器（MIT License）" />
          <LicenseTextDisclosure licenseId="glassy-ui" summaryTitle="Glassy UI" summaryMeta="玻璃材质引擎（MIT License）" />
          <LicenseTextDisclosure licenseId="shadcn-ui" summaryTitle="shadcn/ui" summaryMeta="上游组件许可（MIT License）" />
          <LicenseTextDisclosure licenseId="solid-glass" summaryTitle="Solid Glass" summaryMeta="光学质感适配层（MIT License）" />
          <LicenseTextDisclosure licenseId="reui" summaryTitle="ReUI Number Field" summaryMeta="数值输入原语（MIT License）" />
          <LicenseTextDisclosure licenseId="primer-octicons" summaryTitle="Primer Octicons" summaryMeta="GitHub 品牌标识（MIT License）" />
        </div>
      </section>

      {/* 底部合规速览与跳转 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-md border border-dashed border-xy-hairline-strong bg-xy-surface-raised px-3.5 py-[11px] text-[12.5px] text-xy-text-secondary">
        <div>
          本项目遵循 <strong className="text-xy-text">GNU AGPL-3.0（{OPEN_SOURCE_META.projectLicense}）</strong> 开源许可，坚持 <strong className="text-xy-text">数据留在本机与零追踪</strong>，排盘推演 <strong className="text-xy-text">仅供传统文化研学与娱乐交流</strong>。
        </div>
        <ShadcnButton
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            triggerHaptic("light");
            onSwitchToLegal();
          }}
        >
          查看完整法律免责与隐私规范 →
        </ShadcnButton>
      </div>
    </div>
  );
}
