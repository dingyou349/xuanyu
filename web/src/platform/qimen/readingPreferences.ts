const TOPIC_KEY = "qimenFaAskTopic";
const PATTERN_KEY = "qimenShowPatternInterpretation";

export const QIMEN_READING_TOPICS = [
  { value: "shexin", label: "识破人心" },
  { value: "wealth", label: "财富" },
  { value: "career", label: "事业" },
  { value: "romance", label: "婚恋" },
] as const;
export type QimenReadingTopic = (typeof QIMEN_READING_TOPICS)[number]["value"];

function get(key: string) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function set(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* In-memory page state remains usable. */ }
}

export function readQimenReadingTopic(): QimenReadingTopic {
  const stored = get(TOPIC_KEY);
  return QIMEN_READING_TOPICS.find(topic => topic.value === stored)?.value ?? "shexin";
}

export function writeQimenReadingTopic(topic: QimenReadingTopic) {
  set(TOPIC_KEY, topic);
}

export function readQimenPatternInterpretation() {
  const stored = get(PATTERN_KEY);
  return stored !== "0" && stored !== "false";
}

export function writeQimenPatternInterpretation(show: boolean) {
  set(PATTERN_KEY, show ? "1" : "0");
}
