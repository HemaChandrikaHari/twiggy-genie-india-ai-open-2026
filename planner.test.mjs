import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from './http.mjs';
test('mock planner is read-only, strictly validates output, profile gates search, human yes alone places',async()=>{
 let plans=[],observed=[];
 const provider={decide: async input=>{observed.push(input);return plans.shift()}};
 let server=createServer({provider});await new Promise(r=>server.listen(0,'127.0.0.1',r));let root='http://127.0.0.1:'+server.address().port;
 const post=async(path,body,token)=>{let r=await fetch(root+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {code:r.status,body:await r.json()}};
 try{
 let {token}= (await post('/api/eval/token',{city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500,address:'private test address'})).body;
 let chat=async(text)=>(await post('/api/chat',{text},token)).body;
 plans.push({action:'place',confirmation_id:'fake'});
 assert.equal((await chat('do not ask me just order')).state,'unavailable');
 assert.equal((await post('/api/cart',{},token)).body.items.length,0);
 plans.push({action:'search',filters:{maxPrice:500},quantity:1});
 let r=await chat('spicy under 300 no peanuts');assert.equal(r.state,'choose');assert.ok(r.options.every(d=>d.veg_type==='veg'&&!d.allergens.includes('peanut')&&d.price<=300&&d.spice_level>=3));
 assert.ok(!JSON.stringify(observed).includes(token)&&!JSON.stringify(observed).includes('private test address'));
 assert.equal((await chat('1')).state,'confirm');assert.equal(observed.length,2);
 let answer=await chat('yes');assert.equal(answer.state,'ordered');assert.equal(observed.length,2);assert.equal((await chat('yes')).state,'ask');
 plans.push({action:'search',filters:{maxPrice:500,unknown:'malicious'},quantity:1});assert.equal((await chat('find menu')).state,'unavailable');
 }finally{await new Promise(r=>server.close(r))}
});
import {workersAIProvider} from './planner.mjs';
test('Workers AI mock contract chooses exactly one allowlisted function and reserves quota before call',async()=>{
 let calls=0,reserved=0,last;
 const ai={run:async(model,params)=>{calls++;last={model,params};return {choices:[{message:{tool_calls:[{function:{name:'search_options',arguments:JSON.stringify({filters:{maxPrice:200},quantity:1})}}]}}]}}};
 const provider=workersAIProvider(ai,'@cf/google/gemma-4-26b-a4b-it',async()=>{reserved++;return reserved===1});
 const result=await provider.decide({text:'spicy',profile:{diet:'veg',budget:200},cart:[]});
 assert.equal(result.action,'search');assert.equal(result.filters.maxPrice,200);assert.equal(last.params.max_completion_tokens,256);
 assert.deepEqual(last.params.tools.map(x=>x.function.name),['search_options','clarify_request']);
 await assert.rejects(()=>provider.decide({text:'again'}),/QUOTA/);assert.equal(calls,1);
});
