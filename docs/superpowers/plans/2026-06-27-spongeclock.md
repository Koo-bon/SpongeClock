# SpongeClock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 발표 화면 위에 떠 있는 플로팅 타이머를 제공하는 Manifest V3 크롬 익스텐션을 만든다. 목표 시각/지속 시간 두 모드를 지원하고, 남은 시간에 따라 색·애니메이션이 변하며, 스펀지(노랑·연두) 디자인을 입힌다.

**Architecture:** 순수 시간 로직(`timer-core.js`, ES module)을 background service worker와 Node 테스트가 공유한다. background가 단일 source of truth로 매초 남은 시간·단계를 계산해 모든 탭의 content script(오버레이)와 popup으로 broadcast한다. content script는 계산 없이 렌더링/드래그만 담당한다.

**Tech Stack:** Vanilla JS (ES modules), Chrome Extension Manifest V3, `chrome.storage.local`, `chrome.alarms`/setInterval, Node.js 내장 test runner(`node --test`, 의존성 0).

## Global Constraints

- Manifest V3. service worker는 `"type": "module"`로 선언해 ES import 사용.
- 외부 라이브러리/빌드 도구 없음 — vanilla JS only, 의존성 0.
- 단계 임계값(상수): 여유 > 120000ms, 주의 ≤ 120000ms, 임박 ≤ 30000ms, 종료 ≤ 0ms.
- 단계 식별자 문자열: `'calm'`, `'warning'`, `'urgent'`, `'done'`.
- 색상: 여유 `#E9F542`, 주의 `#FAC775`, 임박 `#E24B4A`, 종료 `#501313`(테두리 `#E24B4A`).
- 시간 표시는 `mm:ss` 고정폭(tabular-nums). 종료 후에는 `+mm:ss` 초과 표기.
- 상태 객체 키: `{ mode, endTimestamp, durationMs, isRunning, isPaused, pausedRemainingMs, overlayVisible, overlayPosition }`.
- 모드 식별자: `'clock'`(목표 시각), `'duration'`(지속 시간).
- storage 키 이름: `'spongeclock'` 하나에 상태 객체 전체를 저장.

---

### Task 1: 프로젝트 스캐폴드 + 순수 시간 로직 (테스트 포함)

**Files:**
- Create: `manifest.json`
- Create: `src/timer-core.js`
- Create: `test/timer-core.test.js`
- Create: `package.json`

**Interfaces:**
- Consumes: 없음 (첫 태스크)
- Produces (이후 태스크가 import):
  - `export const PHASE = { CALM: 'calm', WARNING: 'warning', URGENT: 'urgent', DONE: 'done' }`
  - `export const THRESHOLDS = { warning: 120000, urgent: 30000 }`
  - `export const PHASE_COLORS` — `{ calm: {...}, warning: {...}, urgent: {...}, done: {...} }`, 각 값은 `{ bg, border, text }`
  - `export function computeEndTimestamp(mode, input, now)` → `number` (mode `'duration'`: input은 durationMs, 반환 `now + durationMs`; mode `'clock'`: input은 `{ hours, minutes }`, 반환 오늘 그 시각의 timestamp, 이미 지났으면 다음날)
  - `export function computeRemainingMs(state, now)` → `number` (paused면 `state.pausedRemainingMs`, 아니면 `state.endTimestamp - now`; 음수 가능)
  - `export function getPhase(remainingMs)` → PHASE 값 중 하나
  - `export function formatRemaining(remainingMs)` → `string` (`mm:ss`, remainingMs<0이면 `+mm:ss`)

- [ ] **Step 1: package.json 작성**

```json
{
  "name": "spongeclock",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
```

- [ ] **Step 2: 실패하는 테스트 작성**

`test/timer-core.test.js`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PHASE,
  computeEndTimestamp,
  computeRemainingMs,
  getPhase,
  formatRemaining,
} from '../src/timer-core.js';

test('computeEndTimestamp duration mode adds durationMs to now', () => {
  const now = 1_000_000;
  assert.equal(computeEndTimestamp('duration', 600_000, now), 1_600_000);
});

test('computeEndTimestamp clock mode returns today target when still ahead', () => {
  const now = new Date(2026, 5, 27, 10, 0, 0).getTime();
  const end = computeEndTimestamp('clock', { hours: 15, minutes: 0 }, now);
  assert.equal(end, new Date(2026, 5, 27, 15, 0, 0).getTime());
});

test('computeEndTimestamp clock mode rolls to next day when target passed', () => {
  const now = new Date(2026, 5, 27, 16, 0, 0).getTime();
  const end = computeEndTimestamp('clock', { hours: 15, minutes: 0 }, now);
  assert.equal(end, new Date(2026, 5, 28, 15, 0, 0).getTime());
});

test('computeRemainingMs uses endTimestamp when running', () => {
  const state = { isPaused: false, endTimestamp: 5000 };
  assert.equal(computeRemainingMs(state, 2000), 3000);
});

test('computeRemainingMs uses pausedRemainingMs when paused', () => {
  const state = { isPaused: true, pausedRemainingMs: 7777, endTimestamp: 5000 };
  assert.equal(computeRemainingMs(state, 9_999_999), 7777);
});

test('getPhase classifies by thresholds', () => {
  assert.equal(getPhase(200_000), PHASE.CALM);
  assert.equal(getPhase(120_001), PHASE.CALM);
  assert.equal(getPhase(120_000), PHASE.WARNING);
  assert.equal(getPhase(30_001), PHASE.WARNING);
  assert.equal(getPhase(30_000), PHASE.URGENT);
  assert.equal(getPhase(1), PHASE.URGENT);
  assert.equal(getPhase(0), PHASE.DONE);
  assert.equal(getPhase(-5000), PHASE.DONE);
});

test('formatRemaining renders mm:ss zero-padded', () => {
  assert.equal(formatRemaining(504_000), '08:24');
  assert.equal(formatRemaining(5_000), '00:05');
  assert.equal(formatRemaining(0), '00:00');
});

test('formatRemaining renders +mm:ss when over time', () => {
  assert.equal(formatRemaining(-42_000), '+00:42');
  assert.equal(formatRemaining(-65_000), '+01:05');
});
```

- [ ] **Step 3: 테스트 실행 → 실패 확인**

Run: `node --test`
Expected: FAIL — `Cannot find module '../src/timer-core.js'` 또는 export 없음.

- [ ] **Step 4: timer-core.js 구현**

`src/timer-core.js`:

```js
export const PHASE = {
  CALM: 'calm',
  WARNING: 'warning',
  URGENT: 'urgent',
  DONE: 'done',
};

export const THRESHOLDS = { warning: 120_000, urgent: 30_000 };

export const PHASE_COLORS = {
  calm:    { bg: '#E9F542', border: '#BBD400', text: '#3d4a00' },
  warning: { bg: '#FAC775', border: '#EF9F27', text: '#633806' },
  urgent:  { bg: '#E24B4A', border: '#A32D2D', text: '#ffffff' },
  done:    { bg: '#501313', border: '#E24B4A', text: '#ffffff' },
};

export function computeEndTimestamp(mode, input, now) {
  if (mode === 'duration') {
    return now + input;
  }
  // mode === 'clock', input = { hours, minutes }
  const d = new Date(now);
  const target = new Date(
    d.getFullYear(), d.getMonth(), d.getDate(),
    input.hours, input.minutes, 0, 0,
  );
  if (target.getTime() <= now) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

export function computeRemainingMs(state, now) {
  if (state.isPaused) return state.pausedRemainingMs;
  return state.endTimestamp - now;
}

export function getPhase(remainingMs) {
  if (remainingMs <= 0) return PHASE.DONE;
  if (remainingMs <= THRESHOLDS.urgent) return PHASE.URGENT;
  if (remainingMs <= THRESHOLDS.warning) return PHASE.WARNING;
  return PHASE.CALM;
}

export function formatRemaining(remainingMs) {
  const over = remainingMs < 0;
  const totalSec = Math.ceil(Math.abs(remainingMs) / 1000);
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return `${over ? '+' : ''}${mm}:${ss}`;
}
```

참고: `formatRemaining`은 `Math.ceil`을 써서 504_000ms→`08:24`가 되도록 한다(남은 8분24초가 그대로 보이게). 0ms는 `00:00`.

- [ ] **Step 5: 테스트 실행 → 통과 확인**

Run: `node --test`
Expected: PASS — 8 tests passing.

- [ ] **Step 6: manifest.json 작성**

```json
{
  "manifest_version": 3,
  "name": "SpongeClock",
  "version": "1.0.0",
  "description": "발표용 스펀지 타이머 — 지정 시간까지 남은 시간을 화면 위에 띄우고, 다가올수록 색이 변합니다.",
  "permissions": ["storage", "alarms", "scripting"],
  "host_permissions": ["<all_urls>"],
  "background": {
    "service_worker": "src/background.js",
    "type": "module"
  },
  "action": {
    "default_popup": "src/popup.html",
    "default_title": "SpongeClock"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["src/content.js"],
      "run_at": "document_idle"
    }
  ]
}
```

참고: `src/background.js`, `src/popup.html`, `src/content.js`는 이후 태스크에서 생성한다. 이 단계에서는 manifest만 작성하고 확장 로드는 Task 2 이후에 검증한다.

- [ ] **Step 7: Commit**

```bash
git init
git add manifest.json package.json src/timer-core.js test/timer-core.test.js
git commit -m "feat: scaffold extension and tested timer-core logic"
```

---

### Task 2: Background service worker (상태 관리 · 틱 · broadcast)

**Files:**
- Create: `src/background.js`
- Create: `src/messages.js`

**Interfaces:**
- Consumes (from Task 1): `computeEndTimestamp`, `computeRemainingMs`, `getPhase`, `formatRemaining` from `./timer-core.js`
- Produces:
  - `src/messages.js` exports `export const MSG = { START: 'start', PAUSE: 'pause', RESUME: 'resume', RESET: 'reset', TOGGLE_OVERLAY: 'toggleOverlay', SET_POSITION: 'setPosition', GET_STATE: 'getState', TICK: 'tick' }` 와 `export const STORAGE_KEY = 'spongeclock'` 와 `export const DEFAULT_STATE`
  - background는 다음 메시지를 처리: START `{ mode, input }`, PAUSE, RESUME, RESET, TOGGLE_OVERLAY, SET_POSITION `{ position }`, GET_STATE
  - background가 broadcast하는 TICK 메시지 payload: `{ type: MSG.TICK, remainingMs, phase, displayText, isRunning, isPaused, overlayVisible, overlayPosition }`

- [ ] **Step 1: messages.js 작성 (공유 상수)**

`src/messages.js`:

```js
export const STORAGE_KEY = 'spongeclock';

export const MSG = {
  START: 'start',
  PAUSE: 'pause',
  RESUME: 'resume',
  RESET: 'reset',
  TOGGLE_OVERLAY: 'toggleOverlay',
  SET_POSITION: 'setPosition',
  GET_STATE: 'getState',
  TICK: 'tick',
};

export const DEFAULT_STATE = {
  mode: 'duration',
  endTimestamp: 0,
  durationMs: 600_000,
  isRunning: false,
  isPaused: false,
  pausedRemainingMs: 0,
  overlayVisible: true,
  overlayPosition: { top: 24, right: 24 },
};
```

- [ ] **Step 2: background.js 구현**

`src/background.js`:

```js
import {
  computeEndTimestamp,
  computeRemainingMs,
  getPhase,
  formatRemaining,
} from './timer-core.js';
import { STORAGE_KEY, MSG, DEFAULT_STATE } from './messages.js';

async function loadState() {
  const obj = await chrome.storage.local.get(STORAGE_KEY);
  return { ...DEFAULT_STATE, ...(obj[STORAGE_KEY] || {}) };
}

async function saveState(state) {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

function buildTick(state, now) {
  const remainingMs = state.isRunning
    ? computeRemainingMs(state, now)
    : (state.mode === 'duration' ? state.durationMs : 0);
  return {
    type: MSG.TICK,
    remainingMs,
    phase: getPhase(remainingMs),
    displayText: formatRemaining(remainingMs),
    isRunning: state.isRunning,
    isPaused: state.isPaused,
    overlayVisible: state.overlayVisible,
    overlayPosition: state.overlayPosition,
  };
}

async function broadcast() {
  const state = await loadState();
  const tick = buildTick(state, Date.now());
  // popup
  chrome.runtime.sendMessage(tick).catch(() => {});
  // every tab's content script
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (tab.id != null) {
      chrome.tabs.sendMessage(tab.id, tick).catch(() => {});
    }
  }
}

function startTicking() {
  chrome.alarms.create('tick', { periodInMinutes: 1 / 60 });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'tick') broadcast();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    const state = await loadState();
    switch (msg.type) {
      case MSG.START: {
        state.mode = msg.mode;
        if (msg.mode === 'duration') state.durationMs = msg.input;
        state.endTimestamp = computeEndTimestamp(msg.mode, msg.input, Date.now());
        state.isRunning = true;
        state.isPaused = false;
        await saveState(state);
        startTicking();
        break;
      }
      case MSG.PAUSE: {
        state.pausedRemainingMs = computeRemainingMs(state, Date.now());
        state.isPaused = true;
        await saveState(state);
        break;
      }
      case MSG.RESUME: {
        state.endTimestamp = Date.now() + state.pausedRemainingMs;
        state.isPaused = false;
        await saveState(state);
        break;
      }
      case MSG.RESET: {
        state.isRunning = false;
        state.isPaused = false;
        state.endTimestamp = 0;
        state.pausedRemainingMs = 0;
        await saveState(state);
        chrome.alarms.clear('tick');
        break;
      }
      case MSG.TOGGLE_OVERLAY: {
        state.overlayVisible = !state.overlayVisible;
        await saveState(state);
        break;
      }
      case MSG.SET_POSITION: {
        state.overlayPosition = msg.position;
        await saveState(state);
        break;
      }
    }
    await broadcast();
    sendResponse(buildTick(await loadState(), Date.now()));
  })();
  return true; // async sendResponse
});

chrome.runtime.onStartup.addListener(async () => {
  const state = await loadState();
  if (state.isRunning && !state.isPaused) startTicking();
});
```

- [ ] **Step 3: 확장 로드 후 background 수동 검증**

1. Chrome에서 `chrome://extensions` → 개발자 모드 ON → "압축해제된 확장 프로그램 로드" → 프로젝트 폴더 선택.
2. 확장 카드의 "서비스 워커" 링크 클릭 → DevTools 콘솔 열기.
3. 콘솔에 입력:

```js
chrome.runtime.sendMessage({ type: 'start', mode: 'duration', input: 60000 }, r => console.log(r));
```

Expected: 응답 객체에 `remainingMs`가 약 60000, `phase: 'urgent'`(60s<120s이므로 warning? 60000≤120000 → warning), `displayText: '01:00'` 출력. (정정: 60000ms는 warning 단계)
4. 몇 초 뒤 다시:

```js
chrome.storage.local.get('spongeclock', r => console.log(r));
```

Expected: 저장된 상태에 `isRunning: true`, `endTimestamp`가 미래 timestamp.

- [ ] **Step 4: Commit**

```bash
git add src/background.js src/messages.js
git commit -m "feat: background time engine with state, ticking, broadcast"
```

---

### Task 3: Content script 플로팅 오버레이 (렌더 · 드래그 · 단계 스타일)

**Files:**
- Create: `src/content.js`

**Interfaces:**
- Consumes (from Task 2): TICK 메시지 payload `{ type, remainingMs, phase, displayText, isRunning, isPaused, overlayVisible, overlayPosition }`; 명령 메시지 상수는 문자열 리터럴로 직접 사용(content script는 ES import 불가하므로 `MSG` 상수를 import하지 않고 `'setPosition'`, `'getState'` 문자열을 직접 사용).
- Produces: 화면 위 오버레이 DOM. background로 `{ type: 'setPosition', position: {top, right} }`, `{ type: 'getState' }` 전송.

참고: content script는 ES module을 import할 수 없으므로 색상/문자열을 이 파일 안에 자체 정의한다(중복 최소화를 위해 색상은 phase→hex 매핑만 둔다). 단계 판정·시간 계산은 절대 하지 않고 background가 보낸 값만 렌더한다.

- [ ] **Step 1: content.js 구현**

`src/content.js`:

```js
const PHASE_COLORS = {
  calm:    { bg: '#E9F542', border: '#BBD400', text: '#3d4a00', label: '#5a6b00' },
  warning: { bg: '#FAC775', border: '#EF9F27', text: '#633806', label: '#854F0B' },
  urgent:  { bg: '#E24B4A', border: '#A32D2D', text: '#ffffff', label: '#fbe2e2' },
  done:    { bg: '#501313', border: '#E24B4A', text: '#ffffff', label: '#F09595' },
};

const PHASE_CAPTION = {
  calm: '발표 종료까지',
  warning: '슬슬 마무리',
  urgent: '곧 종료!',
  done: '초과',
};

const ROOT_ID = 'spongeclock-overlay-root';

function ensureStyles() {
  if (document.getElementById('spongeclock-style')) return;
  const style = document.createElement('style');
  style.id = 'spongeclock-style';
  style.textContent = `
    #${ROOT_ID} {
      position: fixed; z-index: 2147483647;
      width: 150px; padding: 12px 10px;
      border-radius: 20px; border: 3px solid #BBD400;
      background: #E9F542; color: #3d4a00;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      text-align: center; cursor: grab; user-select: none;
      box-shadow: 0 6px 20px rgba(0,0,0,0.18);
      transition: background .4s, border-color .4s, color .4s;
    }
    #${ROOT_ID}.dragging { cursor: grabbing; }
    #${ROOT_ID} .sc-logo { font-size: 11px; font-weight: 600; letter-spacing: .5px; }
    #${ROOT_ID} .sc-time {
      font-size: 34px; font-weight: 700; line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }
    #${ROOT_ID} .sc-caption { font-size: 11px; }
    @keyframes sc-pulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.05)} }
    @keyframes sc-shake { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-3px)} 75%{transform:translateX(3px)} }
    @keyframes sc-blink { 0%,100%{opacity:1} 50%{opacity:.35} }
    #${ROOT_ID}.phase-warning { animation: sc-pulse 1.2s ease-in-out infinite; }
    #${ROOT_ID}.phase-urgent { animation: sc-shake .4s ease-in-out infinite; }
    #${ROOT_ID}.phase-done { animation: sc-blink .8s step-start infinite; border-style: dashed; }
  `;
  document.documentElement.appendChild(style);
}

function ensureRoot() {
  let root = document.getElementById(ROOT_ID);
  if (root) return root;
  ensureStyles();
  root = document.createElement('div');
  root.id = ROOT_ID;
  root.innerHTML = `
    <div class="sc-logo">SPONGE CLUB</div>
    <div class="sc-time">--:--</div>
    <div class="sc-caption"></div>
  `;
  document.documentElement.appendChild(root);
  attachDrag(root);
  return root;
}

function attachDrag(root) {
  let startX, startY, startTop, startRight, dragging = false;
  root.addEventListener('mousedown', (e) => {
    dragging = true;
    root.classList.add('dragging');
    startX = e.clientX; startY = e.clientY;
    const rect = root.getBoundingClientRect();
    startTop = rect.top;
    startRight = window.innerWidth - rect.right;
    e.preventDefault();
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const top = Math.max(0, startTop + (e.clientY - startY));
    const right = Math.max(0, startRight - (e.clientX - startX));
    root.style.top = top + 'px';
    root.style.right = right + 'px';
  });
  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    root.classList.remove('dragging');
    const rect = root.getBoundingClientRect();
    chrome.runtime.sendMessage({
      type: 'setPosition',
      position: { top: Math.round(rect.top), right: Math.round(window.innerWidth - rect.right) },
    }).catch(() => {});
  });
}

function render(tick) {
  if (!tick.overlayVisible) {
    const existing = document.getElementById(ROOT_ID);
    if (existing) existing.remove();
    return;
  }
  const root = ensureRoot();
  const c = PHASE_COLORS[tick.phase] || PHASE_COLORS.calm;
  root.style.background = c.bg;
  root.style.borderColor = c.border;
  root.style.color = c.text;
  root.style.top = (tick.overlayPosition?.top ?? 24) + 'px';
  root.style.right = (tick.overlayPosition?.right ?? 24) + 'px';
  root.querySelector('.sc-logo').style.color = c.label;
  root.querySelector('.sc-caption').style.color = c.label;
  root.querySelector('.sc-time').textContent =
    tick.phase === 'done' && !tick.isRunning ? 'TIME UP' : tick.displayText;
  root.querySelector('.sc-caption').textContent = PHASE_CAPTION[tick.phase] || '';
  root.className = 'phase-' + tick.phase;
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'tick') render(msg);
});

// initial state on injection
chrome.runtime.sendMessage({ type: 'getState' }, (tick) => {
  if (chrome.runtime.lastError) return;
  if (tick) render(tick);
});
```

- [ ] **Step 2: 오버레이 수동 검증**

1. `chrome://extensions`에서 확장 새로고침(↻).
2. 아무 일반 웹페이지(예: `https://example.com`)를 열거나 새로고침.
3. background 서비스워커 콘솔에서:

```js
chrome.runtime.sendMessage({ type: 'start', mode: 'duration', input: 150000 });
```

Expected: 페이지 우상단에 노란 스펀지 위젯이 뜨고 `02:30`부터 카운트다운. 2분 이하로 내려가면 주황+펄스, 30초 이하 빨강+흔들림, 0 도달 시 진빨강 깜빡임 + `+00:0x` 초과.
4. 위젯을 드래그해 다른 위치로 이동 → 페이지 새로고침 → 같은 위치에 다시 뜨는지 확인(위치 저장).

- [ ] **Step 3: Commit**

```bash
git add src/content.js
git commit -m "feat: floating sponge overlay with drag and phase styling"
```

---

### Task 4: Popup 설정 패널

**Files:**
- Create: `src/popup.html`
- Create: `src/popup.js`

**Interfaces:**
- Consumes (from Task 2): background 메시지 API — START `{ type:'start', mode, input }`, PAUSE, RESUME, RESET, TOGGLE_OVERLAY, GET_STATE; TICK broadcast로 미리보기 갱신.
- Produces: 사용자 제어 UI. duration 모드 input은 밀리초(분*60000+초*1000), clock 모드 input은 `{ hours, minutes }`.

- [ ] **Step 1: popup.html 작성**

`src/popup.html`:

```html
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <style>
    body {
      width: 260px; margin: 0; padding: 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: #E9F542; color: #3d4a00;
    }
    h1 { font-size: 15px; margin: 0 0 12px; letter-spacing: .5px; }
    .modes { display: flex; gap: 6px; margin-bottom: 12px; }
    .modes button { flex: 1; padding: 6px; border: 2px solid #BBD400; background: #fff;
      border-radius: 8px; cursor: pointer; font-weight: 600; color: #5a6b00; }
    .modes button.active { background: #BBD400; color: #fff; }
    .field { margin-bottom: 12px; }
    .field label { font-size: 12px; display: block; margin-bottom: 4px; }
    .field input { width: 60px; padding: 6px; border: 2px solid #BBD400; border-radius: 8px;
      font-size: 14px; text-align: center; }
    .preview { font-size: 30px; font-weight: 700; text-align: center; margin: 10px 0;
      font-variant-numeric: tabular-nums; }
    .actions { display: flex; gap: 6px; }
    .actions button { flex: 1; padding: 8px; border: none; border-radius: 8px; cursor: pointer;
      font-weight: 600; color: #fff; }
    #startBtn { background: #639922; } #pauseBtn { background: #EF9F27; } #resetBtn { background: #A32D2D; }
    .overlay-toggle { margin-top: 12px; font-size: 12px; display: flex; align-items: center; gap: 6px; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <h1>🧽 SPONGE CLUB</h1>
  <div class="modes">
    <button id="modeDuration" class="active">지속 시간</button>
    <button id="modeClock">목표 시각</button>
  </div>
  <div id="durationFields" class="field">
    <label>남은 시간 (분 : 초)</label>
    <input id="durMin" type="number" min="0" max="180" value="10" /> :
    <input id="durSec" type="number" min="0" max="59" value="0" />
  </div>
  <div id="clockFields" class="field hidden">
    <label>목표 시각 (시 : 분)</label>
    <input id="clkHour" type="number" min="0" max="23" value="15" /> :
    <input id="clkMin" type="number" min="0" max="59" value="0" />
  </div>
  <div class="preview" id="preview">--:--</div>
  <div class="actions">
    <button id="startBtn">시작</button>
    <button id="pauseBtn">일시정지</button>
    <button id="resetBtn">리셋</button>
  </div>
  <label class="overlay-toggle">
    <input type="checkbox" id="overlayToggle" checked /> 화면에 오버레이 표시
  </label>
  <script src="popup.js"></script>
</body>
</html>
```

- [ ] **Step 2: popup.js 작성**

`src/popup.js`:

```js
let mode = 'duration';

const $ = (id) => document.getElementById(id);

function setMode(next) {
  mode = next;
  $('modeDuration').classList.toggle('active', next === 'duration');
  $('modeClock').classList.toggle('active', next === 'clock');
  $('durationFields').classList.toggle('hidden', next !== 'duration');
  $('clockFields').classList.toggle('hidden', next !== 'clock');
}

$('modeDuration').onclick = () => setMode('duration');
$('modeClock').onclick = () => setMode('clock');

$('startBtn').onclick = () => {
  if (mode === 'duration') {
    const input = (Number($('durMin').value) * 60 + Number($('durSec').value)) * 1000;
    chrome.runtime.sendMessage({ type: 'start', mode, input });
  } else {
    const input = { hours: Number($('clkHour').value), minutes: Number($('clkMin').value) };
    chrome.runtime.sendMessage({ type: 'start', mode, input });
  }
};

let paused = false;
$('pauseBtn').onclick = () => {
  chrome.runtime.sendMessage({ type: paused ? 'resume' : 'pause' });
  paused = !paused;
  $('pauseBtn').textContent = paused ? '재개' : '일시정지';
};

$('resetBtn').onclick = () => {
  chrome.runtime.sendMessage({ type: 'reset' });
  paused = false;
  $('pauseBtn').textContent = '일시정지';
};

$('overlayToggle').onchange = () => {
  chrome.runtime.sendMessage({ type: 'toggleOverlay' });
};

function applyTick(tick) {
  if (!tick) return;
  $('preview').textContent = tick.displayText;
  $('overlayToggle').checked = tick.overlayVisible;
  paused = tick.isPaused;
  $('pauseBtn').textContent = paused ? '재개' : '일시정지';
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'tick') applyTick(msg);
});

chrome.runtime.sendMessage({ type: 'getState' }, (tick) => {
  if (chrome.runtime.lastError) return;
  applyTick(tick);
});
```

- [ ] **Step 3: Popup 수동 검증**

1. `chrome://extensions`에서 확장 새로고침.
2. 툴바의 SpongeClock 아이콘 클릭 → popup이 노란 배경으로 뜸.
3. "지속 시간" 모드에서 `0` 분 `40` 초 입력 → "시작" → 일반 웹페이지에 오버레이가 `00:40`부터 카운트다운, 30초 지나며 빨강 전환 확인.
4. "일시정지" → 멈춤, "재개" → 다시 흐름, "리셋" → 멈추고 초기화.
5. "목표 시각" 모드로 전환 → 현재보다 2~3분 뒤 시각 입력 → "시작" → 그 시각까지 카운트다운 확인.
6. "화면에 오버레이 표시" 체크 해제 → 오버레이 사라짐, 체크 → 다시 표시.

- [ ] **Step 4: Commit**

```bash
git add src/popup.html src/popup.js
git commit -m "feat: popup control panel for both timer modes"
```

---

### Task 5: 스펀지 디자인 마감 + README

**Files:**
- Create: `README.md`
- Modify: `src/content.js` (질감/마감 다듬기)

**Interfaces:**
- Consumes: 기존 오버레이 DOM/스타일.
- Produces: 최종 시각 마감. 동작/인터페이스 변경 없음(순수 스타일).

- [ ] **Step 1: 오버레이에 스펀지 질감 디테일 추가**

`src/content.js`의 `ensureStyles()` 안 `#${ROOT_ID}` 규칙에 다음을 더해 스펀지 느낌(작은 구멍 패턴)을 준다. `background` 한 줄을 아래로 교체:

```js
      background:
        radial-gradient(circle at 20% 30%, rgba(0,0,0,.06) 0 3px, transparent 4px) ,
        radial-gradient(circle at 70% 60%, rgba(0,0,0,.05) 0 2px, transparent 3px),
        radial-gradient(circle at 45% 80%, rgba(0,0,0,.05) 0 2px, transparent 3px),
        #E9F542;
      background-blend-mode: multiply;
```

참고: `render()`에서 `root.style.background = c.bg`로 단색을 덮어쓰므로, 질감을 유지하려면 `render()`의 해당 줄을 아래로 교체한다:

```js
  root.style.backgroundColor = c.bg;
```

그리고 `ensureStyles`의 base background는 위 radial-gradient 패턴만 두고 색은 `backgroundColor`로 따로 칠한다(패턴은 투명 위에 깔리고 색이 뒤에 깔리도록 `background-image`로 분리). 최종적으로 `ensureStyles`의 `background:` 줄을 `background-image:`(radial-gradient 3개)로, 색은 `render`의 `backgroundColor`로 칠한다.

- [ ] **Step 2: 질감 수동 검증**

1. 확장 새로고침 → 웹페이지에서 타이머 시작.
2. 위젯 표면에 옅은 점(스펀지 구멍) 패턴이 보이고, 단계 전환 시 색만 바뀌며 패턴은 유지되는지 확인.

- [ ] **Step 3: README.md 작성**

`README.md`:

```markdown
# 🧽 SpongeClock

발표용 스펀지 타이머 크롬 익스텐션. 지정한 시간까지 남은 시간을 발표 화면 위에
띄우고, 시간이 다가올수록 색과 움직임이 변합니다.

## 기능
- 두 가지 모드: 지속 시간 카운트다운 / 목표 시각 카운트다운
- 화면 위 드래그 가능한 플로팅 오버레이 (위치 기억)
- 단계별 색·애니메이션 변화: 여유(노랑) → 주의(주황·펄스) → 임박(빨강·흔들림) → 종료(깜빡임·초과 카운트)
- 스펀지 "SPONGE CLUB" 디자인

## 설치 (개발자 모드)
1. `chrome://extensions` 열기
2. 우상단 "개발자 모드" 켜기
3. "압축해제된 확장 프로그램 로드" → 이 폴더 선택

## 사용
1. 툴바의 SpongeClock 아이콘 클릭
2. 모드 선택 후 시간 입력 → "시작"
3. 발표 페이지 위에 타이머가 뜹니다. 드래그로 위치 조정 가능.

## 개발
- 핵심 시간 로직 테스트: `npm test` (`node --test`)
- 의존성 없음 (vanilla JS, Manifest V3)

## 제약
- 오버레이는 일반 웹페이지 위에만 표시됩니다. 브라우저 기반 슬라이드(구글 슬라이드,
  PDF 등)에는 뜨지만, PowerPoint 데스크톱 앱 등 네이티브 전체화면에는 표시되지 않습니다.
- `chrome://` 등 일부 특수 페이지에는 표시할 수 없습니다(브라우저 제약).
```

- [ ] **Step 4: 최종 테스트 + Commit**

```bash
node --test
git add README.md src/content.js
git commit -m "feat: sponge texture polish and README"
```

---

## Self-Review

- **Spec coverage:** 두 모드(Task 1 computeEndTimestamp, Task 4 popup) ✓ / 플로팅 오버레이·드래그·위치기억(Task 3) ✓ / 단계별 색·애니메이션(Task 1 색상·임계값 + Task 3 렌더) ✓ / 스펀지 디자인(Task 4 popup, Task 5 질감) ✓ / 소리·시스템알림 제외(범위 외, 미구현) ✓ / 상태 storage 영속(Task 2) ✓.
- **Placeholder scan:** TBD/TODO 없음. 모든 코드 블록은 완전한 구현 포함.
- **Type consistency:** 상태 키(`mode/endTimestamp/durationMs/isRunning/isPaused/pausedRemainingMs/overlayVisible/overlayPosition`)가 Task 2 DEFAULT_STATE와 background·content·popup 전반에서 일치. TICK payload 키(`remainingMs/phase/displayText/isRunning/isPaused/overlayVisible/overlayPosition`)가 Task 2 buildTick과 Task 3 render, Task 4 applyTick에서 일치. 메시지 type 문자열(`start/pause/resume/reset/toggleOverlay/setPosition/getState/tick`)이 background switch와 content/popup 송신에서 일치.
- **참고 수정:** Task 2 Step 3의 검증 코멘트에서 60000ms는 warning 단계가 맞다(주석에 정정 표기).
