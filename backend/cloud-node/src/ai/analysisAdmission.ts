import { createHash, randomUUID } from 'node:crypto';
import { ApiError, apiErrors } from '../errors.js';
import { numberColumn, query, textColumn, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { boundedText } from '../services/aiFacts.js';
import { lockAiAdmissionSwitch } from './admissionSwitch.js';
import { validServerModel } from './modelCatalog.js';
import type { createAnalysisSources } from './analysisSources.js';
import type { AiUsageLedger } from './usageLedger.js';
import { ensureCurrentQuotaDay,retryQuotaDayTransaction } from './quotaDay.js';

/** Internal server input. Never accept a client-selected route or accounting mode. */
export interface AiAnalysisAdmissionInput {
  userId:string;
  model:string;
  key:string;
  consentToken:string;
  sourceChartIds:string[];
  previewHash:string;
  question:string;
  template:'general'|'focus';
  shareConfirmed:boolean;
  parentId?:string;
}
export interface AiAnalysisAdmissionResult {
  jobId:string;
  callId:string;
  status:string;
  replayed:boolean;
}

const UUID=/^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/;
const fields=new Set(['userId','model','key','consentToken','sourceChartIds','previewHash','question','template','shareConfirmed','parentId']);
const unavailable=()=>new ApiError(503,'AI_NOT_CONFIGURED','AI 分析准入暂不可用');
const count=(value:unknown)=>{
  const n=numberColumn(value,'AI analysis count');
  if(!Number.isSafeInteger(n)||n<0)throw unavailable();
  return n;
};
function validate(value:AiAnalysisAdmissionInput):AiAnalysisAdmissionInput {
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!fields.has(key)) ||
    typeof value.userId!=='string'||!value.userId||value.userId.trim()!==value.userId||value.userId.length>255||/[\x00-\x1f\x7f]/.test(value.userId)||
    !validServerModel(value.model)||typeof value.key!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,199}$/.test(value.key)||
    typeof value.consentToken!=='string'||!value.consentToken||value.consentToken.length>512||value.consentToken.trim()!==value.consentToken||
    !Array.isArray(value.sourceChartIds)||value.sourceChartIds.length<1||value.sourceChartIds.length>4||
    value.sourceChartIds.some(id=>typeof id!=='string'||!UUID.test(id))||
    typeof value.previewHash!=='string'||!/^[a-f0-9]{64}$/.test(value.previewHash)||
    typeof value.question!=='string'||value.question.length<1||value.question.length>2000||value.question.trim()===''||value.question.includes('\0')||
    (value.template!=='general'&&value.template!=='focus') ||
    (value.parentId!==undefined&&(typeof value.parentId!=='string'||!UUID.test(value.parentId))))throw apiErrors.invalidInput();
  if(value.shareConfirmed!==true)throw apiErrors.aiShareRequired();
  const sourceChartIds=value.sourceChartIds.map(id=>id.toLowerCase());
  if(new Set(sourceChartIds).size!==sourceChartIds.length)throw apiErrors.invalidInput();
  return {...value,sourceChartIds,...(value.parentId===undefined?{}:{parentId:value.parentId.toLowerCase()})};
}

/** Not connected to a listener or worker until admission and delivery are proven. */
export function createAiAnalysisAdmission(options:{driver:PgTransactionalDriver;ledger:AiUsageLedger;sources:ReturnType<typeof createAnalysisSources>}) {
  return { async admit(raw:AiAnalysisAdmissionInput):Promise<AiAnalysisAdmissionResult> {
    const input=validate(raw);
    // Canonicalize on the server. The ledger HMACs this digest together with
    // the authenticated owner, operation and model before persisting it.
    const digest=createHash('sha256').update(JSON.stringify(['analysis-v1',input.sourceChartIds,input.previewHash,
      input.question,input.template,input.parentId??null]),'utf8').digest('hex');
    try {
      return await retryQuotaDayTransaction(options.driver,async tx=>{
        // The migration/switch fence precedes every ledger and task lock.
        await tx.query(query("SELECT set_config('lock_timeout','3s',true),set_config('statement_timeout','5s',true)"));
        if(!await lockAiAdmissionSwitch(tx))throw unavailable();
        const call=await options.ledger.reserveInTransaction(tx,{userId:input.userId,model:input.model,operation:'analysis',
          key:input.key,requestDigest:digest,consentToken:input.consentToken});
        if(call.replayed) {
          const rows=(await tx.query(query('SELECT id,status FROM ai_analysis_tasks WHERE call_id=$1 AND user_id=$2 FOR SHARE',[call.id,input.userId]))).rows;
          if(rows.length!==1)throw unavailable();
          const jobId=textColumn(rows[0]!.id,'analysis task id'),status=textColumn(rows[0]!.status,'analysis task status');
          const consistent=(call.state==='RESERVED'&&['QUEUED','RUNNING'].includes(status)) ||
            (call.state==='DISPATCHED'&&status==='RUNNING') || (call.state==='UNKNOWN'&&status==='UNKNOWN') ||
            (call.state==='SETTLED'&&['SUCCEEDED','UNKNOWN'].includes(status)) ||
            (call.state==='RELEASED'&&['FAILED','CANCELLED'].includes(status));
          if(!consistent)throw unavailable();
          return {jobId,callId:call.id,status,replayed:true};
        }
        // A daily quota row alone does not serialize arrivals across midnight.
        // This short transaction-scoped lock protects the global queue count
        // across days and instances; no task-to-ledger lock inversion follows.
        await tx.query(query('SELECT pg_advisory_xact_lock($1,$2)',[0x484f524f,0x414a4f42]));
        // UNKNOWN can still have a paused or partitioned sender. Accounting
        // settlement alone cannot release this execution-capacity slot.
        const limits=(await tx.query(query(`SELECT
          (SELECT count(*)::int FROM ai_analysis_tasks WHERE user_id=$1 AND status IN ('QUEUED','RUNNING','UNKNOWN')) AS unfinished,
          (SELECT count(*)::int FROM ai_analysis_admissions WHERE user_id=$1 AND created_at>clock_timestamp()-interval '60 seconds') AS recent,
          (SELECT count(*)::int FROM ai_analysis_tasks WHERE status IN ('QUEUED','RUNNING','UNKNOWN')) AS active`,[input.userId]))).rows[0];
        if(!limits)throw unavailable();
        if(count(limits.unfinished)>=2||count(limits.recent)>=3||count(limits.active)>=18)throw apiErrors.aiThrottled();
        // This lock stays held until the task and reservation commit together.
        const preview=await options.sources.verifyInTransaction(tx,input.userId,input.sourceChartIds,input.previewHash);
        let parentQuestion:string|null=null,parentOutput:string|null=null;
        if(input.parentId) {
          const rows=(await tx.query(query('SELECT status,question,output FROM ai_analysis_tasks WHERE id=$1 AND user_id=$2 FOR SHARE',
            [input.parentId,input.userId]))).rows;
          if(rows.length!==1)throw apiErrors.notFound();
          if(rows[0]!.status!=='SUCCEEDED'||typeof rows[0]!.question!=='string'||typeof rows[0]!.output!=='string'||rows[0]!.output.length===0)throw apiErrors.invalidInput();
          parentQuestion=boundedText(rows[0]!.question,2000);
          parentOutput=boundedText(rows[0]!.output,8000);
        }
        const jobId=randomUUID();
        const inserted=await tx.query(query(`INSERT INTO ai_analysis_tasks(id,call_id,user_id,source_ids_json,summaries_json,
          question,template,prompt_version,parent_id,parent_question,parent_output)
          VALUES($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8,$9,$10,$11) RETURNING id`,
          [jobId,call.id,input.userId,JSON.stringify(input.sourceChartIds),JSON.stringify(preview.sourceSummaries),input.question,
            input.template,preview.promptVersion,input.parentId??null,parentQuestion,parentOutput]));
        if(inserted.rows.length!==1)throw unavailable();
        const admission=await tx.query(query('INSERT INTO ai_analysis_admissions(id,task_id,user_id) VALUES($1,$2,$3) RETURNING id',
          [randomUUID(),jobId,input.userId]));
        if(admission.rows.length!==1)throw unavailable();
        await ensureCurrentQuotaDay(tx,call);
        return {jobId,callId:call.id,status:'QUEUED',replayed:false};
      });
    } catch(error) {
      if(error instanceof ApiError)throw error;
      throw unavailable();
    }
  } };
}
