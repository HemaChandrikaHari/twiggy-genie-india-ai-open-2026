import test from 'node:test';import assert from 'node:assert/strict';
import {Commerce} from './core.mjs';import {Genie} from './genie.mjs';import {ProviderGenie} from './planner.mjs';
import restaurants from './data/restaurants.json' with {type:'json'};
import dishes from './data/dishes.json' with {type:'json'};
for(const mode of ['local','provider']){
 const build=()=>{const app=new Commerce(restaurants,dishes),token=app.createUser({city:'Mumbai',diet:'veg',allergens:[],budget:500});const genie=mode==='local'?new Genie(app):new ProviderGenie(app,{decide:async()=>({action:'search',filters:{},quantity:1})});return {app,token,genie}};
 test(mode+' coordinated allergy exclusions apply to all named items',async()=>{
  const {app,token,genie}=build();
  const r=await genie.chat(token,'vegetarian dinner without dairy and peanuts under 350');
  assert.equal(r.state,'choose');assert.ok(r.options.length);assert.ok(r.options.every(d=>!d.allergens.some(a=>['peanut','dairy'].includes(a))));
  const raw=new Commerce(restaurants,dishes),other=raw.createUser({city:'Mumbai',diet:'veg',allergens:[],budget:500});
  const unsafe=raw.search(other).find(d=>d.price<350&&d.allergens.includes('peanut')&&!d.allergens.includes('dairy'));assert.ok(unsafe);assert.throws(()=>app.add(token,unsafe.id,1),/INTENT_ALLERGEN/);
 });
 test(mode+' unsupported second allergy never becomes an unrestricted recommendation',async()=>{
  const {app,token,genie}=build(),r=await genie.chat(token,'vegetarian dinner without dairy and sesame under 350');assert.equal(r.state,'ask');assert.equal(app.cart(token).items.length,0);
 });
}

test('Common explicit misspelling in chat remains an actual allergen exclusion',async()=>{
 const app=new Commerce(restaurants,dishes),token=app.createUser({city:'Mumbai',diet:'veg',allergens:[],budget:500});
 const genie=new ProviderGenie(app,{decide:async()=>({action:'search',filters:{},quantity:1})});
 const r=await genie.chat(token,'vegetarian dinner without diary and peanuts under 350');
 assert.equal(r.state,'choose');assert.ok(r.options.length);assert.ok(r.options.every(d=>!d.allergens.some(a=>['dairy','peanut'].includes(a))));
});
