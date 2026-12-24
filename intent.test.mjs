import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Commerce} from './core.mjs';
import {Genie} from './genie.mjs';
const read=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));
test('explicit profile constraints, name and total-price language are respected or clarified',()=>{
 let app=new Commerce(read('restaurants'),read('dishes')),g=new Genie(app),a=app.createUser({city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500});
 let r=g.chat(a,'order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian');
 assert.equal(r.state,'choose');assert.ok(r.options.every(x=>x.price<=300&&x.eta<=30&&x.veg_type==='veg'&&!x.allergens.includes('peanut')));
 let b=app.createUser({city:'Chennai',diet:'nonveg',allergens:['shellfish'],budget:500});
 r=g.chat(b,'I want prawn curry');assert.equal(r.state,'ask');assert.match(r.message,/allergen|compatible/);
 let c=app.createUser({city:'Mumbai',diet:'nonveg',allergens:[],budget:500});
 r=g.chat(c,'chicken biryani for two');assert.ok(['choose','ask'].includes(r.state));if(r.state==='choose')assert.ok(r.options.every(x=>x.name.toLowerCase().includes('chicken biryani')&&x.price*2<=500));
});
