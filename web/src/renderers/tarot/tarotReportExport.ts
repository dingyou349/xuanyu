export async function saveTarotReportFile(
  deckId: string,
  text: string,
  savedNotice: string,
): Promise<string | null> {
  const filename = `xuanyu-tarot-${deckId}-${Date.now()}.txt`;
  if (
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    typeof File !== "undefined"
  ) {
    const file = new File([text], filename, { type: "text/plain;charset=utf-8" });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "塔罗完整报告" });
        return "已打开系统文件分享，请在系统中确认保存";
      } catch (err) {
        if (typeof err === "object" && err !== null && "name" in err && err.name === "AbortError") {
          return null;
        }
      }
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    try {
      a.click();
    } finally {
      a.remove();
    }
    return savedNotice;
  } finally {
    URL.revokeObjectURL(url);
  }
}
