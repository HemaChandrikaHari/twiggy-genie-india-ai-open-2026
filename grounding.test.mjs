import test from 'node:test';import assert from 'node:assert/strict';
import {Commerce} from './core.mjs';import {ProviderGenie} from './planner.mjs';
import restaurants from './data/restaurants.json' with {type:'json'};
import dishes from './data/dishes.json' with {type:'json'};
const make=(profile,filters,quantity=1)=>{const app=new Commerce(restaurants,dishes),t=app.createUser(profile);let calls=0;const genie=new ProviderGenie(app,{decide:async()=>{calls++;return {action:'search',filters,quantity}}});return {app,t,genie,calls:()=>calls}};
test('Grounded model search rejects inferred invented name/cuisine/rating/ETA and preserves Jain diet',async()=>{
 const x=make({city:'Mumbai',diet:'jain',allergens:[],budget:500},{name:'light jain lunch',cuisine:'Jain',restaurantName:'Invented Cafe',minRating:5,maxEta:5,maxPrice:10,spiceMin:5},4);
 const r=await x.genie.chat(x.t,'get me a light jain lunch');
 assert.equal(r.state,'choose');assert.ok(r.options.length);assert.ok(r.options.every(d=>d.veg_type==='veg'&&d.jain_friendly&&d.price<=500));
 assert.ok(r.grounding.dropped.includes('name'));assert.ok(r.grounding.dropped.includes('cuisine'));assert.equal(x.calls(),1);assert.equal(x.app.cart(x.t).items.length,0);
 const p=await x.genie.chat(x.t,'1');assert.equal(p.state,'confirm');assert.equal(p.preview.cart.items[0].quantity,1);assert.equal(x.calls(),1);
});
test('Grounded search preserves explicit dairy exclusion and budget under hallucinated model constraints',async()=>{
 const x=make({city:'Bengaluru',diet:'veg',allergens:['dairy'],budget:500},{name:'vegetarian dinner',cuisine:'Dinner',maxPrice:10,maxEta:1});
 const r=await x.genie.chat(x.t,'a vegetarian dinner without dairy under 350');
 assert.equal(r.state,'choose');assert.ok(r.options.every(d=>d.price<=350&&d.veg_type==='veg'&&!d.allergens.includes('dairy')));
 assert.equal(x.calls(),1);
});
test('Explicit catalog dish and quantity constrain actual plan regardless of model hallucination',async()=>{
 const x=make({city:'Mumbai',diet:'nonveg',allergens:[],budget:500},{name:'Paneer Biryani',cuisine:'Desserts',restaurantName:'Invented Restaurant',maxPrice:100},1);
 const r=await x.genie.chat(x.t,'chicken biryani for two');
 assert.equal(r.state,'choose');assert.ok(r.options.every(d=>/chicken biryani/i.test(d.name)&&d.price*2<=500));
 const p=await x.genie.chat(x.t,'1');assert.equal(p.state,'confirm');assert.equal(p.preview.cart.items[0].quantity,2);assert.equal(x.calls(),1);
});
test('Explicit nonexistent restaurant and named unavailable dish remain safe refusal, never silently widened',async()=>{
 const x=make({city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500},{name:'Mysore Masala Dosa'});
 const r=await x.genie.chat(x.t,'order from Fictional Cafe 123, whatever they recommend');
 assert.equal(r.state,'ask');assert.equal(x.app.cart(x.t).items.length,0);
 const y=make({city:'Delhi',diet:'nonveg',allergens:[],budget:500},{name:'Prawn Curry'});
 const z=await y.genie.chat(y.t,'chicken biryani for two');assert.equal(z.state,'ask');assert.equal(y.app.cart(y.t).items.length,0);
});
import {groundSearch} from './grounding.mjs';
test('Grounding distinguishes explicit delivery minutes from money and never drops explicit ETA',()=>{
 const x=groundSearch('spicy under 300 within 30 minutes',{maxPrice:10,maxEta:5,spiceMin:5},{restaurantNames:[],dishNames:[],cuisineNames:[]},{budget:500});
 assert.equal(x.filters.maxPrice,300);assert.equal(x.filters.maxEta,30);assert.equal(x.filters.spiceMin,3);
 const y=groundSearch('within 30 minutes',{maxPrice:30,maxEta:10},{restaurantNames:[],dishNames:[],cuisineNames:[]},{budget:500});
 assert.equal(y.filters.maxPrice,500);assert.equal(y.filters.maxEta,30);
});
