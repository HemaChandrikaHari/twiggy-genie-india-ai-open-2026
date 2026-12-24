import test from 'node:test';import assert from 'node:assert/strict';
import {workersAIProvider,ProviderGenie} from './planner.mjs';
import {Commerce} from './core.mjs';
import restaurants from './data/restaurants.json' with {type:'json'};
import dishes from './data/dishes.json' with {type:'json'};
const MODEL='@cf/google/gemma-4-26b-a4b-it';
test('Gemma sends documented reason-off configuration and exact single function, sanitized telemetry',async()=>{
 let input,events=[];const p=workersAIProvider({run:async(m,x)=>{input=x;return {choices:[{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'search_options',arguments:'{"filters":{"maxPrice":300},"quantity":1}'}}]}}],usage:{prompt_tokens:100,completion_tokens:22}}}},MODEL,async()=>true,e=>events.push(e));
 assert.equal((await p.decide({text:'spicy under 300'})).action,'search');
 assert.deepEqual(input.chat_template_kwargs,{enable_thinking:false});assert.equal(input.max_completion_tokens,256);assert.equal(input.reasoning_effort,undefined);
 assert.equal(events[1].finish_reason,'tool_calls');assert.equal(events[1].tool_call_count,1);assert.ok(!JSON.stringify(events).includes('maxPrice'));
});
test('Gemma parse errors have sanitized reason/count and cannot masquerade as clarification',async()=>{
 for(const [name,calls,expected] of [
 ['none',[],'NO_TOOL_CALL'],
 ['multiple',[{function:{name:'clarify_request',arguments:'{"question":"What?"}'}},{function:{name:'clarify_request',arguments:'{"question":"Other?"}'}}],'MULTIPLE_TOOL_CALLS'],
 ['order',[{function:{name:'place_order',arguments:'{"secret":"hidden"}'}}],'UNKNOWN_TOOL'],
 ['bad',[{function:{name:'search_options',arguments:'not JSON raw secret'}}],'INVALID_ARGUMENTS'],
 ['schema',[{function:{name:'search_options',arguments:'{"filters":{"unknown":"secret"},"quantity":1}'}}],'INVALID_PLAN_SCHEMA']]){
  let events=[];const p=workersAIProvider({run:async()=>({choices:[{finish_reason:'length',message:{tool_calls:calls}}]})},MODEL,async()=>true,e=>events.push(e));
  const app=new Commerce(restaurants,dishes),token=app.createUser({city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500});
  const result=await new ProviderGenie(app,p).chat(token,'spicy under 300');
  assert.equal(result.state,'unavailable',name);assert.equal(result.model_status,'failed');assert.equal(events[1].finish_reason,'length');assert.equal(events[1].tool_call_count,calls.length);assert.equal(events[2].reason,expected);assert.ok(!JSON.stringify(events).includes('secret'));assert.equal(app.orders(token).orders.length,0);
 }
});
test('Legitimate model clarification is distinct from failed response; no implicit order',async()=>{
 const app=new Commerce(restaurants,dishes),token=app.createUser({city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500});
 const p=workersAIProvider({run:async()=>({choices:[{finish_reason:'tool_calls',message:{tool_calls:[{function:{name:'clarify_request',arguments:'{"question":"Which cuisine?"}'}}]}}]})},MODEL,async()=>true);
 const r=await new ProviderGenie(app,p).chat(token,'something nice');assert.equal(r.state,'ask');assert.equal(r.model_status,'clarified');assert.equal(r.message,'Which cuisine?');assert.equal(app.orders(token).orders.length,0);
});
import {Genie} from './genie.mjs';
test('Unavailable named restaurant and impossible quantity produce explicit safe refusals, never invented dishes',()=>{
 const app=new Commerce(restaurants,dishes),token=app.createUser({city:'Bengaluru',diet:'nonveg',allergens:['peanut'],budget:500}),g=new Genie(app);
 const unknown=g.chat(token,'order from Nonexistent Kitchen 999, whatever they recommend');
 assert.equal(unknown.state,'ask');assert.match(unknown.message,/exact name/);assert.equal(app.cart(token).items.length,0);
 const t=app.createUser({city:'Pune',diet:'veg',allergens:[],budget:400});
 const impossible=g.chat(t,'order 10 paneer biryanis for the office');
 assert.equal(impossible.state,'ask');assert.match(impossible.message,/10 portion.*₹400/);assert.equal(app.cart(t).items.length,0);
});
