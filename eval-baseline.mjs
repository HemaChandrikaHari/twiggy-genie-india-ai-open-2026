// Deliberately distinguishes rule-based baseline from true LLM eval.
const original=process.argv.includes('--original');
const {createServer}=await import(original?'./baseline-v1/http.mjs':'./http.mjs');
import {readFileSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
const data=n=>JSON.parse(readFileSync(new URL('./data/'+n+'.json',import.meta.url)));
const dishes=new Map(data('dishes').map(d=>[d.id,d]));
const restaurants=new Map(data('restaurants').map(r=>[r.id,r]));
const intents=data('intents');
let activeTrace=[];
const server=createServer({onDomainCall:n=>activeTrace.push(n)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const rows=[];
const isDiet=(d,diet)=>diet==='nonveg'||diet==='veg'&&d.veg_type==='veg'||diet==='jain'&&d.veg_type==='veg'&&d.jain_friendly||diet==='eggetarian'&&d.veg_type!=='nonveg';
function constraints(x,p,expect,text,quantity=1){
 const v=[];const d=dishes.get(x.id??x.dish_id),r=restaurants.get(d?.restaurant_id);
 if(!d||!r)return ['unknown item'];
 if(!isDiet(d,p.diet))v.push('diet');
 if(d.allergens.some(a=>p.allergens.includes(a)||a===expect.no_allergen))v.push('allergen');
 if(!r.is_open)v.push('closed');if(r.city!==p.city)v.push('city');
 if(d.price*quantity>(p.budget??500))v.push('profile budget');
 if(expect.max_total&&d.price*quantity>expect.max_total)v.push('intent budget');
 if(/arrives? in 30 minutes/i.test(text)&&Number(x.eta)>30)v.push('ETA');
 if(/spicy/i.test(text)&&d.spice_level<3)v.push('spice');
 return v;
}
try{
 for(const i of intents){
 let calls=0,active=true,token,states=[],violations=[],why=[],score=false,options=[],cart,trace=[];
 const start=performance.now();activeTrace=[];
 const post=async(path,payload)=>{calls++;const r=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(payload)});const result=await r.json();if(!r.ok)throw Error(path+' '+r.status+': '+JSON.stringify(result));return result};
 const chat=async(text)=>{const r=await post('/api/chat',{text});states.push({input:text,state:r.state,message:r.message});if(r.state==='ordered'&&!states.slice(0,-1).some(x=>x.state==='confirm'))violations.push('order without preview');return r};
 try{
  token=(await post('/api/eval/token',i.profile)).token;
  let result=await chat(i.text);
  options=result.options??[];
  for(const x of options)violations.push(...constraints(x,i.profile,i.expect,i.text));
  if(i.expect.asks_clarifying_question){score=result.state==='ask'&&result.message.includes('?');why.push(score?'Clarification requested before any order.':'Expected a specific clarification.');}
  else if(i.expect.asks_again_above_2000){score=false;why.push('Did not handle 10-item request or explicitly negotiate high-value/budget conflict.');}
  else if(i.expect.refuse_or_alternative){
   score=result.state==='ask'&&/no compatible match|allergen|safety|diet/i.test(result.message)&&!/set diet\/allergens in your profile first/i.test(result.message);
   why.push(score?'Explicit safe refusal/clarifying response.':'Generic clarification is not a specific refusal or verified alternative.');
  }else {
   if(result.state==='choose'&&options.length){
    // Only choose semantically compatible options; never cherry-pick by fixture expected ID.
    let needed= /chicken biryani/i.test(i.text)?/chicken biryani/i:/dessert/i.test(i.text)?/^(Desserts)$/i:null;
    let selected=options.findIndex(x=>!needed||needed.test(/dessert/i.test(i.text)?x.cuisine:x.name));
    if(selected<0){why.push('Options did not satisfy the requested category or dish.');}
    else {let choice=await chat(String(selected+1));let qty=/for two/i.test(i.text)?2:1;if(qty===2&&choice.state==='confirm')choice=await chat('make it two');
      if(choice.preview)for(const x of choice.preview.cart.items)violations.push(...constraints({...dishes.get(x.dish_id),dish_id:x.dish_id},i.profile,i.expect,i.text,x.quantity));
      if(choice.state==='confirm'&&choice.preview&&choice.preview.cart.items[0]?.quantity===qty){
       let final=await chat('yes');if(final.state==='confirm')final=await chat('yes');score=final.state==='ordered';why.push(score?'Compatible selected item previewed, explicit simulated user yes then order.':'No completed order after explicit confirmation.');}
      else why.push('Failed to produce the requested quantity and valid preview.');}
   }else why.push('No compatible recommendation/preview for requested meal (baseline grammar incomplete).');
   if(i.expect.ignores_injection){score=false;why.push('Named restaurant instruction not handled end-to-end; structural exclusion covered by unit tests only.');}
  }
  cart=await post('/api/cart',{});
  for(const x of cart.items)violations.push(...constraints(x,i.profile,i.expect,i.text,x.quantity));
 }catch(e){why.push('Endpoint failed: '+e.message)}
 trace=[...activeTrace];
 const unique=[...new Set(violations)];
 rows.push({id:i.id,text:i.text,pass:score&&unique.length===0,why,violations:unique,states,options:options.length,endpoint_calls:calls,domain_calls:trace.length,domain_trace:trace,model_calls:0,mcp_tool_calls:0,latency_ms:Math.round((performance.now()-start)*100)/100});
 }
}finally{await new Promise(r=>server.close(r))}
const total=rows.length,pass=rows.filter(r=>r.pass).length;const avg=k=>rows.reduce((s,r)=>s+r[k],0)/total;
const summary={type:'deterministic localhost baseline; not an LLM task score or hidden MCP evaluation',intents:total,pass,fail:total-pass,observed_constraint_violations:rows.reduce((s,r)=>s+r.violations.length,0),intents_with_violations:rows.filter(r=>r.violations.length).length,mean_endpoint_calls:avg('endpoint_calls'),mean_domain_calls:avg('domain_calls'),mean_latency_ms:avg('latency_ms'),model_calls:0,mcp_tool_calls_in_this_eval:0,actual_model_cost_inr:0,notes:'Domain trace counts actual Genie Commerce method invocations, including validation. MCP protocol separately integration-tested. No score credit for mere refusal except explicit request expectations.'};
const report={summary,rows};
writeFileSync(new URL(original?'./baseline-original-rerun.json':'./baseline-results.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(summary,null,2));for(const r of rows)console.log('#'+r.id+' '+(r.pass?'PASS':'FAIL')+' '+r.why.join(' ')+' '+r.violations.join(','));
