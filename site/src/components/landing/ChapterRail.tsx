import { useEffect, useState } from "react";

interface Chapter {
  id: string;
  name: string;
}

/**
 * 极简悬浮章节导览：仅在超宽桌面端显现，以细点与轻柔字标指示当前章节。
 */
export function ChapterRail({ chapters, label = "页面导航" }: { chapters: Chapter[]; label?: string }) {
  const [active, setActive] = useState(chapters[0]?.id ?? "");
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const sections = chapters
      .map((chapter) => document.getElementById(chapter.id))
      .filter((node): node is HTMLElement => Boolean(node));
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-42% 0px -42% 0px", threshold: [0, 0.2, 0.5, 0.8] },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [chapters]);

  useEffect(() => {
    const footer = document.querySelector(".site-footer");
    const onScroll = () => {
      if (!footer) return;
      setAtEnd(footer.getBoundingClientRect().top < window.innerHeight * 0.78);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <nav className={`xy-rail${atEnd ? " is-hidden" : ""}`} aria-label={label}>
      <ol>
        {chapters.map((chapter) => (
          <li key={chapter.id}>
            <a
              href={`#${chapter.id}`}
              className={active === chapter.id ? "is-active" : undefined}
              aria-current={active === chapter.id ? "true" : undefined}
            >
              <span className="xy-rail__dot" aria-hidden="true" />
              <span className="xy-rail__name">{chapter.name}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
