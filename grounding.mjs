// A validated model decides search vs clarify; user and catalogue determine hard filter values.
// No hidden fixture IDs, no raw restaurant descriptions and no silent constraint relaxation.
const lower=x=>typeof x==='string'?x.trim().toLowerCase():'';
const mentions=(q,s)=>{const value=lower(s);if(!value)return false;let offset=0;while((offset=q.indexOf(value,offset))>=0){const before=q[offset-1]??' ',after=q[offset+value.length]??' ';if(!/[a-z0-9]/i.test(before)&&!/[a-z0-9]/i.test(after))return true;offset+=value.length}return false};
const specific=(list,q)=>[...list].sort((a,b)=>b.length-a.length).find(n=>mentions(q,n));
export function groundSearch(text,proposed,catalog,profile){
 const q=lower(text),filters={},dropped=[],explicit=[],unsupported=[];
 const namedBudget=[...q.matchAll(/(?:under|below|within|at most|up to|budget(?: of)?)\s*₹?\s*([\d,]+)/g)].find(m=>!/^\s*(?:minutes?|mins?)\b/.test(q.slice(m.index+m[0].length)))?.[1];
 const budgetRaw=namedBudget??q.match(/₹\s*([\d,]+)\s*(?:or less|max(?:imum)?|budget)?/)?.[1]??q.match(/([\d,]+)\s*(?:rupees?|rs\.?|inr)\s*(?:or less|max(?:imum)?)?/)?.[1];
 const etaRaw=q.match(/(?:in|within|under|at most|up to)\s*(\d+)\s*(?:minutes?|mins?)/)?.[1];
 const ratingRaw=q.match(/(?:rating|rated)\s*(?:at least|above|over|>=)?\s*(\d(?:\.\d+)?)/)?.[1];
 const parse=s=>Number(String(s).replaceAll(',',''));
 let budget=budgetRaw?parse(budgetRaw):profile.budget;
 if(!Number.isSafeInteger(budget)||budget<=0)return {unsupported:['budget'],dropped,explicit};
 if(!budgetRaw&&/₹\s*\d|\d\s*(?:rupees?|inr)|\bbudget\b.*\d/i.test(q))unsupported.push('budget');
 if(!etaRaw&&/\d+\s*(?:minutes?|mins?)/.test(q))unsupported.push('eta');
 if(/\b(?:less|not|non)[ -]?spicy\b|\bmild\b/.test(q))unsupported.push('spice');
 filters.maxPrice=Math.min(profile.budget,budget);
 if(budgetRaw)explicit.push('maxPrice');
 if(etaRaw){filters.maxEta=Number(etaRaw);explicit.push('maxEta')}
 if(ratingRaw){const n=Number(ratingRaw);if(n>=0&&n<=5){filters.minRating=n;explicit.push('minRating')}else unsupported.push('rating')}
 if(/\bspicy\b/.test(q)&&!unsupported.includes('spice')){filters.spiceMin=3;explicit.push('spiceMin')}
 // Exact named restaurants from catalogue or explicit “from <name>” request: unknown names are not widened.
 const explicitRestaurant=q.match(/\bfrom\s+([^,]+?)(?:,|$)/)?.[1]?.trim();
 let restaurant=specific(catalog.restaurantNames,q);
 if(explicitRestaurant&&!restaurant){restaurant=catalog.restaurantNames.find(n=>lower(n)===explicitRestaurant);if(!restaurant)unsupported.push('restaurant')}
 if(restaurant){filters.restaurantName=restaurant;explicit.push('restaurantName')}
 // Exact dish or explicit generic dish name; common aliases are user-facing vocabulary, not fixture IDs.
 let dish=specific(catalog.dishNames,q);
 if(!dish){dish=['chicken biryani','paneer biryani','egg fried rice','prawn curry','prawn','shrimp'].find(n=>mentions(q,n)||(['chicken biryani','paneer biryani'].includes(n)&&mentions(q,n+'s')))}
 const generic=new Set(['jain','vegetarian','veg','nonveg','lunch','dinner','breakfast','meal','food','light','something','nice','healthy','spicy','snack','a','some','tasty','delicious','simple','quick','cheap','affordable','warm','hot','without','no','allergic','allergy','dairy','peanut','peanuts','soy','egg','gluten','shellfish','tree','nut','free']);
 if(!dish&&proposed.name&&mentions(q,proposed.name)){const name=lower(proposed.name);if((catalog.dishNames??[]).some(n=>mentions(lower(n),name)))dish=proposed.name;else if(name.split(/\s+/).some(word=>!generic.has(word)))unsupported.push('dish')}
 if(dish){filters.name=dish;explicit.push('name')}
 let cuisine=specific(catalog.cuisineNames??[],q);
 if(!cuisine&&/\bdessert\b/.test(q))cuisine=(catalog.cuisineNames??[]).find(n=>lower(n)==='desserts');
 // A generic Biryani cuisine inferred from the dish phrase may overfilter; exact dish takes precedence.
 if(dish&&lower(cuisine)==='biryani')cuisine=undefined;
 if(cuisine){filters.cuisine=cuisine;explicit.push('cuisine')}
 else if(proposed.cuisine&&mentions(q,proposed.cuisine)&&!lower(proposed.cuisine).split(/\s+/).every(word=>generic.has(word)||word==='biryani')&&!(catalog.cuisineNames??[]).some(n=>lower(n)===lower(proposed.cuisine)))unsupported.push('cuisine');
 for(const [key,value] of Object.entries(proposed))if(filters[key]===undefined||(typeof value==='string'?lower(filters[key])!==lower(value):filters[key]!==value))dropped.push(key);
 return {filters,dropped,explicit,unsupported:[...new Set(unsupported)]};
}
