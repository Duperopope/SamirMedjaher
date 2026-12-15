const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path');
const base=process.argv[2] || 'http://127.0.0.1:38487/';
(async()=>{
 const b=await chromium.launch();
 try{for(const lang of ['fr','en'])for(const width of [320,390,1440]){
  const p=await b.newPage({viewport:{width,height:900}});
  await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await p.goto(base+(lang==='fr'?'applications.html':'apps.html'));
  await p.evaluate(()=>document.fonts.ready);
  assert.equal(await p.locator('.app-item').count(),9);
  assert.equal(await p.locator('.presentation-link').count(),9);
  assert.equal(await p.locator('.app-requirements').count(),3);
  assert.equal(await p.locator('.try-task').count(),9);
  assert.equal(await p.locator('.download-list .app-item').count(),3);
  assert.equal(await p.locator('.download-list a[href$="#demo"]').count(),3);
  assert.equal(await p.locator('.download-list a[href="https://github.com/Duperopope/concat-code#demo"]').count(),1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  assert.equal(await p.locator('.app-actions a.button').count(),9);
  assert.equal(await p.locator('.app-actions .demo-link[href$="#demo"]').count(),9);
  for(const item of await p.locator('section[aria-labelledby="browser-title"] .app-item').all()){
   const open=await item.locator('a.button').getAttribute('href');
   assert.equal(await item.locator('.demo-link').getAttribute('href'),open+'#demo');
  }
  assert.equal(await p.locator('a[href="https://github.com/Duperopope/colispret/releases"]').count(),1);
  assert.equal(await p.locator('.app-actions a[href$="#installer"]').count(),3);
  await p.keyboard.press('Tab');assert.equal(await p.evaluate(()=>document.activeElement.className),'skip');
  await p.locator('.apps-heading>a').click();assert.equal(new URL(p.url()).hash,'#install');
  await p.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const v=await p.evaluate(async()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations);
  assert.deepEqual(v.map(x=>x.id),[]);
  await p.goto(base+(lang==='fr'?'applications.html':'apps.html'));
  await p.screenshot({path:path.resolve('../apps-'+lang+'-'+width+'.png'),fullPage:true});
  console.log('PASS',lang,width);
  await p.close();
 }
 if (process.env.GENERATE_SHARE === '1') for (const en of [false,true]) {
 const p=await b.newPage({viewport:{width:1200,height:630}});
 await p.goto(base+(en?'apps.html':'applications.html'));
 await p.addStyleTag({content:'header,.skip,.apps-heading>a,.catalogue-title,.app-list,.download-guides,.app-install,.apps-main>a,footer{display:none!important}.apps-main{padding:60px}.apps-heading{margin:0}.apps-heading h1{font-size:60px}.apps-heading>p:not(.label){font-size:18px}'});
 await p.evaluate(() => {
  const panel=document.createElement('div');panel.style.cssText='display:flex;gap:40px;margin-top:55px;align-items:center';
  [...document.querySelectorAll('.app-brand')].slice(0,3).forEach(brand=>{
   const copy=brand.cloneNode(true);copy.style.cssText='display:flex;gap:15px;align-items:center';
   copy.querySelector('span')?.remove();copy.querySelector('img').style.cssText='width:48px;height:48px;margin:0';
   copy.querySelector('h3').style.cssText='font-size:22px;margin:0';panel.append(copy);
  });document.querySelector('.apps-heading').append(panel);
 });
 await p.evaluate(()=>document.fonts.ready);
 await p.screenshot({path:'assets/apps-share'+(en?'-en':'')+'.png'});
 await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
