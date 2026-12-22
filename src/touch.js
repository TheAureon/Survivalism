// On-screen controls for phones and tablets. They drive the same key and
// mouse state as a keyboard and mouse, so the game logic needs no changes:
// a floating stick on the left half moves you, dragging anywhere else looks,
// and the buttons stand in for the keys.
import { TOUCH } from './input.js';

export { TOUCH };

const LOOK_SCALE = 1.9;   // touch pixels → mouse pixels
const STICK_R = 56;       // stick travel in px
const DEAD = 0.22;        // stick dead zone
const SPRINT_AT = 0.92;   // push the stick to its rim (forward) to sprint

// The game's hints name keys. On touch, name the buttons instead.
const KEY_NAMES = {
  LMB: 'Strike', RMB: 'Guard', WASD: 'Move', Tab: 'Bag', J: 'Journal', M: 'Map',
  Z: 'Sleep', V: 'View', G: 'Drop', H: 'Away', Space: 'Jump',
};
export function keyText(text) {
  if (!TOUCH || !text) return text;
  return text
    .replace(/\[W\]\/\[S\] paddle, \[A\]\/\[D\] steer/g, 'the stick paddles (up and down) and steers (left and right)')
    .replace(/\[(LMB|RMB|WASD|Tab|J|M|Z|V|G|H|Space)\]/g, (_, k) => `[${KEY_NAMES[k]}]`)
    .replace(/\((G|H|Tab)\)/g, (_, k) => `(${KEY_NAMES[k]})`);
}

const $ = (id) => document.getElementById(id);

function el(tag, cls, html, parent) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  parent?.appendChild(e);
  return e;
}

export class TouchControls {
  constructor(input) {
    this.input = input;
    document.documentElement.classList.add('touch');
    this.build();
    this.bindLayer();
    this.bindButtons();
    this.bindHud();
    this.bindOverlays();
    this.rewriteControlsPanel();
    this.watch();
  }

  build() {
    // Below the HUD in the DOM, so HUD text draws on top but lets touches through
    const root = (this.root = el('div', 'hidden'));
    root.id = 'touch';
    $('hud').before(root);
    this.layer = el('div', '', '', root);
    this.layer.id = 't-layer';
    this.stick = el('div', 't-stick hidden', '<div class="t-knob"></div>', root);
    this.knob = this.stick.firstChild;

    const btn = (cls, label, sub, parent = root) => el('button', `t-btn ${cls}`, `<b>${label}</b>${sub ? `<small>${sub}</small>` : ''}`, parent);
    this.btns = {
      strike: btn('t-strike', 'Strike'),
      guard: btn('t-guard', 'Guard'),
      jump: btn('t-jump', 'Jump'),
      use: btn('t-use', 'E', 'Use'),
      act: btn('t-act', 'F', 'Fire'),
    };
    const bar = el('div', 't-bar', '', root);
    this.small = {
      pause: btn('t-s', '❚❚', '', bar),
      bag: btn('t-s', 'Bag', '', bar),
      map: btn('t-s', 'Map', '', bar),
      journal: btn('t-s', 'Journal', '', bar),
      view: btn('t-s', 'View', '', bar),
      sleep: btn('t-s', 'Sleep', '', bar),
    };
    const held = el('div', 't-held', '', root);
    this.heldBtns = { away: btn('t-s', 'Put away', '', held), drop: btn('t-s', 'Drop', '', held) };
    this.heldBar = held;

    // Closes the inventory, map or journal (they sit above the controls)
    this.close = el('button', 't-close hidden', 'Close');
    document.body.appendChild(this.close);
    // Phones held upright: the game is laid out for landscape
    this.rotate = el('div', 't-rotate hidden', '<div><div class="t-rot-ico"></div><p>Turn your phone sideways to play</p><small>Tap to continue anyway</small></div>');
    document.body.appendChild(this.rotate);
  }

  // Left half: a floating move stick. Everywhere else: look.
  bindLayer() {
    const inp = this.input;
    this.move = null;
    this.look = null;
    this.layer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (e.clientX < innerWidth * 0.42 && !this.move) {
        this.move = { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.stick.style.left = `${e.clientX}px`;
        this.stick.style.top = `${e.clientY}px`;
        this.knob.style.transform = '';
        this.stick.classList.remove('hidden');
      } else if (!this.look) {
        this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      } else return;
      this.layer.setPointerCapture?.(e.pointerId);
    });
    this.layer.addEventListener('pointermove', (e) => {
      if (this.move?.id === e.pointerId) this.moveStick(e.clientX - this.move.x, e.clientY - this.move.y);
      else if (this.look?.id === e.pointerId) this.lookBy(e, this.look);
    });
    const end = (e) => {
      if (this.move?.id === e.pointerId) { this.move = null; this.stick.classList.add('hidden'); this.setMove(0, 0); }
      if (this.look?.id === e.pointerId) this.look = null;
    };
    this.layer.addEventListener('pointerup', end);
    this.layer.addEventListener('pointercancel', end);
    this.layer.addEventListener('contextmenu', (e) => e.preventDefault());
    this.lookBy = (e, p) => {
      if (inp.locked) {
        inp.mouse.dx += (e.clientX - p.x) * LOOK_SCALE;
        inp.mouse.dy += (e.clientY - p.y) * LOOK_SCALE;
      }
      p.x = e.clientX; p.y = e.clientY;
    };
  }

  moveStick(dx, dy) {
    const d = Math.hypot(dx, dy);
    const k = d > STICK_R ? STICK_R / d : 1;
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    this.setMove(dx / STICK_R, dy / STICK_R);
  }

  setMove(x, y) {
    const inp = this.input;
    const m = Math.min(1, Math.hypot(x, y));
    const on = (code, v) => (v ? inp.press(code) : inp.release(code));
    // Eight directions: a key is held when the stick leans more than 22.5° its way
    const nx = m > DEAD ? x / Math.hypot(x, y) : 0, ny = m > DEAD ? y / Math.hypot(x, y) : 0;
    on('KeyW', ny < -0.38); on('KeyS', ny > 0.38);
    on('KeyA', nx < -0.38); on('KeyD', nx > 0.38);
    const sprint = m >= SPRINT_AT && ny < -0.7;
    on('ShiftLeft', sprint);
    this.stick.classList.toggle('sprint', sprint);
  }

  bindButtons() {
    const inp = this.input;
    // hold(): pressed while the finger is down. Strike and Guard also look
    // while you drag from them, so you can aim a swing or a throw.
    const hold = (b, down, up, look = false) => {
      let p = null;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (p) return;
        p = { id: e.pointerId, x: e.clientX, y: e.clientY };
        b.setPointerCapture?.(e.pointerId);
        b.classList.add('on');
        down();
      });
      b.addEventListener('pointermove', (e) => { if (look && p?.id === e.pointerId) this.lookBy(e, p); });
      const end = (e) => { if (p?.id !== e.pointerId) return; p = null; b.classList.remove('on'); up(); };
      b.addEventListener('pointerup', end);
      b.addEventListener('pointercancel', end);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    const key = (b, code) => hold(b, () => inp.press(code), () => inp.release(code));
    const { strike, guard, jump, use, act } = this.btns;
    hold(strike, () => { inp.mouse.left = true; inp.mouse.leftPressed = true; }, () => { inp.mouse.left = false; }, true);
    hold(guard, () => { inp.mouse.right = true; }, () => { inp.mouse.right = false; }, true);
    key(jump, 'Space');
    key(use, 'KeyE');
    key(act, 'KeyF');
    const s = this.small;
    hold(s.pause, () => inp.unlock(), () => {});
    key(s.bag, 'Tab');
    key(s.map, 'KeyM');
    key(s.journal, 'KeyJ');
    key(s.view, 'KeyV');
    key(s.sleep, 'KeyZ');
    key(this.heldBtns.away, 'KeyH');
    key(this.heldBtns.drop, 'KeyG');
    this.close.addEventListener('click', () => inp.tap('Escape'));
  }

  // Tap a quick slot on the hotbar to take that item in hand
  bindHud() {
    $('hotbar').addEventListener('pointerdown', (e) => {
      const slot = e.target.closest('.slot');
      if (!slot) return;
      e.preventDefault();
      this.input.tap(`Digit${[...slot.parentNode.children].indexOf(slot) + 1}`);
    });
  }

  bindOverlays() {
    // Tap to skip the intro, or to wake up
    const key = (code) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    };
    $('intro').addEventListener('pointerdown', () => key('Space'));
    $('sleep').addEventListener('pointerdown', () => this.input.tap('KeyZ'));
    for (const [id, text] of [['intro', 'Tap to skip'], ['sleep', 'Tap to wake up']]) {
      const hint = $(id).querySelector('.intro-skip, .hint');
      if (hint) hint.textContent = text;
    }
    for (const h of document.querySelectorAll('#inventory h2 .hint')) h.textContent = '';
    for (const h of document.querySelectorAll('.journal-close, .map-foot span:last-child')) h.textContent = '';
    $('mode-hint').textContent = '';
    this.rotate.addEventListener('click', () => { this.rotateDismissed = true; this.rotate.classList.add('hidden'); });
    // Full screen and landscape when play starts (where the browser allows it)
    $('play').addEventListener('click', () => {
      const d = document.documentElement;
      if (!document.fullscreenElement && d.requestFullscreen) {
        d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {});
      }
    });
  }

  rewriteControlsPanel() {
    const c = document.querySelector('#panel-controls .controls');
    if (!c) return;
    c.innerHTML = [
      ['Left thumb', 'drag anywhere on the left to move; push to the rim to sprint'],
      ['Right thumb', 'drag to look around'],
      ['Strike', 'hold to wind up, release to strike; drag to aim'],
      ['Guard', 'block or brace; ready a throw (then Strike throws)'],
      ['E', 'interact: drink, pick up, butcher, build'],
      ['F', 'light fire, cook, fill water'],
      ['Jump', 'jump, or swim up'],
      ['Hotbar', 'tap a slot to take that item in hand'],
      ['Bag', 'inventory and crafting: drag items, tap for actions'],
      ['Drag item + second finger', 'rotate it while dragging'],
      ['Map / Journal', 'the explorer’s map and Marlow’s journal'],
      ['View / Sleep', 'first or third person; sleep and wake'],
      ['❚❚', 'pause'],
    ].map(([k, v]) => `<div><b>${k}</b> ${v}</div>`).join('');
  }

  // Show the right controls for what is on screen
  watch() {
    const html = document.documentElement;
    const tick = () => {
      requestAnimationFrame(tick);
      const hidden = (id) => $(id).classList.contains('hidden') || $(id).classList.contains('gone');
      const playing = this.input.locked && !hidden('hud') && hidden('death');
      const panel = !hidden('inventory') || !hidden('map') || !hidden('journal');
      const asleep = !hidden('sleep');
      this.root.classList.toggle('hidden', !playing);
      html.classList.toggle('t-panel', panel || asleep);
      this.close.classList.toggle('hidden', !panel);
      if (!playing || panel || asleep) {
        if (this.move) { this.move = null; this.stick.classList.add('hidden'); this.setMove(0, 0); }
        this.look = null;
      }
      this.heldBar.classList.toggle('hidden', !$('hands-label').textContent);
      const portrait = innerHeight > innerWidth * 1.05;
      this.rotate.classList.toggle('hidden', !portrait || !!this.rotateDismissed);
    };
    tick();
  }
}
