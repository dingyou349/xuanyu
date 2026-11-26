// In the headless fixture, make the real CSS hover selectors addressable by a
// test class. The authored declarations and accessibility media rules stay intact.
export function enableFixtureHover() {
  const visit = rules => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSMediaRule && rule.conditionText.includes("hover: hover")) {
        rule.media.mediaText = "all";
      }
      if (rule instanceof CSSStyleRule && rule.selectorText.includes(":hover")) {
        rule.selectorText += ", " + rule.selectorText.replaceAll(":hover", ".fixture-hover");
      }
      if (rule.cssRules) visit(rule.cssRules);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) visit(sheet.cssRules);
}
export function withFixtureHover(element, read) {
  element.classList.add("fixture-hover");
  const result = read(element);
  element.classList.remove("fixture-hover");
  return result;
}
