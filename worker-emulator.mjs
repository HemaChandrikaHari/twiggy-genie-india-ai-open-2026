// Local-only smoke script against an already-running Wrangler emulator. Never calls a remote URL.
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root='http://127.0.0.1:8799';
const profile={city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500};
const post=async(path,b={},token)=>{const r=await fetch(root+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(b)});return {status:r.status,data:await r.json()}};
const a=(await post('/api/eval/token',profile)).data.token,b=(await post('/api/eval/token',profile)).data.token;
assert.ok(a&&b);
const c=new Client({name:'local-worker-verifier',version:'1'});
await c.connect(new StreamableHTTPClientTransport(new URL(root+'/mcp'),{requestInit:{headers:{Authorization:'Bearer '+a}}}));
try{
 assert.equal((await c.listTools()).tools.length,8);
 const r=await c.callTool({name:'search_restaurants',arguments:{max_price:300}});
 assert.ok(!r.isError,JSON.stringify(r));
 const dish=r.structuredContent.dishes[0];
 assert.ok(dish);
 assert.equal((await post('/api/cart/add',{dish_id:dish.id,quantity:1},a)).status,200);
 assert.equal((await post('/api/cart',{},b)).data.items.length,0);
 const p=(await post('/api/preview',{},a)).data;
 assert.ok(p.confirmation_id);
 const input={confirmation_id:p.confirmation_id};
 assert.notEqual((await post('/api/place',input,b)).status,200);
 const outcomes=await Promise.all([post('/api/place',input,a),post('/api/place',input,a)]);
 assert.equal(outcomes.filter(x=>x.status===200).length,1);
 assert.notEqual((await post('/api/place',input,a)).status,200);
 const email='test-'+crypto.randomUUID()+'@example.test';
 const signed=await post('/api/signup',{email,password:'example-password-only',profile});
 assert.equal(signed.status,200,JSON.stringify(signed));
 assert.equal((await post('/api/login',{email,password:'example-password-only'})).status,200);
 console.log('Local workerd smoke: 8 MCP tools, REST shared cart, owner isolation, concurrent single-use confirmation, signup/login passed');
}finally{await c.close()}
