import {
  injectStyles, buildRoot, renderTimer,
  stylesCSS, spongeSVG, PHASE_COLORS, PHASE_CAPTION,
} from './timer-view.js';
import { computeEndTimestamp } from './timer-core.js';

const ITEM_H = 36;
const $ = (id) => document.getElementById(id);
const hasChrome = typeof chrome !== 'undefined' && chrome.runtime;
const fontUrl = hasChrome ? chrome.runtime.getURL('src/fonts/chab.otf') : 'fonts/chab.otf';

injectStyles(document, fontUrl);
const timer = buildRoot(document, 'mini');
$('timerSlot').appendChild(timer);

function buildColumn(col, count) {
  let html = '<div class="pad"></div>';
  for (let i = 0; i < count; i++) {
    html += `<div class="item">${String(i).padStart(2, '0')}</div>`;
  }
  html += '<div class="pad"></div>';
  col.innerHTML = html;
}
const getValue = (col) => Math.max(0, Math.round(col.scrollTop / ITEM_H));
const setValue = (col, v) => { col.scrollTop = v * ITEM_H; };

buildColumn($('hourCol'), 24);
buildColumn($('minCol'), 60);

let endTs = 0;

function persist() {
  if (hasChrome) chrome.storage.local.set({ spongeclock: { endTs } });
}

function recompute() {
  endTs = computeEndTimestamp('clock', { hours: getValue($('hourCol')), minutes: getValue($('minCol')) }, Date.now());
  persist();
}

let scrollTimer = null;
function onScroll() {
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(recompute, 160);
}

function attachColumn(col) {
  col.addEventListener('scroll', onScroll);
  // 휠 한 노치당 한 칸씩 부드럽게 (popup 전체 스크롤 방지)
  col.addEventListener('wheel', (e) => {
    e.preventDefault();
    col.scrollBy({ top: Math.sign(e.deltaY) * ITEM_H, behavior: 'smooth' });
  }, { passive: false });
  // 항목 클릭 시 그 값으로 선택
  col.addEventListener('click', (e) => {
    const item = e.target.closest('.item');
    if (!item) return;
    const idx = Array.prototype.indexOf.call(col.querySelectorAll('.item'), item);
    if (idx >= 0) col.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' });
  });
}
attachColumn($('hourCol'));
attachColumn($('minCol'));

function tick() {
  renderTimer(timer, endTs - Date.now(), endTs > 0);
}
setInterval(tick, 250);

$('pipBtn').onclick = async () => {
  if (!('documentPictureInPicture' in window)) {
    $('note').textContent = '크게 보기는 Chrome 116 이상에서 동작합니다.';
    return;
  }
  try {
    const w = await window.documentPictureInPicture.requestWindow({ width: 480, height: 360 });
    w.__SPONGE = {
      endTs,
      css: stylesCSS(fontUrl),
      faces: {
        calm: spongeSVG('calm'),
        warning: spongeSVG('warning'),
        urgent: spongeSVG('urgent'),
        done: spongeSVG('done'),
      },
      colors: PHASE_COLORS,
      captions: PHASE_CAPTION,
    };
    const s = w.document.createElement('script');
    s.src = hasChrome ? chrome.runtime.getURL('src/pip.js') : 'pip.js';
    (w.document.body || w.document.documentElement).appendChild(s);
  } catch (e) {
    $('note').textContent = 'PiP 오류: ' + (e && e.message ? e.message : e);
  }
};

function init(stored) {
  let h, m;
  if (stored && stored.endTs && stored.endTs > Date.now()) {
    const d = new Date(stored.endTs);
    h = d.getHours();
    m = d.getMinutes();
  } else {
    const d = new Date(Date.now() + 10 * 60 * 1000);
    h = d.getHours();
    m = d.getMinutes();
  }
  setValue($('hourCol'), h);
  setValue($('minCol'), m);
  recompute();
  tick();
}

if (hasChrome) {
  chrome.storage.local.get('spongeclock', (o) => init(o?.spongeclock));
} else {
  init(null);
}
