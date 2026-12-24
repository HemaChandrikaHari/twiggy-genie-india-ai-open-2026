import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from './http.mjs';
test('actual HTTP entry point issues scoped eval token and protects cart',async()=>{
 const server=createServer(); await new Promise((resolve,reject)=>{server.on('error',reject);server.listen(0,'127.0.0.1',resolve)});
 try{
 let root='http://127.0.0.1:'+server.address().port;
 const rq=async(path,body,token)=>{let r=await fetch(root+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {code:r.status,body:await r.json()}};
 const p={city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500};
 assert.equal((await rq('/api/cart',{})).code,401);
 let a=(await rq('/api/eval/token',p)).body.token,b=(await rq('/api/eval/token',p)).body.token;assert.ok(a&&b&&a!==b);
 let rows=(await rq('/api/search',{maxPrice:300,maxEta:40},a)).body;assert.ok(rows.length);let dish=rows[0];
 assert.equal((await rq('/api/cart/add',{dish_id:dish.id,quantity:1},a)).code,200);
 assert.equal((await rq('/api/cart',{},b)).body.items.length,0);
 let confirmation=(await rq('/api/preview',{},a)).body.confirmation_id;
 assert.equal((await rq('/api/place',{confirmation_id:confirmation},b)).code,400);
 let order=await rq('/api/place',{confirmation_id:confirmation},a);assert.equal(order.body.status,'PLACED');
 assert.equal((await rq('/api/place',{confirmation_id:confirmation},a)).code,400);
 assert.equal((await rq('/api/track',{order_id:order.body.id},b)).code,404);
 }finally{await new Promise(resolve=>server.close(resolve))}
});
