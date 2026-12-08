import { isAppleDevice, validateContact, buildMailto } from './helpers.js';

const OK_TEXT = 'Köszi! Hamarosan jelentkezem az időponttal kapcsolatban.';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function initMenu() {
  const toggle = $('.menu-toggle');
  const menu = $('#menu');
  if (!toggle || !menu) return;
  const root = document.documentElement;
  const set = (open, { focus } = {}) => {
    toggle.setAttribute('aria-expanded', String(open));
    menu.classList.toggle('is-open', open);
    root.classList.toggle('menu-open', open);
    // Keeps Tab inside the overlay: the page behind it is not reachable while it is open.
    for (const el of $$('main, footer')) el.inert = open;
    if (open) $('a', menu)?.focus();
    else if (focus) toggle.focus();
  };
  toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') set(false, { focus: true });
  });
  // Widening past the desktop breakpoint hides the toggle, so close the overlay (and drop inert) then.
  window.matchMedia('(min-width: 900px)').addEventListener('change', (e) => { if (e.matches) set(false); });
}

function initSizeSwitch() {
  const buttons = $$('.seg button[data-size]');
  if (!buttons.length) return;
  const breeds = $('p.breeds');
  const select = (btn) => {
    const i = Number(btn.dataset.size);
    for (const b of buttons) b.setAttribute('aria-pressed', String(b === btn));
    const label = btn.textContent.replace(/\s+/g, ' ').trim();
    for (const tile of $$('.tile.sized[data-prices]')) {
      const p = JSON.parse(tile.dataset.prices)[i];
      if (!p) continue;
      $('.price-num', tile).textContent = p.num;
      $('.price-unit', tile).textContent = p.unit;
      $('.price-size', tile).textContent = label;
    }
    if (breeds?.dataset.breeds) {
      const text = JSON.parse(breeds.dataset.breeds)[i];
      if (text) breeds.textContent = text;
    }
  };
  for (const b of buttons) b.addEventListener('click', () => select(b));
}

// The strip moves on its own, newest photo first, round and round: copies of the photos follow
// them, and the position wraps by one round (the period), which shows the same picture. It stands
// still under the mouse, with keyboard focus, off screen and with the pause button; a swipe, the
// wheel or an arrow stops it until HOLD_MS after the last scroll. With reduced motion, or when the
// photos fit on screen, it is a still strip whose arrows stop at the ends.
const SPEED = 36; // px per second
const HOLD_MS = 3000;

function initGallery() {
  const section = $('#galeria');
  const track = $('#galeria .track');
  const prev = $('#galeria .arrows button[data-dir="-1"]');
  const next = $('#galeria .arrows button[data-dir="1"]');
  const toggle = $('#galeria .gplay');
  if (!track || !prev || !next) return;
  const figs = $$('figure', track);
  const motionOk = Boolean(toggle) && figs.length > 1 && !reducedMotion();
  const gap = () => parseFloat(getComputedStyle(track).columnGap) || 0;
  const step = () => (figs[0] ? figs[0].getBoundingClientRect().width + gap() : track.clientWidth);

  if (motionOk) {
    for (const fig of figs) {
      const copy = fig.cloneNode(true);
      copy.classList.add('clone');
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      for (const img of $$('img', copy)) img.alt = '';
      track.append(copy);
    }
  }

  let period = 0; // px of one round; 0 = no loop
  let pos = 0;
  let last = 0;
  let raf = 0;
  let holdTimer = 0;
  const holds = new Set(); // why the strip stands still
  const wrap = (x) => ((x % period) + period) % period;

  const frame = (t) => {
    const dt = last ? Math.min(t - last, 100) : 0;
    last = t;
    pos = wrap(pos + (SPEED * dt) / 1000);
    track.scrollLeft = pos;
    raf = requestAnimationFrame(frame);
  };
  const sync = () => {
    const go = period > 0 && holds.size === 0;
    if (go && !raf) {
      pos = wrap(track.scrollLeft);
      if (Math.abs(track.scrollLeft - pos) > 1) track.scrollLeft = pos;
      last = 0;
      raf = requestAnimationFrame(frame);
    } else if (!go && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  const hold = (why) => { holds.add(why); sync(); };
  const release = (why) => { holds.delete(why); sync(); };
  const touched = () => {
    holds.add('touch');
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => release('touch'), HOLD_MS);
    sync();
  };

  const update = () => {
    if (period) {
      prev.disabled = next.disabled = false;
      return;
    }
    const max = track.scrollWidth - track.clientWidth;
    prev.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= max - 1;
  };
  const measure = () => {
    const first = figs[0];
    const lastFig = figs[figs.length - 1];
    const round = motionOk ? lastFig.getBoundingClientRect().right - first.getBoundingClientRect().left + gap() : 0;
    period = round > track.clientWidth ? round : 0;
    if (period && raf) pos = wrap(track.scrollLeft); // the cards may have changed width
    track.classList.toggle('is-loop', period > 0);
    section.classList.toggle('is-auto', period > 0);
    if (period && track.scrollLeft >= period) track.scrollLeft -= period;
    update();
    sync();
  };

  for (const btn of [prev, next]) {
    btn.addEventListener('click', () => {
      const dir = Number(btn.dataset.dir);
      const behavior = reducedMotion() ? 'auto' : 'smooth';
      if (!period) {
        track.scrollBy({ left: dir * step(), behavior });
        return;
      }
      touched();
      // To the next card edge; a card shown by less than a quarter counts as passed.
      const s = step();
      const at = track.scrollLeft / s;
      let target = (dir > 0 ? Math.floor(at + 0.25) + 1 : Math.ceil(at - 0.25) - 1) * s;
      const max = track.scrollWidth - track.clientWidth;
      // Past either end, go on from the same picture one round over.
      if (target < 0) {
        track.scrollLeft += period;
        target += period;
      } else if (target > max) {
        track.scrollLeft -= period;
        target -= period;
      }
      track.scrollTo({ left: target, behavior });
    });
  }
  track.addEventListener('scroll', () => {
    if (holds.has('touch')) touched(); // a swipe or arrow scroll still settling
    update();
  }, { passive: true });
  window.addEventListener('resize', measure);

  if (motionOk) {
    track.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hold('hover'); });
    track.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') release('hover'); });
    track.addEventListener('focus', () => { if (track.matches(':focus-visible')) hold('focus'); });
    track.addEventListener('blur', () => release('focus'));
    track.addEventListener('touchstart', () => hold('finger'), { passive: true });
    for (const type of ['touchend', 'touchcancel']) {
      track.addEventListener(type, () => { touched(); release('finger'); }, { passive: true });
    }
    track.addEventListener('wheel', touched, { passive: true });
    toggle.addEventListener('click', () => {
      const pause = !holds.has('user');
      if (pause) hold('user');
      else release('user');
      toggle.classList.toggle('is-paused', pause);
      toggle.setAttribute('aria-label', pause ? 'Galéria indítása' : 'Galéria megállítása');
    });
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    mq.addEventListener('change', () => (mq.matches ? hold('motion') : release('motion')));
    if ('IntersectionObserver' in window) {
      holds.add('offscreen');
      new IntersectionObserver(([entry]) => (entry.isIntersecting ? release('offscreen') : hold('offscreen')))
        .observe(track);
    }
  }
  measure();
}

function initMaps() {
  const primary = $('a.maps-primary');
  const secondary = $('a.maps-secondary');
  if (!primary || !secondary || !isAppleDevice(navigator.userAgent)) return;
  primary.href = primary.dataset.apple;
  secondary.href = primary.dataset.google;
  secondary.textContent = 'Megnyitás Google Térképen';
}

function initMapEmbed() {
  const box = $('.map-embed');
  const btn = box && $('.map-load', box);
  if (!btn) return;
  btn.addEventListener('click', () => {
    const iframe = document.createElement('iframe');
    iframe.src = box.dataset.src;
    iframe.title = 'Térkép: ' + ($('.addr')?.textContent.trim() || '1156 Budapest, Páskomliget utca 19.');
    iframe.referrerPolicy = 'no-referrer-when-downgrade';
    iframe.allowFullscreen = true;
    box.append(iframe);
    box.classList.add('is-loaded');
  });
}

function initContactForm() {
  const form = $('#contact-form');
  if (!form) return;
  const status = $('.form-status', form);
  const submit = $('.send', form);
  const fields = ['name', 'contact', 'dog', 'message'];

  const setStatus = (state, content) => {
    status.dataset.state = state;
    status.replaceChildren(...content);
  };
  const clearStatus = () => { delete status.dataset.state; status.replaceChildren(); };
  const showErrors = (errors) => {
    for (const k of fields) {
      const input = form.elements[k];
      const out = document.getElementById(input.getAttribute('aria-describedby').split(/\s+/)[0]);
      if (errors[k]) { input.setAttribute('aria-invalid', 'true'); out.textContent = errors[k]; }
      else { input.removeAttribute('aria-invalid'); out.textContent = ''; }
    }
  };
  const errorContent = () => {
    const a = document.createElement('a');
    a.href = form.dataset.phoneHref;
    a.textContent = form.dataset.phone;
    return ['Most nem sikerült elküldeni, hívj a ', a, '-es számon.'];
  };

  // Once a field becomes valid its error goes away; no new errors before the first submit.
  for (const k of fields) {
    const input = form.elements[k];
    input.addEventListener('input', () => {
      if (input.getAttribute('aria-invalid') !== 'true') return;
      if (validateContact(Object.fromEntries(fields.map((f) => [f, form.elements[f].value]))).errors[k]) return;
      input.removeAttribute('aria-invalid');
      document.getElementById(input.getAttribute('aria-describedby').split(/\s+/)[0]).textContent = '';
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(fields.map((k) => [k, form.elements[k].value]));
    const website = form.elements.website?.value ?? '';
    const { ok, errors } = validateContact(data);
    showErrors(errors);
    if (!ok) {
      clearStatus();
      form.elements[fields.find((k) => errors[k])].focus();
      return;
    }
    if (website) {
      setStatus('ok', [OK_TEXT]);
      form.reset();
      return;
    }
    const endpoint = form.dataset.endpoint;
    if (!endpoint) {
      window.location.href = buildMailto(form.dataset.email, data);
      return;
    }
    submit.disabled = true;
    clearStatus();
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...data, website }),
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json?.ok !== true) throw new Error('response was not {ok: true}');
      setStatus('ok', [OK_TEXT]);
      form.reset();
    } catch (err) {
      console.error('contact form send failed', err);
      setStatus('error', errorContent());
    } finally {
      submit.disabled = false;
    }
  });
}

// One failing feature must not take the others down.
for (const init of [initMenu, initSizeSwitch, initGallery, initMaps, initMapEmbed, initContactForm]) {
  try { init(); } catch (err) { console.error(`${init.name} failed`, err); }
}
