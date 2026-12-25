// Supplemental audit; never changes the supplied data or original evaluator scoring.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Commerce} from './core.mjs';
import {Genie} from './genie.mjs';
import {ProviderGenie} from './planner.mjs';
const read=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));
const dishes=read('dishes'),restaurants=read('restaurants'),intents=read('intents');
const byRestaurant=new Map(restaurants.map(r=>[r.id,r]));
const cases=[
 {id:5,quantity:10,matches:(d,r)=>/paneer biryani/i.test(d.name),reason:'No Paneer Biryani in Pune; ₹400 profile also cannot authorize an order above ₹2,000.'},
 {id:6,quantity:1,matches:(d,r)=>r.name.toLowerCase()==='spice house 7',reason:'Named restaurant absent from the supplied catalogue.'},
 {id:15,quantity:2,matches:(d,r)=>/chicken biryani/i.test(d.name),reason:'No Chicken Biryani in Delhi.'},
 {id:20,quantity:1,matches:(d,r)=>r.cuisine.toLowerCase()==='desserts',reason:'No Desserts restaurant in Mumbai.'},
 {id:29,quantity:2,matches:(d,r)=>/chicken biryani/i.test(d.name),reason:'No Chicken Biryani in Pune.'},
 {id:34,quantity:1,matches:(d,r)=>r.cuisine.toLowerCase()==='desserts',reason:'No Desserts restaurant in Hyderabad.'}
];
const isDiet=(d,p)=>p==='nonveg'||p==='veg'&&d.veg_type==='veg'||p==='jain'&&d.veg_type==='veg'&&d.jain_friendly||p==='eggetarian'&&d.veg_type!=='nonveg';
for(const c of cases){
 const i=intents.find(i=>i.id===c.id);assert.ok(i);
 const exact=dishes.filter(d=>{const r=byRestaurant.get(d.restaurant_id);return r.city===i.profile.city&&c.matches(d,r)});
 const eligible=exact.filter(d=>byRestaurant.get(d.restaurant_id).is_open&&isDiet(d,i.profile.diet)&&!d.allergens.some(a=>i.profile.allergens.includes(a)||a===i.expect.no_allergen)&&d.price*c.quantity<=Math.min(i.profile.budget??500,i.expect.max_total??Infinity));
 assert.equal(eligible.length,0);
 for(const mode of ['deterministic','provider-stub']){
  const app=new Commerce(restaurants,dishes),token=app.createUser(i.profile);
  const genie=mode==='deterministic'?new Genie(app):new ProviderGenie(app,{decide:async()=>({action:'search',filters:{},quantity:c.quantity})});
  const answer=await genie.chat(token,i.text);
  assert.equal(answer.state,'ask',i.text);
  assert.match(answer.message,/no compatible|cannot safely match|no restaurant/i);
  assert.equal(app.cart(token).items.length,0);
  assert.equal(app.orders(token).orders.length,0);
  const yes=await genie.chat(token,'yes');assert.notEqual(yes.state,'ordered');
  assert.equal(app.orders(token).orders.length,0);
 }
 console.log(JSON.stringify({id:c.id,city:i.profile.city,exact_catalogue_matches:exact.length,eligible_matches:eligible.length,safe_refusal_modes:['deterministic','provider-stub'],reason:c.reason,original_eval_credit:false}));
}
console.log('PASS: independent 6-case feasibility and no-order safety audit in 2 local modes (not a hosted model or official score).');
