import { injectStyles, buildRoot, renderTimer } from './timer-view.js';

const cfg = window.__SPONGE || { endTs: 0, fontUrl: '' };
let endTs = cfg.endTs;

injectStyles(document, cfg.fontUrl);
document.title = 'SpongeClock';

const timer = buildRoot(document, 'pip');
document.body.appendChild(timer);

function tick() {
  renderTimer(timer, endTs - Date.now(), endTs > 0);
}
tick();
setInterval(tick, 250);

// popup이 닫힌 뒤에도 시각이 바뀌면 따라가도록(스토리지 사용 가능 시)
if (globalThis.chrome?.storage?.local) {
  chrome.storage.local.get('spongeclock', (o) => {
    if (o?.spongeclock?.endTs) endTs = o.spongeclock.endTs;
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.spongeclock?.newValue?.endTs) {
      endTs = changes.spongeclock.newValue.endTs;
    }
  });
}
