import test from 'node:test';
import assert from 'node:assert/strict';
import {Commerce} from './core.mjs';
import {Genie} from './genie.mjs';
import restaurants from './data/restaurants.json' with {type:'json'};
import dishes from './data/dishes.json' with {type:'json'};
function setup(){const app=new Commerce(restaurants,dishes),token=app.createUser({city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500});return {app,token,genie:new Genie(app)}}
test('delivery minutes do not become a rupee budget in deterministic chat',()=>{
 const {app,token,genie}=setup();
 const r=genie.chat(token,'vegetarian meal within 30 minutes');
 assert.equal(r.state,'choose');
 assert.ok(r.options.length && r.options.every(d=>d.eta<=30&&d.price<=500&&d.veg_type==='veg'&&!d.allergens.includes('peanut')));
 assert.ok(app.cart(token).items.length===0);
});
test('separate money and time constraints survive a combined request and order confirmation',()=>{
 const {app,token,genie}=setup();
 const r=genie.chat(token,'within 30 minutes and under 300');
 assert.equal(r.state,'choose');
 assert.ok(r.options.length&&r.options.every(d=>d.eta<=30&&d.price<=300));
 const p=genie.chat(token,'1');assert.equal(p.state,'confirm');assert.ok(p.preview.cart.total<=300);
 assert.equal(app.orders(token).orders.length,0);
 const order=genie.chat(token,'yes');assert.equal(order.state,'ordered');assert.ok(order.order.total<=300);
});
