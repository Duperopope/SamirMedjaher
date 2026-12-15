'use strict';
// Projects are readable without scripts, including direct links into the list.
const filters = document.querySelector('.filters');
if (filters) {
  const entries = Array.from(document.querySelectorAll('.entry'));
  const buttons = Array.from(filters.querySelectorAll('button'));
  const en = document.documentElement.lang === 'en';
  function select(category) {
    for (const button of buttons) button.setAttribute('aria-pressed',String(button.dataset.filter === category));
    let count = 0;
    for (const article of entries) {
      article.hidden = category !== 'all' && article.dataset.category !== category;
      if (!article.hidden) count++;
    }
    const label = en ? 'project' : 'projet';
    document.querySelector('#count').textContent = count + ' ' + label + (count === 1 ? '' : 's');
  }
  filters.hidden = false;
  select('all');
  for (const button of buttons) button.addEventListener('click', () => {
    select(button.dataset.filter);
    if (location.hash) history.replaceState(null,'',location.pathname + location.search);
  });
  window.addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.hidden && entries.includes(target)) {
      select('all');
      target.scrollIntoView();
    }
  });
}
