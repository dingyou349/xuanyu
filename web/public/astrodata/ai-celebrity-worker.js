/* Runs the bundled database away from the UI thread. No model-supplied URL is loaded. */
'use strict';
importScripts('vendor/sql-wasm.js', 'vendor/fflate.min.js', 'ai-celebrity-query.js');

let databasePromise;
async function database() {
  if (!databasePromise) {
    databasePromise = (async () => {
      let response = await fetch(new URL('astrodata-aa.sqlite.gz', self.location.href)).catch(() => null);
      if (!response || !response.ok) {
        response = await fetch(new URL('astrodata-aa.sqlite', self.location.href));
      }
      if (!response.ok) throw Error('随包名人库读取失败。');
      let bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = self.fflate.gunzipSync(bytes);
      const SQL = await self.initSqlJs({ locateFile: file => new URL('vendor/' + file, self.location.href).href });
      return new SQL.Database(bytes);
    })().catch(error => { databasePromise = null; throw error; });
  }
  return databasePromise;
}
self.onmessage = async event => {
  const { id, calls } = event.data;
  try {
    const db = await database();
    const results = calls.map(call => {
      const query = self.HorosaCelebrityQuery;
      const args = { ...call.args, ...(call.categoryVariants ? { categoryVariants: call.categoryVariants } : {}) };
      if (call.name === 'search_celebrities') return { tool: call.name, label: '名人资料检索', content: JSON.stringify(query.search(db, args, call.variants)) };
      if (call.name === 'list_celebrity_categories') return { tool: call.name, label: '名人资料分类', content: JSON.stringify(query.categories(db, args, call.variants)) };
      if (call.name === 'get_celebrity') return { tool: call.name, label: '名人资料详情', content: JSON.stringify(query.get(db, args)) };
      throw Error('不支持的名人资料工具。');
    });
    self.postMessage({ id, results });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : '名人资料读取失败。' });
  }
};
