// Local disposable SQLite only. Never import this file from application code.
import {DatabaseSync} from "node:sqlite";
import {basename,dirname,isAbsolute} from "node:path";
import {lstatSync,realpathSync} from "node:fs";
import {tmpdir} from "node:os";
const fixtureId=v=>typeof v==="string"&&/^fixture-[A-Za-z0-9_-]{1,80}$/.test(v);
function validate(s){
  if(!s||![s.intent?.id,s.intent?.userId,s.intent?.brokerConnectionId,s.intent?.opportunityVersionId,s.confirmation?.id].every(fixtureId)||
    s.confirmation.intentId!==s.intent.id||s.confirmation.userId!==s.intent.userId||
    s.confirmation.orderDraftVersion!==s.intent.orderDraftVersion||
    !Number.isSafeInteger(s.revision)||s.revision<1||![0,1].includes(s.dispatches)||
    (s.dispatches===0?(s.revision!==1||s.intent.status!=="confirmed"||s.attempt!==undefined||s.confirmation.consumedAt!==undefined):
      (!s.attempt||!fixtureId(s.attempt.id)||s.confirmation.consumedAt===undefined||s.revision<2)))throw Error("Invalid fixture record.");
  return s;
}
export function openFixtureExecutionStore(path){
  if(!isAbsolute(path)||basename(path)!=="fixture-execution.sqlite"||
    !basename(dirname(path)).startsWith("nivedge-confirmed-execution-fixture-")||
    dirname(realpathSync(dirname(path)))!==realpathSync(tmpdir()))throw Error("Disposable fixture database required.");
  try{if(!lstatSync(path).isFile())throw Error("Not a regular fixture database.");}catch(e){if(e.code!=="ENOENT")throw e;}
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS fixture_execution(
      id TEXT PRIMARY KEY, owner TEXT NOT NULL,
      revision INTEGER NOT NULL CHECK(revision>=1),
      dispatches INTEGER NOT NULL CHECK(dispatches IN (0,1)),
      body TEXT NOT NULL CHECK(length(body)<=65536)
    ) STRICT;`);
  const read=db.prepare("SELECT revision,dispatches,body FROM fixture_execution WHERE owner=? AND id=?");
  const insert=db.prepare("INSERT INTO fixture_execution(id,owner,revision,dispatches,body) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING");
  const update=db.prepare("UPDATE fixture_execution SET revision=?,dispatches=?,body=? WHERE id=? AND owner=? AND revision=? AND dispatches<=? ");
  return {
    read(owner,id){
      if(!fixtureId(owner)||!fixtureId(id))return null;
      const r=read.get(owner,id);if(!r)return null;
      const s=validate(JSON.parse(r.body));
      if(s.intent.id!==id||s.intent.userId!==owner||s.revision!==r.revision||s.dispatches!==r.dispatches)throw Error("Fixture snapshot scope mismatch.");
      return s;
    },
    compareAndSwap(expectedRevision,next){
      const s=validate(next);
      if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||s.revision!==expectedRevision+1)return false;
      const body=JSON.stringify(s);
      if(Buffer.byteLength(body)>65536)throw Error("Fixture record capacity exceeded.");
      const result=expectedRevision===0?insert.run(s.intent.id,s.intent.userId,s.revision,s.dispatches,body):
        update.run(s.revision,s.dispatches,body,s.intent.id,s.intent.userId,expectedRevision,s.dispatches);
      return Number(result.changes)===1;
    },
    close(){db.close();}
  };
}
