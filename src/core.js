/* ---------------- language & currency ----------------
   UI text goes through L('English text', {params}); German comes from the DE dictionary.
   Content objects carry their German text in a `de` field (see content.js). Missing German
   strings are recorded in window.__mmMissing so tests can catch them. */
const THREE = AFRAME.THREE;
const BUILD = window.MM_BUILD || {};
const LOCALE_KEY = 'moneymoves-locale-v1';
let LANG = 'en', CUR = 'USD', NF = null;
(() => { try { const s = JSON.parse(localStorage.getItem(LOCALE_KEY) || 'null');
  if (s && (s.lang === 'en' || s.lang === 'de')){ LANG = s.lang; CUR = s.cur === 'EUR' ? 'EUR' : 'USD'; }
  else if (/^de\b/i.test(navigator.language || '')){ LANG = 'de'; CUR = 'EUR'; }
} catch(e){} })();
const MISSING = new Set(); window.__mmMissing = MISSING;
function numFmt(){ return NF || (NF = new Intl.NumberFormat(LANG === 'de' ? 'de-AT' : 'en-US', {style:'currency', currency:CUR, maximumFractionDigits:0, minimumFractionDigits:0})); }
const money = n => (n < 0 ? '−' : '') + numFmt().format(Math.abs(Math.round(+n || 0)));
const pct = r => Math.round(r*100) + (LANG === 'de' ? ' %' : '%');
const fmtTokens = s => String(s == null ? '' : s).replace(/\{\$(\d+)\}/g, (m, n) => money(+n));
function L(key, p){
  let s = key;
  if (LANG === 'de'){ const d = DE[key]; if (d == null) MISSING.add(key); else s = d; }
  s = fmtTokens(s);
  return p ? s.replace(/\{(\w+)\}/g, (m, k) => (p[k] !== undefined ? p[k] : m)) : s;
}
/** a content field in the current language */
const tx = (o, f) => fmtTokens(LANG === 'de' && o.de && o.de[f] != null ? o.de[f] : o[f]);
/** an {en, de} pair in the current language */
const pick = o => fmtTokens(LANG === 'de' && o.de != null ? o.de : o.en);
/** run fn with another UI language (used to build messages for a guest who reads a different language) */
function inLang(lang, fn){ lang = lang === 'de' ? 'de' : 'en'; if (lang === LANG) return fn();
  const sl = LANG, sn = NF; LANG = lang; NF = null; try { return fn(); } finally { LANG = sl; NF = sn; } }
function setLocale(lang, cur, persist = true){
  LANG = lang === 'de' ? 'de' : 'en'; CUR = cur === 'EUR' ? 'EUR' : 'USD'; NF = null;
  document.documentElement.lang = LANG;
  if (persist){ try { localStorage.setItem(LOCALE_KEY, JSON.stringify({lang:LANG, cur:CUR})); } catch(e){} }
}
function savedLocale(){ try { const s = JSON.parse(localStorage.getItem(LOCALE_KEY) || 'null'); if (s) return s; } catch(e){} return null; }
/** translate the static page: elements marked data-i18n / data-i18n-title */
function applyStatic(){
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-i18n]').forEach(el => { if (el.dataset.k == null) el.dataset.k = el.innerHTML.trim(); el.innerHTML = L(el.dataset.k);
    if (el.dataset.ic !== undefined) el.innerHTML = el.innerHTML.replace(/^(\S+)\s+/, '<span class="ic" aria-hidden="true">$1</span> '); });      // the icon gets its own line on phones
  document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = L(el.getAttribute('data-i18n-title')); el.setAttribute('aria-label', el.title); });
}
