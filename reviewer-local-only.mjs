// Actual local workerd/D1 with cryptographically valid synthetic authenticator. No cloud account.
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import assert from 'node:assert/strict';
import {authenticator} from './passkey-fixture.mjs';
const origin='http://localhost',key='synthetic_test_key_not_a_remote_secret_123456789';
const bundle=await build({entryPoints:['reviewer-worker.mjs'],bundle:true,platform:'node',format:'esm',write:false,target:'es2022'});
const dir=mkdtempSync(join(tmpdir(),'twiggy-passkey-'));const config={modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-01-01',compatibilityFlags:['nodejs_compat'],d1Databases:{DB:'passkey-local'},resourcePersistencePath:dir,telemetry:{enabled:false},bindings:{ENABLE_AI:'false',AUTH_ORIGIN:origin,PUBLIC_DEMO_ENABLED:'reviewer-approved'},host:'127.0.0.1'};
let mf=new Miniflare(convertV4MiniflareOptions(config));
try{
 const db=await mf.getD1Database('DB');for(const name of ['0001_state.sql','0002_rate.sql','0003_owners.sql','0004_model_quota.sql','0005_passkeys.sql'])await db.exec(readFileSync('migrations/'+name,'utf8').replace(/\n/g,' '));
 const post=async(path,b={},token)=>{const t=performance.now();const r=await mf.dispatchFetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(b)});return {status:r.status,data:await r.json(),wall_ms:performance.now()-t}};
 const pk=authenticator(),email='workerd@example.test',profile={city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500,address:'Synthetic'};
 const begin=await post('/api/passkey/register/start',{email,profile});assert.equal(begin.status,200,JSON.stringify(begin));
 const finish=await post('/api/passkey/register/finish',{challenge_id:begin.data.challenge_id,response:pk.register(begin.data.options)});assert.equal(finish.status,200,JSON.stringify(finish));assert.ok(finish.data.token);
 assert.equal((await post('/api/cart',{},finish.data.token)).status,200);
 await mf.dispose();mf=new Miniflare(convertV4MiniflareOptions(config));
 const login=await post('/api/passkey/login/start',{email});const proof=pk.assertion(login.data.options);
 const signed=await post('/api/passkey/login/finish',{challenge_id:login.data.challenge_id,response:proof});assert.equal(signed.status,200,JSON.stringify(signed));
 assert.equal((await post('/api/passkey/login/finish',{challenge_id:login.data.challenge_id,response:proof})).status,401);
 assert.equal((await post('/api/profile',{},signed.data.token)).data.city,profile.city);
 const evalToken=await post('/api/eval/token',profile);assert.equal(evalToken.status,200);
 const mcp=await mf.dispatchFetch(origin+'/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+evalToken.data.token},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});assert.equal(mcp.status,200);assert.equal((await mcp.json()).result.tools.length,8);
 assert.equal((await post('/api/signup',{email,profile,password:'example-password-only'})).status,404);
 const page=await mf.dispatchFetch(origin+'/');assert.equal(page.status,200);const html=await page.text();assert.match(html,/Create account with passkey/);assert.match(html,/Delivery address/);assert.doesNotMatch(html,/signup-password/);const js=await mf.dispatchFetch(origin+'/app.js');assert.equal(js.status,200);assert.match(await js.text(),/navigator.credentials.create/);const denied=await post('/api/cart',{});assert.equal(denied.status,401);
 console.log(JSON.stringify({passkey_registration_wall_ms:finish.wall_ms,passkey_login_wall_ms:signed.wall_ms,context:'Local workerd wall time, not hosted billable CPU'}));
 console.log('PASS: local reviewer-facing candidate (no production deployment) actual D1 passkey registration/login across restart, replay rejection, profile, eval bearer and 8 MCP tools, password route disabled');
}finally{await mf.dispose();rmSync(dir,{recursive:true,force:true})}
