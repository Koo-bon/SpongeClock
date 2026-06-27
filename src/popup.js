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

// 활성 탭에 주입되어 PiP 창을 열고 독립적으로 도는 함수 (외부 스코프 참조 금지).
function pipInject(data) {
  if (!('documentPictureInPicture' in window)) return Promise.resolve('unsupported');
  return window.documentPictureInPicture.requestWindow({ width: 480, height: 360 }).then(function (w) {
    var d = w.document;
    var st = d.createElement('style');
    st.textContent = data.css;
    (d.head || d.documentElement).appendChild(st);
    d.title = 'SpongeClock';
    var root = d.createElement('div');
    root.className = 'sc-timer pip';
    root.innerHTML =
      '<div class="sc-face"></div>' +
      '<div class="sc-time">--:--</div><div class="sc-caption"></div>';
    (d.body || d.documentElement).appendChild(root);
    var last = null;
    function phaseOf(ms) {
      if (ms <= 0) return 'done';
      if (ms <= 30000) return 'urgent';
      if (ms <= 120000) return 'warning';
      return 'calm';
    }
    function fmt(ms) {
      var o = ms < 0;
      var s = Math.ceil(Math.abs(ms) / 1000);
      var mm = String(Math.floor(s / 60)).padStart(2, '0');
      var ss = String(s % 60).padStart(2, '0');
      return (o ? '+' : '') + mm + ':' + ss;
    }
    function tick() {
      var running = data.endTs > 0;
      var ms = data.endTs - Date.now();
      var ph = running ? phaseOf(ms) : 'calm';
      var c = data.colors[ph];
      root.style.backgroundColor = c.bg;
      root.style.borderColor = c.border;
      root.style.color = c.text;
      if (last !== ph) { root.querySelector('.sc-face').innerHTML = data.faces[ph]; last = ph; }
      root.querySelector('.sc-caption').style.color = c.label;
      root.querySelector('.sc-time').textContent = running ? fmt(ms) : '--:--';
      root.querySelector('.sc-caption').textContent = running ? data.captions[ph] : '목표시각을 정하세요';
      root.className = 'sc-timer pip phase-' + ph;
    }
    tick();
    setInterval(tick, 250);
    return 'ok';
  }).catch(function (e) { return 'err:' + (e && e.message ? e.message : e); });
}

$('pipBtn').onclick = async () => {
  if (!hasChrome || !chrome.scripting) {
    $('note').textContent = '크게 보기는 설치된 확장에서만 동작합니다.';
    return;
  }
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || tab.id == null) {
      $('note').textContent = '활성 탭을 찾을 수 없어요.';
      return;
    }
    const data = {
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
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: pipInject,
      args: [data],
    });
    const r = results && results[0] && results[0].result;
    if (r === 'ok') {
      window.close();
    } else if (r === 'unsupported') {
      $('note').textContent = '크게 보기는 Chrome 116 이상에서 동작합니다.';
    } else if (typeof r === 'string' && r.indexOf('err:') === 0) {
      $('note').textContent = 'PiP 오류: ' + r.slice(4);
    } else {
      $('note').textContent = '이 페이지에선 열 수 없어요. 일반 웹페이지에서 시도해 주세요.';
    }
  } catch (e) {
    $('note').textContent = '이 페이지(새 탭·크롬 설정 등)에선 불가해요. 일반 웹페이지를 열고 다시 시도해 주세요.';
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
