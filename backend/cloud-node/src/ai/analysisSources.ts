import { ApiError, apiErrors } from '../errors.js';
import { query, type PgDriver, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { createPgChartRepository } from '../repos/pg/charts.js';
import { createAiFacts } from '../services/aiFacts.js';
import type { FactsPreview } from '../services/aiFacts.js';

const UUID=/^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/;
function validate(owner:string,ids:string[]):string[] {
  if(typeof owner!=='string'||!owner||owner.length>255||!Array.isArray(ids)||!ids.length||ids.length>4||
    ids.some(id=>typeof id!=='string'||!UUID.test(id)))throw apiErrors.invalidInput();
  const normalized=ids.map(id=>id.toLowerCase());
  if(new Set(normalized).size!==normalized.length)throw apiErrors.invalidInput();
  return normalized;
}

export function createAnalysisSources(options:{driver:PgTransactionalDriver}) {
  const facts=createAiFacts();
  async function locked(tx:PgDriver,owner:string,ids:string[]):Promise<FactsPreview> {
    const normalized=validate(owner,ids);
    try {
      // All callers lock in stable order. The locks remain owned by the caller's
      // transaction through reservation/task commit, not just hash comparison.
      for(const id of [...normalized].sort()) {
        const result=await tx.query(query('SELECT id FROM saved_charts WHERE id=$1 AND user_id=$2 FOR SHARE',[id,owner]));
        if(result.rows.length!==1)throw apiErrors.notFound();
      }
      const repo=createPgChartRepository(tx),charts=[];
      for(const id of normalized) {
        const chart=await repo.get(id);
        if(!chart||chart.userId!==owner)throw apiErrors.notFound();
        charts.push(chart);
      }
      return facts.preview(charts);
    } catch(error) {
      if(error instanceof ApiError)throw error;
      throw new ApiError(503,'AI_UNAVAILABLE','已保存命盘暂不可用');
    }
  }
  return {
    preview:(owner:string,ids:string[])=>options.driver.withTransaction(tx=>locked(tx,owner,ids)),
    async verifyInTransaction(tx:PgDriver,owner:string,ids:string[],hash:string) {
      if(typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash))throw apiErrors.invalidInput();
      const result=await locked(tx,owner,ids);
      if(result.previewHash!==hash)throw apiErrors.aiPreviewChanged();
      return result;
    },
  };
}
