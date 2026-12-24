import test from 'node:test';import assert from 'node:assert/strict';
import {Commerce} from './core.mjs';
import restaurants from './data/restaurants.json' with {type:'json'};
import dishes from './data/dishes.json' with {type:'json'};
const f=()=>new Commerce(restaurants,dishes),p={city:'Bengaluru',diet:'nonveg',budget:1000,allergens:[]};
test('Common allergy aliases are canonicalized before recommendations or direct additions',()=>{
 const app=f(),t=app.createUser({...p,allergens:['Peanuts','tree nuts','milk']});
 assert.deepEqual(new Set(app.profile(t).allergens),new Set(['peanut','tree_nut','dairy']));
 const unsafe=app.search(app.createUser(p)).find(d=>d.allergens.includes('peanut'));assert.ok(unsafe);
 assert.throws(()=>app.add(t,unsafe.id,1),/ALLERGEN/);
 const choices=app.search(t);assert.ok(choices.length);assert.ok(choices.every(d=>!d.allergens.some(a=>['peanut','tree_nut','dairy'].includes(a))));
});
test('Unknown allergy metadata must be rejected, never silently ignored',()=>{
 const app=f();assert.throws(()=>app.createUser({...p,allergens:['sesame']}),/INVALID_PROFILE/);
 const t=app.createUser(p);assert.throws(()=>app.setIntent(t,{excludeAllergens:['sesame']}),/INVALID_INTENT/);
 assert.throws(()=>app.search(t,{excludeAllergens:['sesame']}),/INVALID_INTENT/);
});
test('Intent and direct search use the same canonical allergen protection',()=>{
 const app=f(),t=app.createUser(p);
 const unsafe=app.search(t).find(d=>d.allergens.includes('peanut'));assert.ok(unsafe);
 assert.ok(app.search(t,{excludeAllergens:['peanuts']}).every(d=>!d.allergens.includes('peanut')));
 app.setIntent(t,{excludeAllergens:['peanuts']});
 assert.throws(()=>app.add(t,unsafe.id,1),/INTENT_ALLERGEN/);
});

test('Bounded spelling shortcuts preserve dairy and peanut exclusions; unknown terms fail closed',()=>{
 const app=f(),t=app.createUser({...p,allergens:['diary','Diari','peanutt']});assert.deepEqual(new Set(app.profile(t).allergens),new Set(['dairy','peanut']));
 assert.ok(app.search(t).every(d=>!d.allergens.some(a=>['dairy','peanut'].includes(a))));
 assert.throws(()=>app.createUser({...p,allergens:['dai']}),/INVALID_PROFILE/);
});
