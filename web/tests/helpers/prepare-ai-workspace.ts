// During a full suite, Vite's cold transformation of the real AI workspace and
// its dependencies can outlast a workflow test's UI assertion timeout. Prepare
// the module for those tests; App keeps its lazy route, which is checked
// separately by app-lazy-sections.test.tsx.
export async function prepareAiWorkspace() {
  await import("../../src/AIPanel");
}
