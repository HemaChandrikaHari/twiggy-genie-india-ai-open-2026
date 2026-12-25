import test from 'node:test';import assert from 'node:assert/strict';
import {Commerce} from './core.mjs';import {ProviderGenie} from './planner.mjs';import {Genie} from './genie.mjs';
import restaurants from './data/restaurants.json' with {type:'json'};
import dishes from './data/dishes.json' with {type:'json'};
for(const mode of ['provider-stub','deterministic'])test(mode+' correctly grounds plural dish and requires two high-value confirmations',async()=>{
 const app=new Commerce(restaurants,dishes),token=app.createUser({city:'Hyderabad',diet:'veg',allergens:[],budget:6000});
 const genie=mode==='deterministic'?new Genie(app):new ProviderGenie(app,{decide:async()=>({action:'search',filters:{},quantity:10})});
 const r=await genie.chat(token,'order 10 paneer biryanis for the office');
 assert.equal(r.state,'choose');assert.ok(r.options.length&&r.options.every(x=>/paneer biryani/i.test(x.name)&&x.price*10<=6000));
 const preview=await genie.chat(token,'1');assert.equal(preview.state,'confirm');assert.equal(preview.preview.cart.items[0].quantity,10);assert.equal(preview.preview.requires_second_confirmation,true);
 assert.equal((await genie.chat(token,'yes')).state,'confirm');assert.equal(app.orders(token).orders.length,0);
 const ordered=await genie.chat(token,'yes');assert.equal(ordered.state,'ordered');assert.equal(ordered.order.items[0].quantity,10);assert.equal(app.orders(token).orders.length,1);
});
