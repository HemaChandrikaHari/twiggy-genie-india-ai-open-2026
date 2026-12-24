import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from './http.mjs';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFileSync} from 'node:fs';
import {Commerce} from './core.mjs';
const read=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));
const profile={city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:1000};
async function withServer(opts,fn){
 const s=createServer(opts);await new Promise(r=>s.listen(0,'127.0.0.1',r));let root='http://127.0.0.1:'+s.address().port;
 const post=async(path,body,token)=>{let r=await fetch(root+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:r.status,body:await r.json()}};
 const {token}=(await post('/api/eval/token',profile)).body;try{await fn({root,token,post})}finally{await new Promise(r=>s.close(r))}
}
for(const mode of ['baseline','provider'])test(mode+' blocks existing cart over request cap; direct REST and MCP cannot bypass',async()=>{
 let opts=mode==='provider'?{provider:{decide:async()=>({action:'search',filters:{maxPrice:500},quantity:1})}}:{};
 await withServer(opts,async({root,token,post})=>{
 const rows=(await post('/api/search',{},token)).body;
 const old=rows.find(d=>d.price>300&&d.price<500);assert.ok(old);
 await post('/api/cart/add',{dish_id:old.id,quantity:1},token);
 const pre=(await post('/api/preview',{},token)).body;
 const response=(await post('/api/chat',{text:'something spicy under 300'},token)).body;
 assert.equal(response.state,'ask');assert.match(response.message,/cart|budget|cap|total/i);
 assert.equal((await post('/api/cart',{},token)).body.items.length,1);
 assert.equal((await post('/api/preview',{},token)).status,400);
 assert.equal((await post('/api/place',{confirmation_id:pre.confirmation_id},token)).status,400);
 const cheap=rows.find(d=>d.price<300);
 assert.equal((await post('/api/cart/add',{dish_id:cheap.id,quantity:1},token)).status,400);
 const c=new Client({name:'intent-regression',version:'1'});try{
 await c.connect(new StreamableHTTPClientTransport(new URL(root+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+token}}}));
 assert.equal((await c.callTool({name:'preview_order',arguments:{}})).isError,true);
 assert.equal((await c.callTool({name:'add_to_cart',arguments:{dish_id:cheap.id,quantity:1}})).isError,true);
 }finally{await c.close()}
 });
});
test('direct active intent rejects quantity edits and incompatible old line; removing items stays possible',()=>{
 const app=new Commerce(read('restaurants'),read('dishes'));const token=app.createUser(profile);const rows=app.search(token,{}),x=rows.find(d=>d.price>150&&d.price<300&&d.allergens.includes('dairy')),y=rows.find(d=>d.price<300&&!d.allergens.includes('dairy'));assert.ok(x&&y);
 app.add(token,x.id,1);assert.throws(()=>app.setIntent(token,{cap:300,excludeAllergens:['dairy']}),/INTENT_ALLERGEN/);assert.throws(()=>app.preview(token),/INTENT_ALLERGEN/);
 app.add(token,x.id,0);app.add(token,y.id,1);assert.throws(()=>app.add(token,y.id,100),/INTENT_BUDGET|BUDGET/);let p=app.preview(token);assert.ok(p.cart.total<=300);assert.equal(app.place(token,p.confirmation_id).status,'PLACED')
});
test('MCP search budget cap applies to total, not just each dish',async()=>withServer({},async({root,token,post})=>{
 const c=new Client({name:'cap-test',version:'1'});try{await c.connect(new StreamableHTTPClientTransport(new URL(root+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+token}}}));
 const res=await c.callTool({name:'search_restaurants',arguments:{max_price:300}});let rows=JSON.parse(res.content[0].text).dishes;let x=rows.find(d=>d.price>150);assert.ok(x);
 assert.equal((await c.callTool({name:'add_to_cart',arguments:{dish_id:x.id,quantity:2}})).isError,true);
 assert.equal((await post('/api/cart/add',{dish_id:x.id,quantity:2},token)).status,400);
 }finally{await c.close()}
}));
for(const mode of ['baseline','provider'])test(mode+' quantity edit cannot raise aggregate cart above confirmed intent cap',async()=>{
 const provider={decide:async()=>({action:'search',filters:{maxPrice:300},quantity:1})};
 await withServer(mode==='provider'?{provider}:{},async({token,post})=>{
  let r=(await post('/api/chat',{text:'spicy under 300'},token)).body;assert.equal(r.state,'choose');
  let index=r.options.findIndex(d=>d.price>100);assert.ok(index>=0);
  let p=(await post('/api/chat',{text:String(index+1)},token)).body;assert.equal(p.state,'confirm');
  const before=(await post('/api/cart',{},token)).body;assert.ok(before.total<=300);
  let reject=(await post('/api/chat',{text:'make it 100'},token)).body;assert.notEqual(reject.state,'ordered');
  assert.deepEqual((await post('/api/cart',{},token)).body,before);
  const order=(await post('/api/chat',{text:'yes'},token)).body;assert.equal(order.state,'ordered');assert.ok(order.order.total<=300);
 });
});
