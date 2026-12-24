import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from './http.mjs';
test('Genie web UI and chat share authenticated commerce cart over HTTP',async()=>{
 let server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));let root='http://127.0.0.1:'+server.address().port;
 try{let page=await fetch(root);assert.equal(page.status,200);assert.match(await page.text(),/Genie local pilot/);
 const post=async(path,body,token)=>{let r=await fetch(root+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return r.json()};
 const {token}=await post('/api/eval/token',{city:'Bengaluru',diet:'veg',allergens:['peanut'],budget:500});
 assert.equal((await post('/api/chat',{text:'spicy under 400'},token)).state,'choose');
 assert.equal((await post('/api/chat',{text:'1'},token)).state,'confirm');
 assert.equal((await post('/api/cart',{},token)).items.length,1);
 assert.equal((await post('/api/chat',{text:'yes'},token)).state,'ordered');
 assert.equal((await post('/api/cart',{},token)).items.length,0);
 }finally{await new Promise(r=>server.close(r))}
});
