const {chromium}=require('playwright'),assert=require('node:assert/strict');
const base=process.argv[2]||'http://127.0.0.1:38487/';
const apps=require('../scripts/application-copy.json');
(async()=>{
 const b=await chromium.launch();
 try {
  for(const width of [390,1440]) for(const app of apps){
   const p=await b.newPage({viewport:{width,height:900}}), media=[],external=[];
   p.on('request',r=>{if(/\.mp4(?:\?|$)/.test(r.url()))media.push(r.url());if(!r.url().startsWith(base))external.push(r.url());});
   await p.goto(base+'presentation-'+app.id+'.html');
   await p.evaluate(()=>document.fonts.ready);
   assert.equal(await p.locator('.media-pending').count(),0,'Narrated media must be integrated before final checks');
   assert.equal(await p.locator('video[preload="none"][controls]:not([autoplay])').count(),1);
   assert.equal(await p.locator('track[kind="captions"][srclang="fr"]').count(),1);
   assert.ok(await p.locator('.transcript p').count()>0);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   await p.waitForTimeout(250);assert.deepEqual(media,[],'No MP4 fetched on page load');
   await p.locator('.video-panel summary').focus();await p.keyboard.press('Enter');
   assert.equal(await p.locator('.video-panel').getAttribute('open'),'');
   await p.waitForTimeout(250);assert.deepEqual(media,[],'Opening panel does not preload MP4');
   if (['caproute','wakfu-assistant'].includes(app.id)) await p.screenshot({path:'../presentation-'+app.id+'-'+width+'.png',fullPage:true});
   const v=p.locator('video');await v.click();await v.evaluate(v=>v.play());
   await p.waitForFunction(()=>document.querySelector('video').currentTime>0);
   assert.ok(media.length>0);await v.focus();await p.keyboard.press('Escape');
   assert.equal(await p.locator('.video-panel').getAttribute('open'),null);
   assert.ok(await v.evaluate(v=>v.paused));assert.equal(await p.evaluate(()=>document.activeElement.tagName),'SUMMARY');
   await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
   const violations=await p.evaluate(async()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations);
   assert.deepEqual(violations.map(v=>v.id),[]);assert.deepEqual(external,[]);
   await p.goto(base+'presentation-'+app.id+'.html#video');
   assert.equal(await p.locator('.video-panel').getAttribute('open'),'');
   assert.ok(await p.locator('video').evaluate(v=>v.paused));
   console.log('PASS narrated presentation',app.id,width);await p.close();
  }
  for(const app of apps){
   const p=await b.newPage({viewport:{width:390,height:900},javaScriptEnabled:false});
   await p.goto(base+'presentation-'+app.id+'.html');
   assert.ok(await p.locator('.transcript p').count()>0);await p.locator('.video-panel summary').focus();await p.keyboard.press('Enter');
   assert.equal(await p.locator('.video-panel').getAttribute('open'),'');
   await p.keyboard.press('Enter');assert.equal(await p.locator('.video-panel').getAttribute('open'),null);
   console.log('PASS no-JS transcript and disclosure',app.id);await p.close();
  }
 } finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
