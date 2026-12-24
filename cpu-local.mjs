// Local Node CPU and wall-time only, not deployed Worker billable CPU.
// Run serially and report cold/prewarmed operations separately.
import restaurants from './data/restaurants.json' with {type:'json'};
import dishes from './data/dishes.json' with {type:'json'};
import {Commerce} from './core.mjs';
import {derivePassword} from './password.mjs';
import {performance} from 'node:perf_hooks';
const profile={city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500};
async function measure(name,n,fn){const records=[];for(let i=0;i<n;i++){const before=process.cpuUsage(),t=performance.now();await fn();const cpu=process.cpuUsage(before);records.push({cpu:(cpu.user+cpu.system)/1000,wall:performance.now()-t})}
 const p95=k=>records.map(x=>x[k]).sort((a,b)=>a-b)[Math.ceil(n*.95)-1];console.log(JSON.stringify({name,n,cpu_p95_ms:p95('cpu'),wall_p95_ms:p95('wall')}));
}
await measure('cold catalog Commerce init',1,()=>new Commerce(restaurants,dishes));
await measure('warm Commerce init + token',100,()=>new Commerce(restaurants,dishes).createUser(profile));
const app=new Commerce(restaurants,dishes),token=app.createUser(profile);
await measure('city-scoped catalog search',100,()=>app.search(token,{maxPrice:300,maxEta:40}));
await measure('PBKDF2 native async 600000, process CPU includes native pool',3,()=>derivePassword('synthetic-password-only','00112233445566778899aabbccddeeff'));
