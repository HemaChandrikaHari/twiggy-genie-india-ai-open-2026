import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import app from './reviewer-worker.mjs';
const origin='https://review.example.test',env={PUBLIC_DEMO_ENABLED:'reviewer-approved',AUTH_ORIGIN:origin,ENABLE_AI:'false'};
async function fixture(){
 const html=await (await app.fetch(new Request(origin),env)).text();
 const script=await (await app.fetch(new Request(origin+'/app.js'),env)).text();
 const ids=new Map(),el=id=>{if(!ids.has(id))ids.set(id,{value:'',textContent:'',hidden:false,replaceChildren(){}});return ids.get(id)};
 for(const [id,value] of Object.entries({'signup-email':'demo@example.test',city:'Bengaluru',address:'Demo street',diet:'veg',budget:'500',allergens:'Peanut,sesamee'}))el(id).value=value;
 let requests=[];
 const context={document:{getElementById:el,querySelectorAll:()=>[]},sessionStorage:{getItem(){return null}},window:{PublicKeyCredential:{parseCreationOptionsFromJSON(){},parseRequestOptionsFromJSON(){}}},fetch:async(path,init)=>{requests.push({path,body:JSON.parse(init.body)});return new Response(JSON.stringify({error:'RATE_LIMIT'}),{status:429,headers:{'Content-Type':'application/json','Retry-After':'60'}})}};
 vm.runInNewContext(script,context);
 const settle=()=>new Promise(r=>setImmediate(r));await settle();
 const submit=async()=>{el('signup').onsubmit({preventDefault(){}});await settle();await settle()};
 return {html,el,requests,submit};
}
test('Unknown allergen typo is explained before any signup request',async()=>{
 const f=await fixture();await f.submit();
 assert.equal(f.requests.length,0);assert.match(f.el('status').textContent,/unrecognized allergen/i);assert.match(f.el('status').textContent,/dairy/i);
});
test('Rate limit explains cooldown and does not send repeat signup requests',async()=>{
 const f=await fixture();f.el('allergens').value='Peanuts,dairy';await f.submit();
 assert.equal(f.requests.length,1);assert.match(f.el('status').textContent,/60 seconds/i);
 await f.submit();assert.equal(f.requests.length,1);assert.match(f.el('status').textContent,/wait/i);
});
test('Reviewer input uses fictional examples instead of saved personal autofill',async()=>{
 const f=await fixture();assert.match(f.html,/id="signup-email"[^>]*autocomplete="off"[^>]*placeholder="demo@example.test"/);assert.match(f.html,/id="address"[^>]*autocomplete="off"[^>]*placeholder="Demo Street, Bengaluru"/);
});

test('A known dairy typo is normalized visibly and a real-format Gmail identifier is preserved',async()=>{
 const f=await fixture();f.el('signup-email').value='reviewer.example+test@gmail.com';f.el('allergens').value='Peanut,diary';await f.submit();
 assert.equal(f.requests.length,1);assert.equal(f.requests[0].body.email,'reviewer.example+test@gmail.com');
 assert.deepEqual(f.requests[0].body.profile.allergens,['peanut','dairy']);assert.equal(f.el('allergens').value,'peanut, dairy');
});
