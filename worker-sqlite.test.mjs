// Tests actual SQL and Fetch+MCP transport in Node's SQLite runtime,
// NOT a D1 emulator. See worker-emulator.mjs for local workerd smoke tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import worker from './worker.mjs';
const profile={city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500};
const fixture=()=>{
 const dir=mkdtempSync(join(tmpdir(),'twiggy-sqlite-'));
 const path=join(dir,'db.sqlite');let sql;
 const open=()=>{sql=new DatabaseSync(path);for(const name of ['0001_state.sql','0002_rate.sql','0003_owners.sql','0004_model_quota.sql'])sql.exec(readFileSync(new URL('./migrations/'+name,import.meta.url),'utf8'))};
 open();
 const DB={prepare(query){const statement=sql.prepare(query);let args=[];return {bind(...v){args=v;return this},async first(){return statement.get(...args)},async run(){return this.runSync()},runSync(){return {meta:{changes:Number(statement.run(...args).changes)}}}}},async batch(statements){sql.exec('BEGIN');try{const rows=statements.map(s=>s.runSync());sql.exec('COMMIT');return rows}catch(e){sql.exec('ROLLBACK');throw e}}};
 const read=()=>{const merged={commerce:{users:[],sessions:[],accounts:[],orders:[],confirmations:[]},dialogue:[]};for(const row of sql.prepare('SELECT payload FROM owner_state').all()){const x=JSON.parse(row.payload);for(const name of Object.keys(merged.commerce))merged.commerce[name].push(...x.commerce[name]);merged.dialogue.push(...x.dialogue)}return JSON.stringify(merged)};
 return {DB,read,expireAll(){for(const row of sql.prepare('SELECT owner_id,payload FROM owner_state').all()){const x=JSON.parse(row.payload);for(const [,session] of x.commerce.sessions)session.expires=0;sql.prepare('UPDATE owner_state SET payload=? WHERE owner_id=?').run(JSON.stringify(x),row.owner_id)}},restart(){sql.close();open()},cleanup(){sql.close();rmSync(dir,{recursive:true,force:true})}};
};
async function post(db,path,b={},token){return worker.fetch(new Request('http://localhost'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(b)}),{DB:db})}
test('D1-shaped SQL CAS: isolation, persisted auth, order replay and simultaneous confirmations',async()=>{
 const f=fixture();try{
 const req=async(...args)=>{const r=await post(f.DB,...args);return {status:r.status,data:await r.json()}};
 const a=(await req('/api/signup',{email:'a@example.test',password:'example-password-only',profile})).data.token;
 const b=(await req('/api/eval/token',profile)).data.token;
 assert.equal((await req('/api/cart',{},'invalid')).status,401);
 const items=(await req('/api/search',{maxPrice:300},a)).data;
 assert.ok(items.length);const dish=items[0];
 assert.equal((await req('/api/cart/add',{dish_id:dish.id},a)).status,200);
 assert.equal((await req('/api/cart',{},b)).data.items.length,0);
 const preview=(await req('/api/preview',{},a)).data;
 const input={confirmation_id:preview.confirmation_id};
 assert.notEqual((await req('/api/place',input,b)).status,200);
 f.restart();
 const results=await Promise.all([req('/api/place',input,a),req('/api/place',input,a)]);
 const winner=results.filter(x=>x.status===200);
 assert.equal(winner.length,1);
 assert.equal(winner[0].data.status,'PLACED');
 assert.notEqual((await req('/api/place',input,a)).status,200);
 const login=(await req('/api/login',{email:'a@example.test',password:'example-password-only'})).data.token;
 assert.equal((await req('/api/track',{order_id:winner[0].data.id},login)).status,200);
 assert.equal((await req('/api/track',{order_id:winner[0].data.id},b)).status,404);
 assert.ok(!f.read().includes(a)&&!f.read().includes(login)&&!f.read().includes('example-password-only'));
 }finally{f.cleanup()}
});
test('Fetch MCP transport shares persisted intent constraints; chat state survives reopen',async()=>{
 const f=fixture();try{
 const req=async(...args)=>(await post(f.DB,...args)).json();
 const t=(await req('/api/eval/token',profile)).token;
 const mcp=async(method,params={})=>{
 const r=await worker.fetch(new Request('http://localhost/mcp',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}),{DB:f.DB});
 assert.equal(r.status,200);return r.json();
 };
 const list=await mcp('tools/list');assert.equal(list.result.tools.length,8);
 const found=await mcp('tools/call',{name:'search_restaurants',arguments:{max_price:200}});
 const dish=found.result.structuredContent.dishes[0];
 assert.ok(dish);
 const blocked=await req('/api/cart/add',{dish_id:dish.id,quantity:Math.floor(200/dish.price)+1},t);
 assert.match(blocked.error,/INTENT_BUDGET/);
 const chat=(await req('/api/chat',{text:'something spicy under 200'},t));
 assert.ok(chat.state);f.restart();
 assert.ok(!f.read().includes(t));
 }finally{f.cleanup()}
});
test('Worker serves normal signup/login UI with restrictive security headers',async()=>{
 const f=fixture();try{
 const r=await worker.fetch(new Request('http://localhost/'),{DB:f.DB});
 assert.equal(r.status,200);assert.match(r.headers.get('Content-Security-Policy'),/script-src 'self'/);
 const html=await r.text();assert.match(html,/id="signup"/);assert.match(html,/id="login"/);assert.match(html,/id="orders"/);
 const js=await worker.fetch(new Request('http://localhost/app.js'),{DB:f.DB});
 assert.equal(js.status,200);assert.match(await js.text(),/\/api\/signup/);
 }finally{f.cleanup()}
});
test('Worker chat trace reports real domain calls, order list stays private, logout revokes token',async()=>{
 const f=fixture();try{
 const req=async(...args)=>{const r=await post(f.DB,...args);return {status:r.status,data:await r.json()}};
 const t=(await req('/api/signup',{email:'ui@example.test',password:'example-password-only',profile:{...profile,budget:1000}})).data.token;
 const other=(await req('/api/eval/token',profile)).data.token;
 const chosen=await req('/api/chat',{text:'spicy under 1000'},t);
 assert.equal(chosen.data.state,'choose');assert.ok(chosen.data.trace.includes('search'));
 const preview=await req('/api/chat',{text:'1'},t);assert.equal(preview.data.state,'confirm');
 f.restart();
 const ordered=await req('/api/chat',{text:'yes'},t);assert.equal(ordered.data.state,'ordered');
 assert.ok(ordered.data.trace.includes('place'));
 assert.equal((await req('/api/orders',{},t)).data.orders.length,1);
 assert.equal((await req('/api/orders',{},other)).data.orders.length,0);
 assert.equal((await req('/api/logout',{},t)).status,200);
 assert.equal((await req('/api/cart',{},t)).status,401);
 }finally{f.cleanup()}
});
test('Worker rate-limits invalid login attempts, does not expose internals, keeps eval contract',async()=>{
 const f=fixture();try{
 const request=async(path,b)=>{const r=await post(f.DB,path,b);return {status:r.status,data:await r.json()}};
 for(let i=0;i<8;i++)assert.equal((await request('/api/login',{email:'unknown@example.test',password:'wrong-password'})).status,401);
 assert.equal((await request('/api/login',{email:'unknown@example.test',password:'wrong-password'})).status,429);
 assert.ok((await request('/api/eval/token',profile)).data.token);
 const bad=await request('/api/eval/token',{...profile,allergens:Array(200).fill('peanut')});assert.equal(bad.status,400);
 assert.equal(bad.data.error,'INVALID_PROFILE');
 }finally{f.cleanup()}
});
test('Expired evaluator sessions and their dialogue are reclaimed, registered accounts remain',async()=>{
 const f=fixture();try{
 const req=async(...args)=>{const r=await post(f.DB,...args);return {status:r.status,data:await r.json()}};
 const guest=(await req('/api/eval/token',profile)).data.token;
 const registered=(await req('/api/signup',{email:'retained@example.test',password:'example-password-only',profile})).data.token;
 await req('/api/chat',{text:'spicy under 300'},guest);
 const original=JSON.parse(f.read());assert.equal(original.commerce.users.length,2);assert.equal(original.dialogue.length,1);
 f.expireAll();
 assert.equal((await req('/api/cart',{},guest)).status,401);
 assert.equal((await req('/api/cart',{},registered)).status,401);
 const after=JSON.parse(f.read());assert.equal(after.commerce.users.length,1);assert.equal(after.commerce.sessions.length,0);assert.equal(after.dialogue.length,0);
 const login=await req('/api/login',{email:'retained@example.test',password:'example-password-only'});assert.equal(login.status,200);
 assert.ok(registered);
 }finally{f.cleanup()}
});
test('Worker rejects oversized streamed MCP body and hides database error details',async()=>{
 const f=fixture();try{
 const t=(await (await post(f.DB,'/api/eval/token',profile)).json()).token;
 const bytes=new TextEncoder().encode('x'.repeat(17000)),body=new ReadableStream({start(c){c.enqueue(bytes);c.close()}});
 const request=new Request('http://localhost/mcp',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body,duplex:'half'});
 assert.equal((await worker.fetch(request,{DB:f.DB})).status,413);
 const fail=await worker.fetch(new Request('http://localhost/api/cart',{method:'POST',headers:{Authorization:'Bearer '+t},body:'{}'}),{DB:{prepare(){throw Error('D1_ERROR: sensitive_sql_internal')}}});
 assert.equal(fail.status,503);assert.deepEqual(await fail.json(),{error:'UNAVAILABLE'});
 }finally{f.cleanup()}
});
test('Parallel distinct owners can create accounts and update carts without global CAS conflicts',async()=>{
 const f=fixture();try{
 const req=async(...args)=>{const r=await post(f.DB,...args);return {status:r.status,data:await r.json()}};
 const [a,b]=await Promise.all([req('/api/eval/token',profile),req('/api/eval/token',profile)]);
 assert.equal(a.status,200);assert.equal(b.status,200);
 const menu=(await req('/api/search',{},a.data.token)).data;
 const dish=menu[0];assert.ok(dish);
 const results=await Promise.all([req('/api/cart/add',{dish_id:dish.id},a.data.token),req('/api/cart/add',{dish_id:dish.id},b.data.token)]);
 assert.deepEqual(results.map(x=>x.status),[200,200]);
 }finally{f.cleanup()}
});
test('Concurrent duplicate signup has exactly one owner and token index; owner rows contain only one profile',async()=>{
 const f=fixture();try{
 const signup={email:'duplicate@example.test',password:'example-password-only',profile};
 const results=await Promise.all([post(f.DB,'/api/signup',signup),post(f.DB,'/api/signup',signup)]);
 assert.deepEqual(results.map(x=>x.status).sort(),[200,400]);
 const token=(await results.find(x=>x.status===200).json()).token;
 const guest=await post(f.DB,'/api/eval/token',{...profile,city:'Delhi'});assert.equal(guest.status,200);
 const state=JSON.parse(f.read());assert.equal(state.commerce.users.length,2);assert.equal(state.commerce.accounts.length,1);assert.equal(state.commerce.sessions.length,2);
 const count=await f.DB.prepare('SELECT COUNT(*) AS n FROM token_index').first();assert.equal(count.n,2);
 const countOwners=await f.DB.prepare("SELECT COUNT(*) AS n FROM owner_state WHERE json_array_length(json_extract(payload,'$.commerce.users'))=1").first();assert.equal(countOwners.n,2);
 assert.equal((await post(f.DB,'/api/logout',{},token)).status,200);
 assert.equal((await f.DB.prepare('SELECT COUNT(*) AS n FROM token_index').first()).n,1);
 assert.equal((await post(f.DB,'/api/cart',{},token)).status,401);
 }finally{f.cleanup()}
});
test('Repeated source-throttled login attempts do not consume global login quota',async()=>{
 const f=fixture();try{
 for(let i=0;i<15;i++)await post(f.DB,'/api/login',{email:'unknown@example.test',password:'wrong-password'});
 const row=await f.DB.prepare("SELECT count FROM rate_limits WHERE bucket='login:global'").first();
 assert.equal(row.count,8);
 }finally{f.cleanup()}
});
test('Worker password records use explicit OWASP-strength KDF metadata, never plaintext',async()=>{
 const f=fixture();try{
 const r=await post(f.DB,'/api/signup',{email:'strong@example.test',password:'example-password-only',profile});assert.equal(r.status,200);
 const record=JSON.parse(f.read()).commerce.accounts[0][1];
 assert.equal(record.algorithm,'pbkdf2-sha256');assert.equal(record.iterations,600000);assert.equal(record.salt.length,32);assert.equal(record.digest.length,64);
 assert.equal((await post(f.DB,'/api/login',{email:'strong@example.test',password:'wrong-password'})).status,401);
 assert.equal((await post(f.DB,'/api/login',{email:'strong@example.test',password:'example-password-only'})).status,200);
 }finally{f.cleanup()}
});
test('Mock Workers AI binding respects persisted per-day reservation; no calls after quota',async()=>{
 const f=fixture();try{
 const t=(await (await post(f.DB,'/api/eval/token',profile)).json()).token;
 let calls=0;const AI={run:async()=>{calls++;return {choices:[{message:{tool_calls:[{function:{name:'clarify_request',arguments:'{"question":"Which cuisine?"}'}}]}}]}}};
 const chat=async()=>{const r=await worker.fetch(new Request('http://localhost/api/chat',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:'{"text":"something nice"}'}),{DB:f.DB,ENABLE_AI:'true',AI_MODEL:'@cf/google/gemma-4-26b-a4b-it',AI_DAILY_CALLS:'1',AI});return r.json()};
 assert.equal((await chat()).message,'Which cuisine?');f.restart();const second=await chat();assert.match(second.message,/unavailable/);assert.equal(calls,1);
 assert.equal((await f.DB.prepare('SELECT count FROM model_quota WHERE id=1').first()).count,1);
 }finally{f.cleanup()}
});
