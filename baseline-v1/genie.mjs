// A deterministic, inspectable dialogue pilot. This is NOT an LLM agent.
const quotes={one:1,two:2,three:3,four:4,five:5};
export class Genie {
 #app; #states=new Map();
 constructor(app){this.#app=app}
 chat(token,text){
  this.#app.cart(token);if(typeof text!=='string'||text.length>500)return {state:'ask',message:'Please enter a short food request.'};
  const s=this.#states.get(token)??{phase:'ask'};
  let q=text.toLowerCase().trim();const response=(state,message,extra={})=>({state,message,...extra});
  const preview=()=>{let p=this.#app.preview(token);s.phase='confirm';s.preview=p;this.#states.set(token,s);return response('confirm','Review the cart. Type yes to confirm, or no to stop.',{preview:p})};
  try{
   if(['no','cancel'].includes(q)){if(s.dish)this.#app.add(token,s.dish.id,0);this.#states.delete(token);return response('ask','Cancelled. What would you like to find?')}
   if(q==='yes'){
    if(s.phase!=='confirm'&&s.phase!=='confirm_again')return response('ask','There is no current preview to confirm.');
    if(s.phase==='confirm'&&s.preview.requires_second_confirmation){s.phase='confirm_again';return response('confirm','Your total exceeds ₹2,000. Type yes again to confirm.',{preview:s.preview})}
    let order=this.#app.place(token,s.preview.confirmation_id,s.phase==='confirm_again');this.#states.delete(token);return response('ordered','Simulated order placed.',{order})
   }
   if(/^make it (\d+|one|two|three|four|five)$/.test(q)){
    if(!s.dish)return response('ask','Which dish should I change?');
    const n=q.split(' ').at(-1);const qty=quotes[n]??Number(n);let total=s.dish.price*qty;
    if(s.limit!==undefined&&total>s.limit)return response('confirm','That exceeds the requested total. Reduce quantity or explicitly start a new search with a higher limit.',{preview:s.preview});
    this.#app.add(token,s.dish.id,qty);return preview()
   }
   if(/^\d+$/.test(q)&&s.phase==='choose'){
    let dish=s.options[Number(q)-1];if(!dish)return response('choose','Choose an available number.',{options:s.options});
    // This baseline assumes one selected dish at a time. A new search clears an old selection.
    this.#app.add(token,dish.id,1);s.dish=dish;return preview()
   }
   if(s.phase==='confirm'||s.phase==='confirm_again')return response('confirm','Please say yes, no, or make it two.',{preview:s.preview});
   // Narrow, transparent grammar. Unknown constraints are not silently ignored.
   let unsupported= /\b(?:without|allergic|allergy|no peanuts?|no dairy|no nuts|gluten.free|jain|vegetarian|nonveg|non.veg|eggetarian|swap)\b/.test(q);
   if(unsupported)return response('ask','Please set diet/allergens in your profile first, and request a dish by category or budget.');
   let limit=q.match(/(?:under|below|within)\s*₹?\s*(\d+)/)?.[1];let eta=q.match(/(?:in|within)\s*(\d+)\s*(?:minutes?|mins?)/)?.[1];
   let spice=/\bspicy\b/.test(q)?3:undefined;
   let cuisine=['south indian','north indian','chinese','biryani','seafood','desserts','healthy','street food'].find(c=>q.includes(c));
   if(!limit&&!eta&&!spice&&!cuisine)return response('ask','Which cuisine, maximum budget, or arrival time would you like?');
   if(s.dish)this.#app.add(token,s.dish.id,0);
   let rows=this.#app.search(token,{maxPrice:limit?Number(limit):undefined,maxEta:eta?Number(eta):undefined,spiceMin:spice,cuisine}).slice(0,5);
   if(!rows.length){this.#states.delete(token);return response('ask','No compatible match. Would you relax the ETA or cuisine? Your safety profile and budget will stay enforced.')}
   const next={phase:'choose',options:rows,limit:limit?Number(limit):undefined};this.#states.set(token,next);return response('choose','Choose a number to preview an eligible dish.',{options:rows})
  }catch(e){return response('ask','The request was not applied: '+e.message+'. Review your cart and try again.')}
 }
}
