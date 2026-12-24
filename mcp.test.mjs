import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {createServer} from './http.mjs';
test('actual SDK client enumerates eight tools and orders only with owner confirmation',async()=>{
 let srv=createServer(); await new Promise((r,j)=>{srv.on('error',j);srv.listen(0,'127.0.0.1',r)});
 let root='http://127.0.0.1:'+srv.address().port;
 const profile={city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500};
 let clients=[];
 async function init(){let r=await fetch(root+'/api/eval/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(profile)}),{token}=await r.json();let c=new Client({name:'local-verifier',version:'1'});clients.push(c);await c.connect(new StreamableHTTPClientTransport(new URL(root+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+token}}}));return c}
 try{let a=await init(),b=await init(),l=await a.listTools();assert.deepEqual(l.tools.map(t=>t.name).sort(),['add_to_cart','cancel_order','get_menu','place_order','preview_order','search_restaurants','track_order','view_cart'].sort());
 const call=async(c,name,args={})=>{let r=await c.callTool({name,arguments:args});return {error:r.isError??false,data:JSON.parse(r.content[0].text)}};
 let {data:rows}=await call(a,'search_restaurants',{max_price:300,max_eta:40});assert.ok(rows.dishes.length);
 let dish=rows.dishes[0];assert.equal((await call(a,'add_to_cart',{dish_id:dish.id,quantity:1})).error,false);
 assert.equal((await call(b,'view_cart')).data.items.length,0);
 let {data:p}=await call(a,'preview_order');assert.ok(p.confirmation_id);
 assert.equal((await call(b,'place_order',{confirmation_id:p.confirmation_id})).error,true);
 assert.equal((await call(a,'place_order',{confirmation_id:p.confirmation_id})).data.status,'PLACED');
 assert.equal((await call(a,'place_order',{confirmation_id:p.confirmation_id})).error,true);
 }finally{await Promise.all(clients.map(c=>c.close()));await new Promise(r=>srv.close(r))}
});
