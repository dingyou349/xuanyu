import { Button as ShadcnButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { OPEN_SOURCE_META } from "../../../../shared/legal/openSourceNotices";
import { triggerHaptic, openExternalUrl, copyToClipboard } from "../../platform/tauriBridge";
import { AboutSectionBar, repoLinkClass } from "./AboutModalPrimitives";

const LEGAL_DOCS: readonly (readonly [string, string])[] = [
  ["用户使用协议与服务条款", "说明开源许可范围、传统文化研学免责、AI 解读注意事项与合理使用约定。"],
  ["隐私政策", "详述生辰与档案如何保存在本地、不追踪使用习惯以及随时删除个人数据的方式。"],
  ["安全与防护说明", "本机数据隔离、自定义密钥本地保存与安全问题反馈渠道。"],
  ["网络与数据传输说明", "清晰列出主动联网功能（AI 对话、云端档案同步与版本更新检查）及离线可用范围。"],
  ["开源与第三方组件声明", "开源协议说明、星阙（XingQue）源流致敬及第三方开源组件与数据许可清单。"],
];

export function AboutLegalTab() {
  const [copiedLegal, setCopiedLegal] = useState(false);
  const githubLegalUrl = OPEN_SOURCE_META.xingqueLegalUrl;

  return (
    <div className="flex flex-col gap-[18px]">
      <section className="flex flex-col gap-2 rounded-lg border border-xy-hairline-strong bg-xy-surface-raised px-4 py-3.5 text-[12.5px] leading-[1.6] text-xy-text-secondary [&_strong]:text-xy-text">
        <div className="flex flex-wrap items-center gap-2">
          <AboutSectionBar />
          <h3 className="m-0 min-w-0 flex-[1_1_200px] font-serif text-base font-semibold tracking-[0.04em] text-xy-text">
            传统文化研学与免责声明
          </h3>
          <Badge variant="outline" size="xs">研学声明</Badge>
        </div>
        <p className="m-0">
          <strong>1. 文化研学与娱乐性质：</strong>
          本软件所呈现的西方占星、子平八字、紫微斗数、果老星宗七政四余、印度吠陀、大六壬、奇门遁甲等排盘与推运图表，皆源自古代天文历法文献、民俗哲学与历史典籍，<strong>属于传统文化研究、文史考据与娱乐交流性质</strong>。
        </p>
        <p className="m-0">
          <strong>2. 绝对非专业建议：</strong>
          本软件的所有图表判定、神煞大运及 AI 解读文本，<strong>绝不构成、亦不可被解释为医学诊断与治疗、心理咨询干预、投资理财分析或法律诉讼决策等专业意见</strong>。
        </p>
        <p className="m-0">
          <strong>3. 决策自负与理性认知：</strong>
          用户应坚持唯物辩证与科学理性认知。基于本软件推演结果所作出的任何个人决策与行动，全部后果均由用户本人独立承担。面对人生重大事项与身心问题，请务必咨询具有国家法定执业资质的专业人士。
        </p>
      </section>

      <section className="flex flex-col gap-2 rounded-lg border border-xy-hairline-strong bg-xy-surface-raised px-4 py-3.5 text-[12.5px] leading-[1.6] text-xy-text-secondary [&_strong]:text-xy-text">
        <div className="flex flex-wrap items-center gap-2">
          <AboutSectionBar />
          <h3 className="m-0 min-w-0 flex-[1_1_200px] font-serif text-base font-semibold tracking-[0.04em] text-xy-text">
            本机存储与隐私安全保障
          </h3>
          <Badge variant="success" size="xs">零追踪 · 零广告</Badge>
        </div>
        <p className="m-0">
          <strong>1. 数据留在本机、绝不私自上传：</strong>
          你的生辰八字、经纬度坐标、个人档案与研判笔记，<strong>默认 100% 保存在你的当前设备中</strong>，仅在你主动开启云存档或发起 AI 对话时，才通过加密通道传输所需内容。
        </p>
        <p className="m-0">
          <strong>2. 不追踪使用习惯、不采集设备信息、无广告：</strong>
          软件绝不接入任何商业广告插件，绝不追踪用户操作行为，也不收集设备识别信息与浏览痕迹。
        </p>
        <p className="m-0">
          <strong>3. 自定义 AI 密钥仅存于本机：</strong>
          若你选择填入自己的 AI 密钥，密钥仅保存在当前设备中并直接请求你选择的模型服务商，绝不经无关第三方中转。
        </p>
        <p className="m-0">
          <strong>4. 核心功能支持完全离线使用：</strong>
          核心排盘、中国玄学史大典（7,921 条事件、27,196 条历代天象）与名人星盘库（59,199 份案例）均支持离线直接使用。
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <AboutSectionBar />
          <h4 className="m-0 min-w-0 flex-[1_1_200px] font-serif text-base font-semibold tracking-[0.04em] text-xy-text">
            完整法律与隐私文档
          </h4>
          <div className="flex items-center gap-1.5">
            <a
              href={githubLegalUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.preventDefault();
                triggerHaptic("medium");
                openExternalUrl(githubLegalUrl);
              }}
              className={repoLinkClass}
            >
              GitHub 文档库 ↗
            </a>
            <ShadcnButton
              type="button"
              variant="outline"
              size="xs"
              onClick={async () => {
                triggerHaptic("light");
                const ok = await copyToClipboard(githubLegalUrl);
                if (ok) {
                  setCopiedLegal(true);
                  setTimeout(() => setCopiedLegal(false), 2500);
                }
              }}
            >
              {copiedLegal ? "已复制" : "复制链接"}
            </ShadcnButton>
          </div>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-2">
          {LEGAL_DOCS.map(([title, desc], idx) => (
            <div
              key={title}
              className={`rounded-md border border-xy-hairline bg-xy-surface-raised px-3 py-2.5 ${idx === 4 ? "col-span-full" : ""}`}
            >
              <div className="mb-[3px] text-[13px] font-semibold text-xy-text">{title}</div>
              <div className="text-[12.5px] leading-normal text-xy-text-secondary">{desc}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
