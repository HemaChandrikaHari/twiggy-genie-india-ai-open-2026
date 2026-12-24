import test from 'node:test';
import assert from 'node:assert/strict';
import {ProviderGenie} from './planner.mjs';
import {Commerce} from './core.mjs';
import restaurants from './data/restaurants.json' with {type:'json'};
import dishes from './data/dishes.json' with {type:'json'};
const fixture=()=>{const app=new Commerce(restaurants,dishes),token=app.createUser({city:'Delhi',diet:'veg',allergens:[],budget:500});return {app,token,genie:new ProviderGenie(app,{decide:async()=>({action:'search',filters:{cuisine:'North Indian'},quantity:1})})}};
test('Vague preferences trigger a clarifying question even if an AI proposes an unrequested cuisine',async()=>{
 for(const text of ['something nice','I am hungry','get me something tasty']){
  const {app,token,genie}=fixture(),r=await genie.chat(token,text);
  assert.equal(r.state,'ask',text);assert.match(r.message,/cuisine|dish|budget|arrival/i);
  assert.equal(app.cart(token).items.length,0);assert.equal(app.orders(token).orders.length,0);
 }
});
test('Grounded search still returns choices when user specifies a budget or dietary meal preference',async()=>{
 for(const text of ['under 300','vegetarian dinner']){
  const {token,genie}=fixture(),r=await genie.chat(token,text);
  assert.equal(r.state,'choose',text);assert.ok(r.options.length);
 }
});
test('Unsupported vegan requirement is clarified rather than treated as ordinary vegetarian',async()=>{
 const {app,token,genie}=fixture(),r=await genie.chat(token,'vegan dinner under 350');
 assert.equal(r.state,'ask');assert.match(r.message,/vegan/i);
 assert.equal(app.cart(token).items.length,0);
});
import {Genie} from './genie.mjs';
test('Local deterministic route refuses unsupported vegan requirements too',()=>{
 const {app,token}=fixture(),r=new Genie(app).chat(token,'vegan dinner under 350');
 assert.equal(r.state,'ask');assert.match(r.message,/vegan/i);assert.equal(app.cart(token).items.length,0);
});
