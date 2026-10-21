import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {ids,sourceSnapshot,buildPaperRehearsal} from './development-paper-rehearsal.mjs';
const temp=mkdtempSync(join(tmpdir(),'nivedge-development-paper-'));
let assertions=0;
const check=fn=>{fn();assertions++;};
try {
  const compilation=spawnSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'src/modules/paper-trading/development-api.ts','--target','ES2022','--module','commonjs','--strict','--skipLibCheck','--ignoreConfig','--outDir',temp],{encoding:'utf8'});
  assert.equal(compilation.status,0,compilation.stdout+compilation.stderr);
  const require=createRequire(import.meta.url);
  const {parseDevelopmentPaperCommand:parse,validateDevelopmentPaperResult:result}=require(join(temp,'modules/paper-trading/development-api.js'));
  const command={operation:'create',requestId:ids.request,mutationId:ids.create,expectedRevision:null,details:{sourceVersionId:ids.version,side:'buy',quantity:50,expiresAt:new Date(Date.now()+600000).toISOString()}};
  check(()=>assert.deepEqual(parse(command),command));
  for(const patch of [{userId:ids.other},{createdAt:'forged'},{operation:'open'},{requestId:'x'},{mutationId:null},{expectedRevision:0},{details:null}]) check(()=>assert.equal(parse({...command,...patch}),null));
  for(const patch of [{quantity:'50'},{quantity:0},{quantity:1.5},{quantity:Infinity},{quantity:1000001},{side:'long'},{sourceVersionId:'x'},{expiresAt:'tomorrow'},{limitPrice:null},{limitPrice:NaN},{limitPrice:-1},{userId:ids.other},{realizedPnl:999}]) check(()=>assert.equal(parse({...command,details:{...command.details,...patch}}),null));
  const copy=parse(command);command.details.quantity=1;
  check(()=>assert.equal(copy.details.quantity,50));
  const note={operation:'append_note',requestId:ids.request,mutationId:ids.append,expectedRevision:1,details:{id:'note-1',kind:'plan_note',note:'  जोखिम 📝  '}};
  check(()=>assert.equal(parse(note).details.note,'जोखिम 📝'));
  for(const patch of [{id:' '},{id:'x'.repeat(129)},{kind:'fill'},{note:'\n\t\uFEFF'},{note:'क'.repeat(1500)},{note:3},{userId:ids.other}]) check(()=>assert.equal(parse({...note,details:{...note.details,...patch}}),null));
  for(const expectedRevision of [null,0,-1,1.5,Number.MAX_SAFE_INTEGER,'1']) check(()=>assert.equal(parse({...note,expectedRevision}),null));
  for(const operation of ['cancel','expire','prepare','close']) {
    check(()=>assert.ok(parse({...note,operation,details:{}})));
    check(()=>assert.equal(parse({...note,operation,details:{owner:ids.other}}),null));
  }
  const open={...note,operation:'open',details:{stopLoss:100,target:300}};
  check(()=>assert.deepEqual(parse(open),open));
  for(const details of [{},{stopLoss:0},{stopLoss:-1},{stopLoss:'100'},{stopLoss:NaN},{stopLoss:Infinity},{stopLoss:100,target:null},{stopLoss:100,target:0},{stopLoss:100,quantity:1},{stopLoss:100,fillPrice:999},{stopLoss:100,realizedPnl:999},{stopLoss:100,quote:{ask:1}}]) check(()=>assert.equal(parse({...open,details}),null));
  for(const status of ['fill_unavailable','waiting']) check(()=>assert.deepEqual(result({status,secret:'discarded'},ids.owner,ids.request),{status}));
  const {createPaperFollowRequest}=require(join(temp,'domain/paper-follow.js'));
  const {createPaperTradeContext}=require(join(temp,'domain/paper-trade-context.js'));
  const setup=sourceSnapshot();
  const request=createPaperFollowRequest({id:ids.request,userId:ids.owner,opportunityVersionId:ids.version,orderDraft:{instrument:setup.instrument,side:'buy',quantity:50,orderType:'market',productType:'intraday',validity:'day'},setupSnapshot:setup,createdAt:setup.capturedAt,expiresAt:new Date(Date.now()+600000).toISOString()});
  const snapshot={status:'applied',trading:{request,position:null,revision:1},journal:{context:createPaperTradeContext(request),revision:1}};
  check(()=>assert.equal(result(snapshot,ids.owner,ids.request).status,'applied'));
  check(()=>assert.throws(()=>result(snapshot,ids.other,ids.request),TypeError));
  check(()=>assert.throws(()=>result({...snapshot,journal:{...snapshot.journal,context:{...snapshot.journal.context,userId:ids.other}}},ids.owner,ids.request),TypeError));
  for(const value of [null,[],{}, {status:'unknown'},{status:'conflict',currentRevision:-1}]) check(()=>assert.throws(()=>result(value,ids.owner,ids.request),TypeError));
  for(const status of ['not_found','source_unavailable','mutation_mismatch','invalid_transition']) check(()=>assert.deepEqual(result({status,secret:'discarded'},ids.owner,ids.request),{status}));
  const {sql,cases}=buildPaperRehearsal();
  check(()=>assert.equal(cases.length+3,48));
  check(()=>assert.match(sql,/rollback;$/));
  check(()=>assert.match(sql,/current_user <>/));
  check(()=>assert.match(sql,/audit failure rolls back entire operation/));
  for(const migration of JSON.parse(readFileSync('supabase/development-paper-promotion.json')).migrations) {
    const sql=readFileSync('supabase/migrations/'+migration.file,'utf8');
    check(()=>assert.ok(!/grant\s+(all|insert|update|delete).*to authenticated/i.test(sql)));
    check(()=>assert.ok(!/security definer(?! set search_path = '')/i.test(sql)));
  }
  console.log(`Development paper: ${assertions} local assertions passed; real database and HTTP acceptance are separate.`);
} finally {rmSync(temp,{recursive:true,force:true});}
