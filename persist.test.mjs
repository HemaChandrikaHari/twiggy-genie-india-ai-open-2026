import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from './http.mjs';
test('signup/login and cart/order ownership survive server restart without storing plaintext password or bearer token',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'twiggy-state-')),stateFile=join(dir,'state.json'),profile={city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500},email='test@example.invalid',password='synthetic-password-42';let s,root;
 const start=async()=>{s=createServer({stateFile});await new Promise((r,j)=>{s.on('error',j);s.listen(0,'127.0.0.1',r)});root='http://127.0.0.1:'+s.address().port};
 const close=async()=>{if(s){await new Promise(r=>s.close(r));s=null}};
 const post=async(path,body,token)=>{let r=await fetch(root+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {code:r.status,body:await r.json()}};
 try{await start();let signup=await post('/api/signup',{email,password,profile});assert.equal(signup.code,200);let token=signup.body.token;assert.ok(token);assert.equal((await post('/api/signup',{email,password,profile})).code,400);let rows=(await post('/api/search',{maxPrice:300},token)).body;assert.ok(rows.length);
 assert.equal((await post('/api/cart/add',{dish_id:rows[0].id,quantity:1},token)).code,200);
 await close();assert.ok(!readFileSync(stateFile,'utf8').includes(password));assert.ok(!readFileSync(stateFile,'utf8').includes(token));
 await start();assert.equal((await post('/api/login',{email,password:'wrong'})).code,401);let login=await post('/api/login',{email,password});assert.equal(login.code,200);let second=login.body.token;assert.notEqual(second,token);assert.equal((await post('/api/cart',{},second)).body.items.length,1);
 let p=(await post('/api/preview',{},second)).body;let o=(await post('/api/place',{confirmation_id:p.confirmation_id},second)).body;assert.equal(o.status,'PLACED');
 await close();await start();assert.equal((await post('/api/track',{order_id:o.id},token)).body.status,'PLACED');assert.equal((await post('/api/place',{confirmation_id:p.confirmation_id},second)).code,400);
 let stranger=(await post('/api/eval/token',profile)).body.token;assert.equal((await post('/api/track',{order_id:o.id},stranger)).code,404);
 }finally{await close();rmSync(dir,{recursive:true,force:true})}
});
