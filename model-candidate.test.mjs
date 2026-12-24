import test from 'node:test';import assert from 'node:assert/strict';
import {workersAIProvider} from './planner.mjs';
import pilot from './pilot-model-worker.mjs';
const key='synthetic_model_key_never_a_remote_secret_123456';
test('Model opt-in is fail closed before route access; disabled by default',async()=>{
 const url='http://localhost/';
 const opts={PILOT_KEY:key,ENABLE_AI:'true',AI_MODEL:'@cf/google/gemma-4-26b-a4b-it',AI_DAILY_CALLS:'40'};
 assert.equal((await pilot.fetch(new Request(url),opts)).status,404);
 const req=()=>new Request(url,{headers:{'X-Pilot-Key':key}});
 const defaultMode=await pilot.fetch(req(),opts);assert.equal(defaultMode.status,200);assert.equal(defaultMode.headers.get('X-Genie-Mode'),'deterministic');
 const invalid=await pilot.fetch(req(),{...opts,PILOT_AI_OPT_IN:'confirmed-free-synthetic-only'});assert.equal(invalid.status,503);
 const enabled=await pilot.fetch(req(),{...opts,PILOT_AI_OPT_IN:'confirmed-free-synthetic-only',AI:{run(){throw Error('not invoked for UI')}}});assert.equal(enabled.status,200);assert.equal(enabled.headers.get('X-Genie-Mode'),'workers-ai');
});
test('Documented provider records attempt and actual returned usage; never accepts ordering tool',async()=>{
 let observed=[];const ai={run:async()=>({choices:[{message:{tool_calls:[{function:{name:'place_order',arguments:'{}'}}]}}],usage:{prompt_tokens:300,completion_tokens:24}})};
 const p=workersAIProvider(ai,'@cf/google/gemma-4-26b-a4b-it',async()=>true,event=>observed.push(event));
 await assert.rejects(()=>p.decide({text:'order it'}),/UNSUPPORTED_PROVIDER_RESPONSE/);
 assert.equal(observed[0].type,'attempt');assert.equal(observed[1].type,'response');assert.deepEqual(observed[1].usage,{prompt_tokens:300,completion_tokens:24});
});
import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
test('Gated model mock uses one call, persistent daily reservation, explicit preview/yes and no model order tool',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
 for(const f of ['0001_state.sql','0002_rate.sql','0003_owners.sql','0004_model_quota.sql','0005_passkeys.sql'])sql.exec(readFileSync(new URL('./migrations/'+f,import.meta.url),'utf8'));
 const DB={prepare(q){const stmt=sql.prepare(q);let args=[];return {bind(...v){args=v;return this},async first(){return stmt.get(...args)},runSync(){return {meta:{changes:Number(stmt.run(...args).changes)}}},async run(){return this.runSync()}}},async batch(st){sql.exec('BEGIN');try{const r=st.map(s=>s.runSync());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
 let calls=0;const env={DB,PILOT_KEY:key,AUTH_ORIGIN:'http://localhost',PILOT_AI_OPT_IN:'confirmed-free-synthetic-only',ENABLE_AI:'true',AI_MODEL:'@cf/google/gemma-4-26b-a4b-it',AI_DAILY_CALLS:'1',AI:{run:async()=>{calls++;return {choices:[{message:{tool_calls:[{function:{name:'search_options',arguments:'{"filters":{"maxPrice":300,"spiceMin":3},"quantity":1}'}}]}}],usage:{prompt_tokens:100,completion_tokens:20}}}}};
 let token;const post=async(path,body)=>{const r=await pilot.fetch(new Request('http://localhost'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Pilot-Key':key,...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}),env);assert.equal(r.status,200);return r.json()};
 token=(await post('/api/eval/token',{city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500})).token;
 const decision=await post('/api/chat',{text:'spicy under 300'});assert.equal(decision.state,'choose');assert.equal(decision.model_mode,'workers-ai');assert.equal(decision.model_events.length,2);assert.equal(decision.model_events[1].usage.completion_tokens,20);
 assert.equal((await post('/api/orders',{})).orders.length,0);
 const preview=await post('/api/chat',{text:'1'});assert.equal(preview.state,'confirm');assert.equal(preview.model_events.length,0);
 const order=await post('/api/chat',{text:'yes'});assert.equal(order.state,'ordered');assert.equal(calls,1);
 const blocked=await post('/api/chat',{text:'another meal'});assert.equal(blocked.state,'unavailable');assert.deepEqual(blocked.model_events,[{type:'quota_blocked'}]);assert.equal(calls,1);
 }finally{sql.close()}
});
