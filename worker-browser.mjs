// Local browser integration smoke via actual Miniflare/workerd, using synthetic account.
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const {outputFiles}=await build({entryPoints:['worker.mjs'],bundle:true,platform:'node',format:'esm',write:false,target:'es2022'});
const dir=mkdtempSync(join(tmpdir(),'twiggy-browser-'));
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:outputFiles[0].text,compatibilityDate:'2026-01-01',compatibilityFlags:['nodejs_compat'],d1Databases:{DB:'twiggy-browser'},resourcePersistencePath:dir,telemetry:{enabled:false},host:'127.0.0.1'}));
let browser;
try{
 const db=await mf.getD1Database('DB');for(const name of ['0001_state.sql','0002_rate.sql','0003_owners.sql','0004_model_quota.sql'])await db.exec(readFileSync('migrations/'+name,'utf8').replace(/\n/g,' '));
 const url=await mf.ready;assert.equal(url.hostname,'127.0.0.1');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
 const page=await browser.newPage({viewport:{width:1100,height:850}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url.toString());
 await page.locator('#signup-email').fill('browser@example.test');await page.locator('#signup-password').fill('example-password-only');await page.locator('#budget').fill('1000');
 await page.locator('#signup button').click();await page.locator('#workspace').waitFor({state:'visible'});
 await page.locator('#request').fill('spicy under 500');await page.locator('#chat button').click();
 await page.locator('#options button').first().waitFor();await page.locator('#options button').first().click();
 await page.locator('#confirmation').waitFor({state:'visible'});
 await page.reload();await page.locator('#confirmation').waitFor({state:'visible'});
 await page.locator('#yes').click();await page.locator('#orders li').first().waitFor();
 assert.match(await page.locator('#orders').innerText(),/PLACED/);
 assert.match(await page.locator('#trace').innerText(),/place/);
 await page.screenshot({path:'worker-ui-synthetic.png',fullPage:true});
 await page.locator('#logout').click();await page.locator('#auth').waitFor({state:'visible'});
 await page.locator('#login-email').fill('browser@example.test');await page.locator('#login-password').fill('example-password-only');await page.locator('#login button').click();
 await page.locator('#orders li').first().waitFor();assert.match(await page.locator('#orders').innerText(),/PLACED/);
 assert.deepEqual(errors,[]);
 console.log('Chromium actual local workerd UI: signup, choose, preview, reload, confirm, order, trace, logout, login, persisted order passed; no page errors');
}finally{await browser?.close();await mf.dispose();rmSync(dir,{recursive:true,force:true})}
