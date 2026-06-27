/* PiP 창 안에서 독립적으로 도는 타이머 (classic script, import 없음).
   캐릭터 SVG·스타일·색상·캡션은 popup이 window.__SPONGE 로 넘겨준다. */
(function () {
  var S = window.__SPONGE;
  if (!S) return;

  var style = document.createElement('style');
  style.textContent = S.css;
  (document.head || document.documentElement).appendChild(style);
  document.title = 'SpongeClock';

  var root = document.createElement('div');
  root.className = 'sc-timer pip';
  root.innerHTML =
    '<div class="sc-face"></div>' +
    '<div class="sc-logo">SPONGE CLUB</div>' +
    '<div class="sc-time">--:--</div>' +
    '<div class="sc-caption"></div>';
  (document.body || document.documentElement).appendChild(root);

  var endTs = S.endTs;
  var lastPhase = null;

  function phaseOf(ms) {
    if (ms <= 0) return 'done';
    if (ms <= 30000) return 'urgent';
    if (ms <= 120000) return 'warning';
    return 'calm';
  }
  function fmt(ms) {
    var over = ms < 0;
    var s = Math.ceil(Math.abs(ms) / 1000);
    var mm = String(Math.floor(s / 60)).padStart(2, '0');
    var ss = String(s % 60).padStart(2, '0');
    return (over ? '+' : '') + mm + ':' + ss;
  }
  function tick() {
    var running = endTs > 0;
    var ms = endTs - Date.now();
    var ph = running ? phaseOf(ms) : 'calm';
    var c = S.colors[ph];
    root.style.backgroundColor = c.bg;
    root.style.borderColor = c.border;
    root.style.color = c.text;
    if (lastPhase !== ph) {
      root.querySelector('.sc-face').innerHTML = S.faces[ph];
      lastPhase = ph;
    }
    root.querySelector('.sc-logo').style.color = c.label;
    root.querySelector('.sc-caption').style.color = c.label;
    root.querySelector('.sc-time').textContent = running ? fmt(ms) : '--:--';
    root.querySelector('.sc-caption').textContent =
      running ? S.captions[ph] : '목표시각을 정하세요';
    root.className = 'sc-timer pip phase-' + ph;
  }
  tick();
  setInterval(tick, 250);

  // popup이 닫힌 뒤에도 목표 시각이 바뀌면 따라가도록 (스토리지 가능 시)
  try {
    if (window.chrome && chrome.storage && chrome.storage.local) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === 'local' && changes.spongeclock && changes.spongeclock.newValue &&
            changes.spongeclock.newValue.endTs) {
          endTs = changes.spongeclock.newValue.endTs;
        }
      });
    }
  } catch (e) { /* storage 불가 환경은 무시 */ }
})();
