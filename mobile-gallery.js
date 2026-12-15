/* Mobile native gallery: leave desktop coverflow unchanged. */
(() => {
  const mobile = matchMedia('(max-width:700px)');
  const stage=document.getElementById('cfStage');
  if (!stage) return;
  const style=document.createElement('style');
  style.id='mobile-native-gallery-style';
  style.textContent=[
    '@media(max-width:700px){',
    'html{overflow-x:clip!important;overflow-y:visible!important}',
    'body{overflow-x:clip!important;overflow-y:visible!important;touch-action:auto!important}',
    '.portfolio-section,.coverflow{overflow:visible!important;touch-action:auto!important}',
    '#cfStage{display:flex!important;align-items:center!important;gap:12px!important;position:relative!important;width:100%!important;height:270px!important;',
    'padding:10px max(0px,calc((100% - min(80vw,290px))/2))!important;overflow-x:auto!important;overflow-y:hidden!important;',
    'overscroll-behavior-x:contain!important;-webkit-overflow-scrolling:touch;scroll-snap-type:x mandatory!important;',
    'scrollbar-width:none;touch-action:auto!important;perspective:none!important;transform-style:flat!important;cursor:auto!important}',
    '#cfStage::-webkit-scrollbar{display:none}',
    '#cfStage .cf-item{position:relative!important;top:auto!important;left:auto!important;flex:0 0 min(80vw,290px)!important;',
    'width:min(80vw,290px)!important;height:min(60vw,218px)!important;margin:0!important;scroll-snap-align:center!important;',
    'scroll-snap-stop:always;transform:none!important;opacity:1!important;filter:none!important;',
    'pointer-events:auto!important;will-change:auto!important}',
    '#cfStage .cf-card{transform:none!important;-webkit-box-reflect:none!important}',
    '.cf-arrow{top:135px!important;touch-action:manipulation;min-width:44px;min-height:44px}',
    '.cf-caption{min-height:0!important;height:auto!important;padding:14px 18px 36px!important;overflow:visible!important}',
    '.cf-title{overflow-wrap:anywhere;line-height:1.25}',
    '.cf-desc{height:auto!important;max-height:none!important;white-space:normal!important;overflow:visible!important}',
    '}'
  ].join('');
  document.head.append(style);
  const cards=()=>[...stage.querySelectorAll('.cf-item')];
  let lastScroll=0,queued=false;
  const updateActive=()=>{
    if (!mobile.matches) return false;
    const els=cards();if(!els.length)return false;
    const box=stage.getBoundingClientRect(),center=box.left+box.width/2;
    let nearest=0,distance=Infinity;
    els.forEach((el,i)=>{const r=el.getBoundingClientRect();const d=Math.abs(r.left+r.width/2-center);if(d<distance){nearest=i;distance=d}});
    if(typeof cfActive!=='undefined'&&cfActive!==nearest){
      cfActive=nearest;
      if(typeof cfUpdateCaption==='function')cfUpdateCaption();
      if(typeof updateContextualGuide==='function')updateContextualGuide();
    }
  };
  stage.addEventListener('scroll',()=>{
    lastScroll=performance.now();
    if(queued)return;queued=true;
    requestAnimationFrame(()=>{queued=false;updateActive()});
  },{passive:true});
  window.alignMobileGallery=(index, animate=true)=>{
    if (!mobile.matches) return false;
    const els=cards();if(!els.length)return false;
    const target=((index%els.length)+els.length)%els.length;
    if(typeof cfActive!=='undefined')cfActive=target;
    const sr=stage.getBoundingClientRect(),cr=els[target].getBoundingClientRect();
    stage.scrollTo({left:stage.scrollLeft+cr.left-sr.left-(sr.width-cr.width)/2,behavior:!animate || matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
    if(typeof cfUpdateCaption==='function')cfUpdateCaption();
    if(typeof updateContextualGuide==='function')updateContextualGuide();
    if (animate) mobileHaptic();
    return true;
  };
  mobile.addEventListener('change', () => {
    if (mobile.matches) window.alignMobileGallery(cfActive, false);
    else { stage.scrollLeft=0; cfLayout(); }
  });
  stage.addEventListener('click',e=>{
    if(!mobile.matches || performance.now()-lastScroll<350)return;
    const el=e.target.closest('.cf-item');if(!el)return;
    const index=Number(el.dataset.i);if(!Number.isInteger(index))return;
    if(typeof cfActive!=='undefined'&&index===cfActive){
      if(typeof cfOpen==='function')cfOpen(index);
    }else cfGoTo(index);
  });
  updateActive();
})();