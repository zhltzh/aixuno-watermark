import { applyStaticTexts, getLang, setLang, LANGUAGES } from './i18n.js';
import { renderNetwork, renderFooterSites } from './network.js';

export function initPage(currentSite) {
  renderNetwork(currentSite);
  renderFooterSites();
  applyStaticTexts();
  renderLangSwitch();
  bindHeroCtaFocus();
}

// 首屏 CTA：滚动到操作区并聚焦上传框，减少一次无效点击
function bindHeroCtaFocus() {
  document.querySelectorAll('a[href="#workspace"]').forEach((cta) => {
    cta.addEventListener('click', () => {
      const dropzone = document.getElementById('dropzone');
      if (!dropzone) return;
      dropzone.focus({ preventScroll: true });
      dropzone.classList.add('dropzone--pulse');
      setTimeout(() => dropzone.classList.remove('dropzone--pulse'), 1200);
    });
  });
}

function renderLangSwitch() {
  const host = document.getElementById('lang-switch');
  if (!host) return;
  const ICON_GLOBE =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';
  const ICON_CHEVRON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  const render = () => {
    const current = LANGUAGES.find((l) => l.id === getLang()) || LANGUAGES[0];
    host.classList.add('lang-switch');
    host.setAttribute('aria-label', 'Language');
    host.innerHTML = `
      <button class="lang-switch__btn" type="button" aria-haspopup="true">
        ${ICON_GLOBE}<span class="lang-switch__label">${current.label}</span>${ICON_CHEVRON}
      </button>
      <div class="lang-switch__menu">
        ${LANGUAGES.map((l) =>
          l.id === getLang()
            ? `<span class="lang-switch__item is-current" aria-current="true">${l.label}</span>`
            : `<button type="button" class="lang-switch__item" data-lang="${l.id}" aria-label="Switch to ${l.label}">${l.label}</button>`,
        ).join('')}
      </div>`;
    host.querySelectorAll('.lang-switch__item[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => setLang(btn.getAttribute('data-lang')));
    });
  };
  render();
  window.addEventListener('langchange', render);
}

let toastTimer = 0;

export function showToast(message, ms = 2800) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, ms);
}

export function setBusy(on, text) {
  const el = document.getElementById('busy');
  if (!el) return;
  if (text != null) {
    const t = el.querySelector('#busy-text');
    if (t) t.textContent = text;
  }
  el.hidden = !on;
}
