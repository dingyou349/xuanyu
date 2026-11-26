import { preferredScrollBehavior } from "@/design/motion";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useRef, useState } from "react";
import { XQSection } from "../../components/xq-ui";

const STEPS = [
  { n: "一", title: "录入生辰", text: "填写出生日期、时间与地点；以后可保存为档案，随时切换。" },
  { n: "二", title: "选择技法", text: "从占星、八字、奇门到塔罗；每门技法内部还有子页与流派选项。" },
  { n: "三", title: "查看与追问", text: "读盘、保存到本地档案，或带上当前盘面去问 AI 导师。" },
];

export function HowTo() {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState(0);

  const goTo = (index: number) => {
    const next = Math.max(0, Math.min(STEPS.length - 1, index));
    setActive(next);
    const card = scrollerRef.current?.querySelectorAll<HTMLElement>(".xy-howto-step")[next];
    // jsdom and older webviews may not implement scrollIntoView.
    card?.scrollIntoView?.({ behavior: preferredScrollBehavior(), block: "nearest", inline: "start" });
  };

  const syncActive = () => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const cards = Array.from(scroller.querySelectorAll<HTMLElement>(".xy-howto-step"));
    if (!cards.length) return;
    const center = scroller.scrollLeft + scroller.clientWidth / 2;
    let best = 0;
    let distance = Number.POSITIVE_INFINITY;
    cards.forEach((card, index) => {
      const cardCenter = card.offsetLeft + card.offsetWidth / 2;
      const nextDistance = Math.abs(cardCenter - center);
      if (nextDistance < distance) {
        distance = nextDistance;
        best = index;
      }
    });
    setActive(best);
  };

  return (
    <XQSection
      title="使用方式"
      description="第一次使用，按这三步即可完成一张盘。"
      className="xy-home-howto"
    >
      <div className="xy-howto-wrap">
        <div
          ref={scrollerRef}
          className="xy-howto"
          role="group"
          aria-label="使用方式步骤，可横向滑动"
          tabIndex={0}
          data-scrollable="true"
          data-active-step={active + 1}
          onScroll={syncActive}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              goTo(active + 1);
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              goTo(active - 1);
            }
          }}
        >
          {STEPS.map((step, index) => (
            <div
              className={`xy-howto-step ${active === index ? "is-active" : ""}`}
              key={step.n}
              aria-current={active === index ? "step" : undefined}
            >
              <b aria-hidden="true">{step.n}</b>
              <strong>{step.title}</strong>
              <p>{step.text}</p>
            </div>
          ))}
        </div>
        <div className="xy-howto-indicator">
          <div className="xy-howto-dots" role="group" aria-label="步骤跳转">
            {STEPS.map((step, index) => (
              <ShadcnButton unstyled
                key={step.n}
                type="button"
                className={`xy-howto-dot ${active === index ? "is-active" : ""}`}
                aria-label={`第 ${index + 1} 步：${step.title}`}
                aria-current={active === index ? "true" : undefined}
                onClick={() => goTo(index)}
              />
            ))}
          </div>
          <span className="xy-howto-count" aria-live="polite">
            {active + 1} / {STEPS.length}
          </span>
        </div>
      </div>
    </XQSection>
  );
}
