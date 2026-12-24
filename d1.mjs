// Per-owner isolated state with normalized identity/session lookup.
// D1 batch commits owner CAS and token index changes atomically.
import {createHash,randomUUID} from 'node:crypto';
import {Commerce} from './core.mjs';
export class D1Conflict extends Error {constructor(){super('RETRY_CONFLICT')}}
const key=t=>createHash('sha256').update(t).digest('hex');
const cleanEmail=x=>typeof x==='string'?x.trim().toLowerCase():'';
const bound=(db,sql,...args)=>db.prepare(sql).bind(...args);
export async function withD1(db,restaurants,dishes,identity,fn){
 const now=Date.now();let row=null;
 if(identity.kind==='login'){
  const email=cleanEmail(identity.email);
  if(email.length>254)throw Error('AUTH');
  row=await bound(db,'SELECT * FROM owner_state WHERE account_email=?',email).first();
  if(!row)throw Error('AUTH');
 }else if(identity.kind==='token'){
  if(!identity.token)throw Error('AUTH');
  row=await bound(db,'SELECT o.* FROM owner_state o JOIN token_index t ON t.owner_id=o.owner_id WHERE t.token_hash=? AND t.expires>?',key(identity.token),now).first();
  if(!row)throw Error('AUTH');
 }else if(!['signup','eval'].includes(identity.kind))throw Error('AUTH');
 // Bounded reclamation on new guest/account creation; never deletes registered owners.
 if(identity.kind==='eval'||identity.kind==='signup'){
  await bound(db,'DELETE FROM owner_state WHERE owner_id IN (SELECT owner_id FROM owner_state WHERE guest_expires<=? LIMIT 20)',now).run();
  await bound(db,'DELETE FROM token_index WHERE token_hash IN (SELECT token_hash FROM token_index WHERE expires<=? LIMIT 100)',now).run();
 }
 const snapshot=row?JSON.parse(row.payload):{},dialogue=new Map(snapshot.dialogue??[]);
 const safeDialogue={get:t=>dialogue.get(key(t)),set:(t,v)=>dialogue.set(key(t),v),delete:t=>dialogue.delete(key(t))};
 let state=snapshot.commerce??null;
 const app=new Commerce(restaurants,dishes,undefined,{load:()=>state,save:x=>{state=x}});
 const live=app.prune();for(const k of dialogue.keys())if(!live.has(k))dialogue.delete(k);
 let result,error;try{result=await fn(app,safeDialogue)}catch(e){error=e}
 const remaining=app.prune();for(const k of dialogue.keys())if(!remaining.has(k))dialogue.delete(k);
 const next=JSON.stringify({commerce:state,dialogue:[...dialogue]});
 const old=JSON.stringify({commerce:snapshot.commerce??null,dialogue:snapshot.dialogue??[]});
 if(next!==old){
   if(new TextEncoder().encode(next).length>512000)throw Error('STATE_CAPACITY');
   const id=row?.owner_id??state?.users?.[0]?.[0];
   // A guest who logs out loses all state. Delete the row with CAS; FK cascades index rows.
   if(row&&!state.users.length){
    const removed=await bound(db,'DELETE FROM owner_state WHERE owner_id=? AND revision=?',id,row.revision).run();
    if(removed.meta.changes!==1)throw new D1Conflict();
   }else if(id){
    if(state.users.length!==1||state.users[0][0]!==id)throw Error('OWNER_INVARIANT');
    const email=state.accounts[0]?.[0]??null;
    const sessions=new Map(state.sessions),before=new Map(snapshot.commerce?.sessions??[]);
    const expires=email?null:Math.max(...[...sessions.values()].map(s=>s.expires));
    const nonce=randomUUID(),statements=[];
    if(row)statements.push(bound(db,'UPDATE owner_state SET revision=revision+1, commit_id=?, payload=?, guest_expires=? WHERE owner_id=? AND revision=?',nonce,next,expires,id,row.revision));
    else statements.push(bound(db,'INSERT INTO owner_state(owner_id,account_email,revision,commit_id,guest_expires,payload) VALUES(?,?,0,?,?,?)',id,email,nonce,expires,next));
    // Guard all index changes by this unique successful commit nonce. A losing CAS is a no-op.
    for(const hash of before.keys())if(!sessions.has(hash))statements.push(bound(db,'DELETE FROM token_index WHERE token_hash=? AND owner_id=? AND EXISTS(SELECT 1 FROM owner_state WHERE owner_id=? AND commit_id=?)',hash,id,id,nonce));
    for(const [hash,s] of sessions)if(!before.has(hash))statements.push(bound(db,'INSERT INTO token_index(token_hash,owner_id,expires) SELECT ?,owner_id,? FROM owner_state WHERE owner_id=? AND commit_id=?',hash,s.expires,id,nonce));
    let results;
    try{results=await db.batch(statements)}catch(e){if(!row&&email&&await bound(db,'SELECT owner_id FROM owner_state WHERE account_email=?',email).first())throw Error('ACCOUNT_EXISTS');throw e}
    if(results[0].meta.changes!==1)throw new D1Conflict();
   }
 }
 if(error)throw error;
 return result;
}
