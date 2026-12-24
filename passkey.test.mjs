import test from 'node:test';import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
import passkey from './passkey-worker.mjs';
const origin='http://localhost',profile={city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500,address:'Synthetic'};
function fixture(){const sql=new DatabaseSync(':memory:');for(const f of ['0001_state.sql','0002_rate.sql','0003_owners.sql','0004_model_quota.sql','0005_passkeys.sql'])sql.exec(readFileSync(new URL('./migrations/'+f,import.meta.url),'utf8'));const DB={prepare(q){const s=sql.prepare(q);let args=[];return{bind(...v){args=v;return this},async first(){return s.get(...args)},runSync(){return{meta:{changes:Number(s.run(...args).changes)}}},async run(){return this.runSync()}}},async batch(st){sql.exec('BEGIN');try{const r=st.map(s=>s.runSync());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};return {DB,sql}}
const post=(DB,path,body,env={})=>passkey.fetch(new Request(origin+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),{DB,AUTH_ORIGIN:origin,...env});
test('Passkey mode disables legacy password routes and requires explicit RP origin',async()=>{const {DB}=fixture();assert.equal((await post(DB,'/api/signup',{email:'a@example.test',password:'example-password-only',profile})).status,404);const missing=await post(DB,'/api/passkey/register/start',{email:'a@example.test',profile},{AUTH_ORIGIN:undefined});assert.notEqual(missing.status,200)});
test('Passkey registration options single-use challenge; invalid response rejected and replay denied',async()=>{const {DB,sql}=fixture();const start=await post(DB,'/api/passkey/register/start',{email:'a@example.test',profile});assert.equal(start.status,200);const b=await start.json();assert.equal(b.options.rp.id,'localhost');assert.equal(b.options.authenticatorSelection.userVerification,'required');assert.ok(b.challenge_id);
 const finish={challenge_id:b.challenge_id,response:{id:'malformed'}};assert.notEqual((await post(DB,'/api/passkey/register/finish',finish)).status,200);assert.notEqual((await post(DB,'/api/passkey/register/finish',finish)).status,200);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM owner_state').get().n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM passkey_challenge').get().n,0);
});
import {authenticator,enc} from './passkey-fixture.mjs';
test('Real library verifies synthetic ECDSA WebAuthn registration and assertion, rejects tamper/origin/replay',async()=>{
 const {DB,sql}=fixture(),auth=authenticator(),email='synthetic@example.test';
 const r=await (await post(DB,'/api/passkey/register/start',{email,profile})).json();
 const signup=await post(DB,'/api/passkey/register/finish',{challenge_id:r.challenge_id,response:auth.register(r.options)});
 assert.equal(signup.status,200,await signup.clone().text());const {token}=await signup.json();assert.ok(token);
 assert.equal((await post(DB,'/api/passkey/register/finish',{challenge_id:r.challenge_id,response:auth.register(r.options)})).status,401);
 const login=await (await post(DB,'/api/passkey/login/start',{email})).json();
 const assertion=auth.assertion(login.options);
 const signed=await post(DB,'/api/passkey/login/finish',{challenge_id:login.challenge_id,response:assertion});assert.equal(signed.status,200,await signed.clone().text());assert.ok((await signed.json()).token);
 assert.equal((await post(DB,'/api/passkey/login/finish',{challenge_id:login.challenge_id,response:assertion})).status,401);
 const wrong=await (await post(DB,'/api/passkey/login/start',{email})).json();
 const wrongOrigin=await post(DB,'/api/passkey/login/finish',{challenge_id:wrong.challenge_id,response:auth.assertion(wrong.options,2,'https://evil.example')});assert.equal(wrongOrigin.status,401);
 const next=await (await post(DB,'/api/passkey/login/start',{email})).json();
 const malformed=auth.assertion(next.options,2);malformed.response.signature=enc(Buffer.alloc(64));assert.equal((await post(DB,'/api/passkey/login/finish',{challenge_id:next.challenge_id,response:malformed})).status,401);
 const row=sql.prepare('SELECT payload FROM owner_state WHERE account_email=?').get(email);assert.ok(row);const data=JSON.parse(row.payload);assert.equal(data.commerce.accounts[0][1].algorithm,'webauthn-es256');assert.ok(!row.payload.includes(token));assert.ok(!row.payload.includes('privateKey'));
});
test('Synthetic authenticator supports exact HTTPS reviewer hostname',async()=>{
 const {DB}=fixture(),host='https://reviewer.example.test',email='reviewer-fixture@example.test',auth=authenticator(host);
 const p=(path,body)=>passkey.fetch(new Request(host+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),{DB,AUTH_ORIGIN:host});
 const reg=await (await p('/api/passkey/register/start',{email,profile})).json();
 assert.equal(reg.options.rp.id,'reviewer.example.test');
 assert.equal((await p('/api/passkey/register/finish',{challenge_id:reg.challenge_id,response:auth.register(reg.options)})).status,200);
 const log=await (await p('/api/passkey/login/start',{email})).json();
 assert.equal((await p('/api/passkey/login/finish',{challenge_id:log.challenge_id,response:auth.assertion(log.options)})).status,200)
});
test('Signup validation rejects misspelled allergen without a challenge; limits still apply',async()=>{
 const {DB,sql}=fixture();
 const invalid={email:'typo@example.test',profile:{...profile,allergens:['sesamee']}};
 const r=await post(DB,'/api/passkey/register/start',invalid);assert.equal(r.status,400);assert.equal((await r.json()).error,'INVALID_PROFILE');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM passkey_challenge').get().n,0);
 for(let i=0;i<7;i++)assert.equal((await post(DB,'/api/passkey/register/start',invalid)).status,400);
 const blocked=await post(DB,'/api/passkey/register/start',invalid);assert.equal(blocked.status,429);assert.equal(blocked.headers.get('Retry-After'),'60');
});

test('Gmail-shaped address and common dairy misspelling work with exact HTTPS passkey auth',async()=>{
 const {DB}=fixture(),email='example+synthetic@gmail.com',pk=authenticator();
 const begin=await post(DB,'/api/passkey/register/start',{email,profile:{...profile,allergens:['Peanut','diary']}});
 assert.equal(begin.status,200);const data=await begin.json();
 const signed=await post(DB,'/api/passkey/register/finish',{challenge_id:data.challenge_id,response:pk.register(data.options)});
 assert.equal(signed.status,200);const start=await post(DB,'/api/passkey/login/start',{email});const login=await start.json();
 assert.equal((await post(DB,'/api/passkey/login/finish',{challenge_id:login.challenge_id,response:pk.assertion(login.options)})).status,200);
});
