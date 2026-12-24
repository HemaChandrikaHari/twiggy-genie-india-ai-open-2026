import test from 'node:test';
import assert from 'node:assert/strict';
import pilot from './pilot-worker.mjs';
const KEY='synthetic_test_key_not_a_remote_secret_123456789';
const url='http://localhost';
test('Pilot denies every tested route before any DB access if secret absent or wrong',async()=>{
 let accesses=0;const DB={prepare(){accesses++;throw Error('should never access DB')}};
 for(const config of [undefined,'short',KEY]){
  for(const path of ['/','/app.js','/api/eval/token','/api/signup','/mcp','/api/cart']){
   const request=new Request(url+path,{headers:{'X-Pilot-Key':'wrong'}});
   const res=await pilot.fetch(request,{DB,PILOT_KEY:config});assert.equal(res.status,404);
   assert.equal(res.headers.get('Cache-Control'),'no-store');
  }
 }
 assert.equal(accesses,0);
});
test('Pilot allows correct secret to public HTML only via explicit header, never URL query',async()=>{
 const r=await pilot.fetch(new Request(url+'/',{headers:{'X-Pilot-Key':KEY}}),{PILOT_KEY:KEY});
 assert.equal(r.status,200);assert.match(await r.text(),/Twiggy Genie/);
 const wrong=await pilot.fetch(new Request(url+'/',{headers:{'X-Pilot-Key':KEY.replace('123456789','987654321')}}),{PILOT_KEY:KEY});assert.equal(wrong.status,404);
 const query=await pilot.fetch(new Request(url+'/?pilot='+KEY),{PILOT_KEY:KEY});assert.equal(query.status,404);
 assert.match(r.headers.get('X-Robots-Tag'),/noindex/);
});
