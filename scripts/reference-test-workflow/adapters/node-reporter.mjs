// node:test provides structured events independently of the human reporter.
export default async function* reporter(source) {
  for await (const { type, data } of source) {
    if (type === 'test:summary') {
      yield `${JSON.stringify({ type, data })}\n`;
    } else if (type === 'test:pass' || type === 'test:fail') {
      yield `${JSON.stringify({ type, data: { file: data.file, name: data.name, nesting: data.nesting,
        testId: data.testId, parentId: data.parentId, skip: data.skip, todo: data.todo,
        details: { type: data.details?.type, duration_ms: data.details?.duration_ms,
          error: data.details?.error ? String(data.details.error.stack || data.details.error.message || data.details.error) : undefined } } })}\n`;
    } else if (type === 'test:interrupted') {
      yield `${JSON.stringify({ type, data })}\n`;
    }
  }
}
