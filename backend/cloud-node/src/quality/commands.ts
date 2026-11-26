import { createHash,randomUUID } from 'node:crypto';
import {query,type PgDriver,type PgTransactionalDriver} from '../repos/pg/driver.js';

export class CommandError extends Error {
  constructor(readonly statusCode:number,readonly code:string,message:string){super(message);}
}
function canonical(value:unknown):string {
  if(value===null||typeof value!=='object')return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical((value as Record<string,unknown>)[key])).join(',')+'}';
}
export interface QualityCommand {actor:string;key:string;operation:string;target:string;body:unknown;requestId:string;environmentId?:string;compatibilityBodies?:readonly unknown[]}
/** Serialize administrative commands with claims for this reference environment. */
export async function qualityCommand<T>(driver:PgTransactionalDriver,command:QualityCommand,work:(tx:PgDriver)=>Promise<T>,persistResult:(result:T)=>boolean=()=>true):Promise<T> {
  const hashes=[command.body,...(command.compatibilityBodies??[])].map(body=>createHash('sha256').update(canonical({operation:command.operation,target:command.target,body})).digest('hex'));
  const hash=hashes[0]!;
  return driver.withTransaction(async tx=>{
    await tx.query(query("SELECT pg_advisory_xact_lock(hashtext('quality:' || $1))",[command.environmentId ?? 'local-india']));
    await tx.query(query(`INSERT INTO quality.commands(actor_id,idempotency_key,operation,target_id,request_hash)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(actor_id,idempotency_key) DO NOTHING`,[command.actor,command.key,command.operation,command.target,hash]));
    const row=(await tx.query(query('SELECT request_hash,response_json FROM quality.commands WHERE actor_id=$1 AND idempotency_key=$2 FOR UPDATE',[command.actor,command.key]))).rows[0]!;
    if(!hashes.includes(String(row.request_hash)))throw new CommandError(409,'IDEMPOTENCY_CONFLICT','该幂等标识已用于其他操作');
    if(row.response_json!==null)return (typeof row.response_json==='string'?JSON.parse(row.response_json):row.response_json) as T;
    const result=await work(tx);
    if(persistResult(result))await tx.query(query('UPDATE quality.commands SET response_json=$3::jsonb WHERE actor_id=$1 AND idempotency_key=$2',[command.actor,command.key,JSON.stringify(result)]));
    return result;
  });
}
export async function auditQualityCommand(tx:PgDriver,command:QualityCommand,action:string,target:string,reason:string,before:unknown,after:unknown):Promise<void> {
  await tx.query(query(`INSERT INTO quality.command_events(id,actor_id,action,target_id,request_id,reason,before_json,after_json)
    VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)`,[randomUUID(),command.actor,action,target,command.requestId,reason,before===null?null:JSON.stringify(before),after===null?null:JSON.stringify(after)]));
}
