// 下のタブと、その中の1段奥の画面（設定の各項目など）の切り替え。
const main = document.querySelector('main');
const pages = [...main.querySelectorAll('[data-page]')];
const subs = [...main.querySelectorAll('[data-sub-page]')];
const buttons = [...main.querySelectorAll('[data-tab]')];
const bar = main.querySelector('.tabbar');

function focusTitle(page) {
  page.scrollTop = 0;
  page.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
}

function announce() {
  window.dispatchEvent(new CustomEvent('planetes:page', { detail: { page: main.dataset.view, sub: main.dataset.sub || null } }));
}

export function closeSub() {
  if (!main.dataset.sub) return;
  for (const sub of subs) sub.hidden = true;
  main.dataset.sub = '';
  announce();
}

export function openTab(name) {
  const index = pages.findIndex(page => page.dataset.page === name);
  if (index < 0) return;
  const changed = main.dataset.view !== name;
  closeSub();
  main.dataset.view = name;
  pages.forEach((page, i) => { page.hidden = i !== index; });
  buttons.forEach(button => {
    if (button.dataset.tab === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  bar.style.setProperty('--tab', String(index));
  if (changed) {
    focusTitle(pages[index]);
    announce();
  } else pages[index].scrollTo({ top: 0, behavior: 'smooth' });
}

export function openSub(name) {
  const target = subs.find(sub => sub.dataset.subPage === name);
  if (!target) return;
  for (const sub of subs) sub.hidden = sub !== target;
  main.dataset.sub = name;
  focusTitle(target);
  announce();
}

main.addEventListener('click', event => {
  const button = event.target.closest('[data-tab], [data-open-sub], [data-back]');
  if (!button) return;
  if (button.dataset.tab) openTab(button.dataset.tab);
  else if (button.dataset.openSub) openSub(button.dataset.openSub);
  else {
    const from = main.dataset.sub;
    closeSub();
    main.querySelector('[data-open-sub="' + from + '"]')?.focus({ preventScroll: true });
  }
});
