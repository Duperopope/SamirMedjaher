'use strict';
(() => {
  const endpoint='https://rvhrabwwxpvhupctecfg.supabase.co/functions/v1/portfolio-events';
  const key='portfolio-analytics-consent-v1';
  let consent = false;
  try { consent = localStorage.getItem(key) === 'yes'; } catch { /* Optional, off by default. */ }
  let session=crypto.randomUUID?.()||'';
  let lastSection='';
  let lastProject='';
  let lastTime=Date.now();
  const send=(event_type,event_label,duration_seconds=null)=>{
    if(!consent||!session||!navigator.onLine)return;
    const data={opt_in:true,session_id:session,event_type,event_label:String(event_label).replace(/[^\p{L}\p{N} .:_\-]/gu,'').slice(0,100)||'unknown',page_path:location.pathname,duration_seconds};
    fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',headers:{'Content-Type':'text/plain'},body:JSON.stringify(data),keepalive:event_type==='page_hidden'}).catch(()=>{});
  };
  const container = document.getElementById('analytics-choice');
  if (container) {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.cssText = 'background:transparent;border:0;color:inherit;padding:8px 0;font:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:4px';
    const label = () => {
      const en = document.documentElement.lang === 'en';
      button.textContent = consent
        ? (en ? 'Disable visit statistics' : 'Désactiver les statistiques de visite')
        : (en ? 'Allow visit statistics' : 'Autoriser les statistiques de visite');
    };
    button.addEventListener('click', () => {
      consent = !consent;
      try { localStorage.setItem(key, consent ? 'yes' : 'no'); } catch { /* Only for this page. */ }
      label();
      if (consent) {
        lastTime = Date.now();
        lastSection = lastProject = '';
        send('page_view', 'portfolio');
        check();
      }
    });
    label();
    new MutationObserver(label).observe(document.documentElement, {attributes:true, attributeFilter:['lang']});
    container.appendChild(button);
  }
  const check=()=>{
    if(!consent)return;
    const nodes=['.portfolio-section','.cv-footer','.main-grid'].map(selector=>document.querySelector(selector)).filter(Boolean);
    const visible=nodes.find(n=>{const r=n.getBoundingClientRect();return r.top<innerHeight*.6&&r.bottom>innerHeight*.3});
    const section=visible?.classList.contains('portfolio-section')?'portfolio':visible?.classList.contains('main-grid')?'cv':'footer';
    if(section!==lastSection){lastSection=section;send('section_view',section)}
    if(section==='portfolio'){
      const active=document.querySelector('#cfStage .cf-item.active .cf-cardlabel b')?.textContent?.trim();
      if(active&&active!==lastProject){lastProject=active;send('project_view',active)}
    }
  };
  let queued=false;
  addEventListener('scroll',()=>{if(consent&&!queued){queued=true;requestAnimationFrame(()=>{queued=false;check()})}},{passive:true});
  document.getElementById('cfStage')?.addEventListener('click',()=>requestAnimationFrame(check));
  document.querySelectorAll('.cf-arrow').forEach(el=>el.addEventListener('click',()=>requestAnimationFrame(check)));
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href]');if(!a||!consent)return;
    try{const u=new URL(a.href);if(u.origin!==location.origin)send('outbound_click',u.hostname.replace(/[^\w.\-]/g,''))}catch{}
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='hidden'){send('page_hidden',lastSection||'portfolio',Math.min(3600,Math.floor((Date.now()-lastTime)/1000)))}
    else lastTime=Date.now();
  });
  if(consent){send('page_view','portfolio');check()}
})();
