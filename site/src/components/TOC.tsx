import type { SiteCopy } from "../content/types";

interface Section {
  id: string;
  title: string;
}

interface Props {
  sections: Section[];
  copy: SiteCopy;
  ariaLabel?: string;
}

export function TOC({ sections, copy, ariaLabel }: Props) {
  const label = ariaLabel || copy.guide.tocLabel;
  const links = sections.map((section, index) => (
    <a key={section.id} href={`#${section.id}`}>
      <span className="toc__index">{String(index + 1).padStart(2, "0")}</span>
      <span>{section.title}</span>
    </a>
  ));

  return (
    <>
      <details className="toc-mobile">
        <summary>{copy.guide.tocMobile}</summary>
        <nav aria-label={label}>{links}</nav>
      </details>
      <aside className="page-toc">
        <p className="page-toc__label">{label}</p>
        <nav aria-label={label}>{links}</nav>
      </aside>
    </>
  );
}
