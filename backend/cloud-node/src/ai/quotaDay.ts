import { apiErrors } from '../errors.js';
import { query,textColumn,type PgDriver,type PgTransactionalDriver } from '../repos/pg/driver.js';

// Private: a retry is allowed only for this exact signal, and only after the
// transaction driver has confirmed that its rollback succeeded.
class QuotaDayChanged extends Error {}

/** Recheck a new reservation just before returning to the transaction owner.
 * Replays retain their historical date. This is not a commit-time clock fence:
 * a process can still pause between this check and COMMIT. */
export async function ensureCurrentQuotaDay(tx:PgDriver,reservation:{id:string;quotaDay:string;replayed:boolean}):Promise<void> {
  if(reservation.replayed)return;
  const row=(await tx.query(query("SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date::text AS quota_day"))).rows[0];
  if(!row)throw apiErrors.aiNotConfigured();
  if(textColumn(row.quota_day,'admission quota day')!==reservation.quotaDay)throw new QuotaDayChanged();
}

/** Runs only at an outer transaction boundary. A failed COMMIT or ROLLBACK is
 * never retried. The bound prevents an unstable clock from looping forever. */
export async function retryQuotaDayTransaction<T>(driver:PgTransactionalDriver,work:(tx:PgDriver)=>Promise<T>):Promise<T> {
  for(let attempt=0;attempt<3;attempt++) {
    try {return await driver.withTransaction(work);}
    catch(error) {
      if(!(error instanceof QuotaDayChanged))throw error;
      if(attempt===2)throw apiErrors.aiNotConfigured();
    }
  }
  throw apiErrors.aiNotConfigured();
}
