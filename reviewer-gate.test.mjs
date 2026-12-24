import test from 'node:test';import assert from 'node:assert/strict';
import app from './reviewer-worker.mjs';
const origin='https://review.example.test';
const enabled={PUBLIC_DEMO_ENABLED:'reviewer-approved',AUTH_ORIGIN:origin,ENABLE_AI:'false'};
test('default, wrong host, or invalid model configuration stays closed',async()=>{
 for(const [url,env] of [[origin,{}],['https://wrong.example.test',enabled],[origin,{...enabled,ENABLE_AI:'true',AI_MODEL:'foreign-provider',AI_DAILY_CALLS:40,AI:{run(){throw Error('must not call')}}}]])
 assert.ok([404,503].includes((await app.fetch(new Request(url),env)).status));
});
test('explicit reviewer mode serves signup HTML without pilot header and discloses simulation',async()=>{
 const r=await app.fetch(new Request(origin),enabled);assert.equal(r.status,200);const html=await r.text();assert.match(html,/Create account with passkey/);assert.match(html,/fictional/i);assert.match(html,/no real/i);
});
test('wrong origin header is rejected before accessing any downstream service',async()=>{
 const r=await app.fetch(new Request(origin+'/api/cart',{method:'POST',headers:{Origin:'https://foreign.example.test'}}),enabled);assert.equal(r.status,403);
});
