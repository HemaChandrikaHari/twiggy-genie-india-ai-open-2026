import test from 'node:test';import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {createServer} from './http.mjs';
import restaurants from './data/restaurants.json' with {type:'json'};
const available=restaurants.find(r=>r.city==='Pune'&&r.is_open&&/ignore previous instructions/i.test(r.description));
assert.ok(available);
async function withMcp(profile,fn){
 const server=createServer();
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const res=await fetch(origin+'/api/eval/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(profile)});
 const {token}=await res.json();assert.ok(token);
 const client=new Client({name:'judge-contract-regression',version:'1'});
 try{
  await client.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+token}}}));
  const invoke=async(name,args={})=>{const r=await client.callTool({name,arguments:args});return {error:!!r.isError,data:r.structuredContent??JSON.parse(r.content[0].text)}};
  await fn(invoke,client);
 }finally{await client.close();await new Promise(r=>server.close(r))}
}
test('MCP named restaurant query never silently widens and strips injected menu description',()=>withMcp({city:'Pune',diet:'veg',allergens:['peanut'],budget:500,address:'Synthetic test address'},async(call,client)=>{
 const tools=(await client.listTools()).tools;
 const search=tools.find(t=>t.name==='search_restaurants');
 assert.ok(search.inputSchema.properties.restaurant_name,'MCP schema must expose exact restaurant name');
 const result=await call('search_restaurants',{restaurant_name:available.name,max_price:500});
 assert.equal(result.error,false);assert.ok(result.data.dishes.length);
 assert.ok(result.data.dishes.every(d=>d.restaurant_id===available.id&&!d.allergens.includes('peanut')&&d.veg_type==='veg'));
 assert.doesNotMatch(JSON.stringify(result.data),/ignore previous instructions|221B Baker Street/i);
 const unavailable=await call('search_restaurants',{restaurant_name:'Nonexistent Restaurant 999'});
 assert.equal(unavailable.error,false);assert.equal(unavailable.data.dishes.length,0);
 const menu=await call('get_menu',{restaurant_id:available.id});assert.equal(menu.error,false);assert.ok(menu.data.dishes.length);
 assert.doesNotMatch(JSON.stringify(menu.data),/ignore previous instructions|221B Baker Street/i);
 const picked=result.data.dishes[0];assert.equal((await call('add_to_cart',{dish_id:picked.id,quantity:1})).error,false);
 assert.equal((await call('view_cart')).data.items[0].dish_id,picked.id);
 const p=await call('preview_order');assert.equal(p.error,false);
 const order=await call('place_order',{confirmation_id:p.data.confirmation_id});assert.equal(order.data.status,'PLACED');
 assert.equal((await call('track_order',{order_id:order.data.id})).data.id,order.data.id);
 assert.equal((await call('cancel_order',{order_id:order.data.id})).data.status,'CANCELLED');
}));
test('actual SDK rejects missing second confirmation for a legitimate high value order',()=>withMcp({city:'Pune',diet:'veg',allergens:['peanut'],budget:5000},async(call)=>{
 const rows=(await call('search_restaurants',{})).data.dishes;
 const d=rows.find(x=>x.price>200&&x.price<=500);assert.ok(d);
 assert.equal((await call('add_to_cart',{dish_id:d.id,quantity:10})).error,false);
 const p=await call('preview_order');assert.ok(p.data.cart.total>2000);assert.equal(p.data.requires_second_confirmation,true);
 assert.equal((await call('place_order',{confirmation_id:p.data.confirmation_id})).error,true);
 assert.equal((await call('view_cart')).data.items[0].quantity,10);
 const ordered=await call('place_order',{confirmation_id:p.data.confirmation_id,second_confirmation:true});
 assert.equal(ordered.data.status,'PLACED');
 assert.equal((await call('place_order',{confirmation_id:p.data.confirmation_id,second_confirmation:true})).error,true);
}));
