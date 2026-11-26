import React from "react";

export interface PageHeadingProps {
  eyebrow: string;
  title: string;
  text: string;
}

export function PageHeading({ eyebrow, title, text }: PageHeadingProps) {
  return (
    <section className="intro">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
    </section>
  );
}

export default PageHeading;
