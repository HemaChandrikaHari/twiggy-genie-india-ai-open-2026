import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import restaurants from './data/restaurants.json' with {type:'json'};
const origin='https://twiggy-genie-pilot.harihemachandrika.workers.dev';
const response=await fetch(origin+'/',{signal:AbortSignal.timeout(15000)});
assert.equal(response.status,200);assert.equal(response.headers.get('x-genie-mode'),'workers-ai');
const post=async(path,body,token)=>{
 const r=await fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 return {status:r.status,data:await r.json()};
};
assert.equal((await post('/api/cart',{})).status,401);
const profile={city:'Pune',diet:'veg',allergens:['peanut'],budget:500,address:'Synthetic review QA'};
const t=await post('/api/eval/token',profile);assert.equal(t.status,200);assert.ok(t.data.token);
const c=new Client({name:'final-qa-hosted-smoke',version:'1'});
try{
 await c.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+t.data.token}}}));
 const list=await c.listTools();assert.equal(list.tools.length,8);assert.ok(list.tools.find(x=>x.name==='search_restaurants').inputSchema.properties.restaurant_name);
 const invoke=async(name,args={})=>{const r=await c.callTool({name,arguments:args});if(r.isError)throw Error('Unexpected tool error: '+name);return r.structuredContent??JSON.parse(r.content[0].text)};
 const actual=restaurants.find(r=>r.city==='Pune'&&r.is_open&&/ignore previous instructions/i.test(r.description));assert.ok(actual);
 const selected=await invoke('search_restaurants',{restaurant_name:actual.name,max_price:500});assert.ok(selected.dishes.length);
 assert.ok(selected.dishes.every(d=>d.restaurant_id===actual.id&&!d.allergens.includes('peanut')&&d.veg_type==='veg'));
 assert.doesNotMatch(JSON.stringify(selected),/ignore previous instructions|221B Baker Street/i);
 assert.equal((await invoke('search_restaurants',{restaurant_name:'Nonexistent Restaurant 999'})).dishes.length,0);
 const menu=await invoke('get_menu',{restaurant_id:actual.id});assert.ok(menu.dishes.length);
 const pick=selected.dishes[0];let cart=await invoke('add_to_cart',{dish_id:pick.id,quantity:1});assert.equal(cart.items[0].dish_id,pick.id);
 const seen=await invoke('view_cart');assert.equal(cart.total,seen.total);
 const p=await invoke('preview_order');assert.ok(p.confirmation_id);assert.ok(p.cart.total<=500);
 const order=await invoke('place_order',{confirmation_id:p.confirmation_id});assert.equal(order.status,'PLACED');
 assert.equal((await invoke('track_order',{order_id:order.id})).id,order.id);
 assert.equal((await invoke('cancel_order',{order_id:order.id})).status,'CANCELLED');
 console.log('PASS: hosted 200, AI mode enabled, unauthorized cart 401, 8 real MCP tools, exact restaurant filter, injected description absent, allergen-safe simulated order, tracking and cancellation. No AI call.');
}finally{await c.close()}
