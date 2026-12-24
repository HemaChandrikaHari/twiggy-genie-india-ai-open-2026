import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Commerce} from './core.mjs';
import {Genie} from './genie.mjs';
const read=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));
test('local conversational baseline asks, previews, handles edits, and never auto-places',()=>{
 const app=new Commerce(read('restaurants'),read('dishes')),genie=new Genie(app),a=app.createUser({city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:1000});
 assert.equal(genie.chat(a,'something nice').state,'ask');
 assert.equal(genie.chat(a,'yes').state,'ask');
 let s=genie.chat(a,'spicy under 1000');assert.equal(s.state,'choose');assert.ok(s.options.every(x=>!x.allergens.includes('peanut')&&x.price<=1000));
 let p=genie.chat(a,'1');assert.equal(p.state,'confirm');assert.ok(p.preview.confirmation_id);
 let updated=genie.chat(a,'make it two');assert.equal(updated.state,'confirm');assert.equal(updated.preview.cart.items[0].quantity,2);
 assert.equal(genie.chat(a,'maybe').state,'confirm');
 let order=genie.chat(a,'yes');assert.equal(order.state,'ordered');assert.equal(order.order.status,'PLACED');
 assert.equal(genie.chat(a,'yes').state,'ask');
});
