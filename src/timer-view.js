import { getPhase, formatRemaining } from './timer-core.js';

export const PHASE_COLORS = {
  calm:    { bg: '#E9F542', border: '#BBD400', text: '#3d4a00', label: '#5a6b00' },
  warning: { bg: '#FAC775', border: '#EF9F27', text: '#633806', label: '#854F0B' },
  urgent:  { bg: '#E24B4A', border: '#A32D2D', text: '#ffffff', label: '#fbe2e2' },
  done:    { bg: '#501313', border: '#E24B4A', text: '#ffffff', label: '#F09595' },
};

export const PHASE_CAPTION = {
  calm: '목표 시간까지',
  warning: '슬슬 마무리',
  urgent: '곧 종료!',
  done: '초과',
};

export function spongeSVG(phase) {
  const body = { calm: '#E9F542', warning: '#FAC775', urgent: '#E24B4A', done: '#6a0f0f' }[phase];
  const border = { calm: '#BBD400', warning: '#EF9F27', urgent: '#A32D2D', done: '#E24B4A' }[phase];
  const holes = `
    <circle cx="28" cy="30" r="3" fill="rgba(0,0,0,.12)"/>
    <circle cx="74" cy="60" r="3.5" fill="rgba(0,0,0,.12)"/>
    <circle cx="24" cy="62" r="2.5" fill="rgba(0,0,0,.1)"/>
    <circle cx="78" cy="28" r="2.5" fill="rgba(0,0,0,.1)"/>`;
  let brows = '', eyes, mouth, sweat = '';
  if (phase === 'calm') {
    eyes = '<circle cx="38" cy="40" r="4" fill="#2a2a2a"/><circle cx="62" cy="40" r="4" fill="#2a2a2a"/>';
    mouth = '<path d="M40 54 Q50 62 60 54" stroke="#2a2a2a" stroke-width="3" fill="none" stroke-linecap="round"/>';
  } else if (phase === 'warning') {
    eyes = '<circle cx="38" cy="40" r="5" fill="#2a2a2a"/><circle cx="62" cy="40" r="5" fill="#2a2a2a"/>';
    brows = '<path d="M31 30 L45 32" stroke="#3a2400" stroke-width="2.5" stroke-linecap="round"/><path d="M69 30 L55 32" stroke="#3a2400" stroke-width="2.5" stroke-linecap="round"/>';
    mouth = '<ellipse cx="50" cy="56" rx="5" ry="6" fill="#5a2a00"/>';
    sweat = '<path d="M75 36 c-4,6 -4,10 0,10 c4,0 4,-4 0,-10 z" fill="#7cc6ff"/>';
  } else if (phase === 'urgent') {
    eyes = '<circle cx="37" cy="39" r="9" fill="#fff" stroke="#2a2a2a" stroke-width="2"/><circle cx="37" cy="41" r="3.5" fill="#2a2a2a"/><circle cx="63" cy="39" r="9" fill="#fff" stroke="#2a2a2a" stroke-width="2"/><circle cx="63" cy="41" r="3.5" fill="#2a2a2a"/>';
    brows = '<path d="M28 26 L45 31" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M72 26 L55 31" stroke="#fff" stroke-width="3" stroke-linecap="round"/>';
    mouth = '<ellipse cx="50" cy="60" rx="8" ry="10" fill="#3a0000"/>';
    sweat = '<path d="M77 30 c-4,6 -4,10 0,10 c4,0 4,-4 0,-10 z" fill="#7cc6ff"/><path d="M21 36 c-4,6 -4,10 0,10 c4,0 4,-4 0,-10 z" fill="#7cc6ff"/>';
  } else {
    eyes = '<path d="M31 34 L43 46 M43 34 L31 46" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><path d="M57 34 L69 46 M69 34 L57 46" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>';
    mouth = '<ellipse cx="50" cy="62" rx="10" ry="9" fill="#1a0000"/>';
    sweat = '<path d="M79 28 c-4,6 -4,10 0,10 c4,0 4,-4 0,-10 z" fill="#7cc6ff"/>';
  }
  return `<svg viewBox="0 0 100 90" xmlns="http://www.w3.org/2000/svg">
    <rect x="10" y="15" width="80" height="62" rx="20" fill="${body}" stroke="${border}" stroke-width="4"/>
    ${holes}${brows}${eyes}${mouth}${sweat}
  </svg>`;
}

export function stylesCSS(fontUrl) {
  return `
    @font-face { font-family:'ChabTimer'; src:url('${fontUrl}') format('opentype'); font-display:swap; }
    html, body { margin:0; }
    .sc-timer {
      box-sizing:border-box; text-align:center;
      font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      color:#3d4a00; background-color:#E9F542;
      background-image:
        radial-gradient(circle at 12% 22%, rgba(0,0,0,.05) 0 2.5px, transparent 3.5px),
        radial-gradient(circle at 30% 70%, rgba(0,0,0,.04) 0 2px, transparent 3px),
        radial-gradient(circle at 48% 30%, rgba(0,0,0,.045) 0 2px, transparent 3px),
        radial-gradient(circle at 62% 78%, rgba(0,0,0,.04) 0 3px, transparent 4px),
        radial-gradient(circle at 80% 20%, rgba(0,0,0,.05) 0 2px, transparent 3px),
        radial-gradient(circle at 88% 55%, rgba(0,0,0,.04) 0 2.5px, transparent 3.5px),
        radial-gradient(circle at 18% 50%, rgba(0,0,0,.035) 0 2px, transparent 3px),
        radial-gradient(circle at 40% 90%, rgba(0,0,0,.04) 0 2px, transparent 3px),
        radial-gradient(circle at 70% 45%, rgba(0,0,0,.035) 0 2px, transparent 3px),
        radial-gradient(circle at 92% 86%, rgba(0,0,0,.04) 0 2px, transparent 3px),
        radial-gradient(circle at 8% 82%, rgba(0,0,0,.04) 0 2px, transparent 3px),
        radial-gradient(circle at 55% 12%, rgba(0,0,0,.035) 0 2px, transparent 3px);
      transition: background-color .4s, border-color .4s, color .4s;
    }
    .sc-timer .sc-face { display:block; margin:0 auto; }
    .sc-timer .sc-time {
      font-family:'ChabTimer', sans-serif; font-weight:400; line-height:1;
      font-variant-numeric:tabular-nums; letter-spacing:0; white-space:nowrap;
    }

    .sc-timer.mini { width:214px; padding:10px 8px; border-radius:18px; box-shadow:0 1px 6px rgba(0,0,0,.08); }
    .sc-timer.mini .sc-face { width:72px; }
    .sc-timer.mini .sc-time { font-size:40px; }
    .sc-timer.mini .sc-caption { font-size:12px; margin-top:8px; }

    .sc-timer.pip {
      width:100vw; height:100vh; border:none; overflow:hidden;
      display:flex; flex-direction:column; align-items:center; justify-content:center;
    }
    .sc-timer.pip .sc-face { width:30vmin; margin-bottom:1vmin; }
    .sc-timer.pip .sc-time { font-size:26vmin; }
    .sc-timer.pip .sc-caption { font-size:4.2vmin; margin-top:1vmin; }

    @keyframes sc-pulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.04)} }
    @keyframes sc-shake { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-3px)} 75%{transform:translateX(3px)} }
    @keyframes sc-blink { 0%,100%{opacity:1} 50%{opacity:.4} }
    .sc-timer.phase-warning .sc-face { animation:sc-pulse 1.2s ease-in-out infinite; }
    .sc-timer.phase-urgent .sc-face { animation:sc-shake .4s ease-in-out infinite; }
    .sc-timer.phase-done { animation:sc-blink .8s step-start infinite; }
  `;
}

export function injectStyles(doc, fontUrl) {
  if (doc.getElementById('spongeclock-style')) return;
  const style = doc.createElement('style');
  style.id = 'spongeclock-style';
  style.textContent = stylesCSS(fontUrl);
  (doc.head || doc.documentElement).appendChild(style);
}

export function buildRoot(doc, sizeClass) {
  const el = doc.createElement('div');
  el.className = 'sc-timer ' + sizeClass;
  el.dataset.size = sizeClass;
  el.innerHTML = `
    <div class="sc-face"></div>
    <div class="sc-time">--:--</div>
    <div class="sc-caption"></div>
  `;
  return el;
}

export function renderTimer(root, remainingMs, running) {
  const phase = running ? getPhase(remainingMs) : 'calm';
  const c = PHASE_COLORS[phase];
  root.style.backgroundColor = c.bg;
  root.style.borderColor = c.border;
  root.style.color = c.text;
  if (root.dataset.facePhase !== phase) {
    root.querySelector('.sc-face').innerHTML = spongeSVG(phase);
    root.dataset.facePhase = phase;
  }
  root.querySelector('.sc-caption').style.color = c.label;
  root.querySelector('.sc-time').textContent = running ? formatRemaining(remainingMs) : '--:--';
  root.querySelector('.sc-caption').textContent =
    running ? (PHASE_CAPTION[phase] || '') : '목표시각을 정하세요';
  root.className = 'sc-timer ' + root.dataset.size + ' phase-' + phase;
}
