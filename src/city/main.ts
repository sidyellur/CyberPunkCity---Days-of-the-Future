// Game shell: the 3D city, the brief flow, the Architect's proposals and the HUD.
import './game.css';
import './radio.css';
import { currentCall, checkRecord, openChannel, inspectRelay, relaySite, respond } from './channel';
import { radioBadge, radioPanel, Page } from './radio';
import type { Topic } from './confidant';
import { createRelay } from '../slice/relay';
import * as THREE from 'three';
import {
  CityState, Intent, Character, Cost, ResKey, SIZE, CENTRE, DT, INTENTS, INTENT_ORDER, CHARACTERS, CHARACTER_ORDER, MAX_LEVEL,
  ARCHITECT_UPS, OBJECTIVES, PolicyKey, recompute, brief, grow, clearSite, upgradeArchitect, briefCost, briefTime,
  districtStats, adjacency, canAfford, currentObjective,
} from './model';
import { advise, Advice } from './architect';
import { setPolicy, setAutonomy, decide } from './governance';
import { tick, newGame, isLost, Mode } from './engine';
import { setPosture, setObjective, commissionFleet, standDownFleet, launchOperation, propose, Posture, Op, Offer, Objective, RivalId } from './conflict';
import { warHtml, threatChip, endHtml } from './warhud';
import { governHtml, pendingHtml } from './govhud';
import {
  Block, BlockStyle, Structure, BLOCK, PITCH, ORIGIN, AMBER, MAGENTA, CYAN, VIOLET, GREEN, ICE, ORANGE,
  buildBlock, buildSpire, disposeBlock, animateStructure, blockCenter,
} from '../slice/city';
import { Soundscape } from './audio';
import { guide, modes, replaceCity, settings, titleScreen } from './title';
import { Icon, icon } from './graphics';
import { eraPanel, eraButton, districtMap } from './campaign';
import { PROJECTS, ProjectId, beginProject, ending, landmarks } from './eras';
import { createLandmarks, landmarkPosition } from '../slice/landmarks';
import { composition, stagePreview, vistas } from './skyline';
import { districtLights } from '../slice/ground';
import { createLife } from '../slice/life';
import { createStage } from '../slice/stage';

const $ = (id: string) => document.getElementById(id)!;
const SAVE_KEY = 'cyberpunk-city-layer1-v1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = createStage($('scene') as HTMLCanvasElement, reduced);

const LABEL: Record<ResKey, string> = { credits: 'CR', alloy: 'AL', food: 'FD', data: 'DT' };
const RES_NAME: Record<ResKey, string> = { credits: 'credits', alloy: 'alloy', food: 'food', data: 'data' };
const fmt = (n: number) => (n >= 100000 ? Math.round(n / 1000) + 'k' : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : String(Math.floor(n)));
const signed = (n: number, digits = 1) => `${n >= 0 ? '+' : ''}${n.toFixed(digits)}`;

/** How the Architect dresses each kind of district. */
const LOOK: Record<Intent, BlockStyle> = {
  housing: { height: 1, park: 0.05, signs: 0.5, palette: [AMBER, MAGENTA, AMBER], windows: [0, 0, 2] },
  farms: { height: 0.7, park: 0.2, signs: 0.15, palette: [GREEN], windows: [4] },
  industry: { height: 0.55, park: 0, signs: 0.25, palette: [ORANGE, AMBER], windows: [5] },
  commerce: { height: 1.25, park: 0, signs: 1.8, palette: [MAGENTA, CYAN, VIOLET], windows: [2, 1, 3] },
  power: { height: 0.6, park: 0, signs: 0, palette: [ICE, CYAN], windows: [6], lots: 1 },
  research: { height: 1.5, park: 0, signs: 0.2, palette: [VIOLET, CYAN], windows: [3, 1], slim: 0.1 },
  park: { height: 0.3, park: 1, signs: 0, palette: [GREEN], windows: [0] },
  defence: { height: 0.5, park: 0, signs: 0, palette: [0xff5a4d, ICE], windows: [5, 1], lots: 2 },
};
const INTENT_COLOR: Record<Intent, number> = { housing: AMBER, farms: GREEN, industry: ORANGE, commerce: MAGENTA, power: ICE, research: VIOLET, park: 0x7dffb8, defence: 0xff5a4d };
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

function styleFor(intent: Intent, character: Character, level: number): BlockStyle {
  const base = LOOK[intent];
  const ch = character === 'efficient' ? 1.25 : character === 'green' ? 0.75 : 1;
  return {
    ...base, district: intent,
    height: base.height * 0.45 * ch * (1 + 0.55 * (level - 1)),
    park: Math.min(1, base.park + (character === 'green' && intent !== 'park' ? 0.25 : 0)),
  };
}

if (stage) boot(stage);

function boot(st: NonNullable<typeof stage>): void {
  const { scene, shared, camera, controls } = st;
  controls.autoRotate = false;
  const life = createLife(scene, shared, reduced);
  const monuments = createLandmarks(scene, shared, reduced);
  const audio = new Soundscape();
  const relay = createRelay(scene,reduced);
  let page: Page = 'case';
  let topic: Topic = 'build';
  let notified = -1;
  let labels = false;
  let vista = 0;
  let hidden = false;
  let eraIndex = 0;
  function ambience() {
    audio.ambience(eraIndex, st.rain.visible, st.walking);
  }
  try {
    const prefs = JSON.parse(localStorage.getItem('city-display') || '{}');
    st.glow = prefs.glow ?? st.glow;
    st.rain.visible = prefs.rain ?? !reduced;
    labels = prefs.labels ?? false;
  } catch { /* optional preferences */ }
  let flyTo: THREE.Vector3 | null = null;
  controls.addEventListener('start', () => { flyTo = null; });
  function cityView() {
    flyTo = null;
    const mobile = camera.aspect < 0.85;
    camera.position.set(330, mobile ? 475 : 370, 410);
    controls.target.set(0, 75, 0);
    controls.update();
  }
  addEventListener('resize', () => { if (!running) composition(camera, controls, vista); });

  const spire = buildSpire(shared);
  spire.structure.start = -100;
  scene.add(spire.structure.group!, spire.structure.holo!);
  animateStructure(null, spire.structure, -1, 0);

  let state: CityState = newGame(1, 'peace');
  let mode: Mode = 'normal';
  let running = false;
  let paused = false;
  let speed = 1;
  let overlay: 'intro' | 'menu' | 'end' | 'settings' | 'guide' | 'replace' | 'legacy' | 'radio' | null = 'intro';
  /** The war outcome the player has already been shown, so the end screen appears once. */
  let shownOver: string | null = null;
  let selected = -1;
  let hover = -1;
  let draft: { intent: Intent; character: Character } = { intent: 'housing', character: 'balanced' };
  let confirmClear = false;
  type Panel = 'govern' | 'war' | 'era' | 'map';
  let panel: Panel | null = null;
  function openPanel(next: Panel | null) {
    panel = next;
    selected = -1;
    $('site').scrollTop = 0;
    render(true);
  }
  let advice: Advice = advise(state);

  // ---------- 3D districts ----------
  interface Raised { block: Block; intent: Intent; character: Character; level: number; label: THREE.Sprite }
  const raised = new Map<number, Raised>();
  const labelCache = new Map<string, THREE.Texture>();

  function labelTexture(intent: Intent, level: number): THREE.Texture {
    const key = `${intent}${level}`;
    let t = labelCache.get(key);
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const g = c.getContext('2d')!;
    const col = hex(INTENT_COLOR[intent]);
    g.fillStyle = 'rgba(6,8,18,0.82)';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = col;
    g.fillRect(0, 0, 6, 64);
    g.font = '700 29px Arial, sans-serif';
    g.textBaseline = 'middle';
    g.fillText(intent.toUpperCase(), 15, 24, 228);
    for (let i = 0; i < MAX_LEVEL; i++) {
      g.fillStyle = i < level ? col : 'rgba(255,255,255,0.18)';
      g.fillRect(18 + i * 22, 46, 16, 6);
    }
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    labelCache.set(key, t);
    return t;
  }

  function raise(i: number): void {
    const d = state.districts[i]!;
    const old = raised.get(i);
    const bx = i % SIZE, bz = Math.floor(i / SIZE);
    const block = buildBlock(shared, bx, bz, state.seed, styleFor(d.intent, d.character, d.level), false);
    const elapsed = d.buildTotal - d.build;
    block.structures.forEach((s, k) => {
      const prev = old && old.intent === d.intent && old.character === d.character ? old.block.structures[k] : undefined;
      s.from = prev ? Math.min(0.95, (prev.height * prev.p) / s.height) : 0;
      // Use construction work, not elapsed wall time. Changes in autonomy,
      // landmark bonuses and strikes also affect an in-flight build.
      s.start = d.buildTotal ? Math.min(1.6 + k * 0.5, d.buildTotal * 0.3) : -1;
      s.rise = Math.max(1, d.buildTotal - s.start);
      animateStructure(block, s, k, elapsed);
    });
    if (old) { scene.remove(old.block.root, old.label); disposeBlock(old.block); (old.label.material as THREE.Material).dispose(); }
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(d.intent, d.level), depthTest: false, transparent: true, fog: false }));
    const c = blockCenter(bx, bz);
    const tallest = Math.max(...block.structures.map(s => s.height));
    label.position.set(c.x, tallest + 16, c.z);
    label.scale.set(68, 17, 1);
    label.renderOrder = 10;
    label.visible = running && !st.walking && labels;
    scene.add(block.root, label);
    raised.set(i, { block, intent: d.intent, character: d.character, level: d.level, label });
  }

  /** Bring the 3D city in line with the simulation. */
  function sync(instant = false): void {
    let changed = false;
    state.districts.forEach((d, i) => {
      const r = raised.get(i);
      if (!d) {
        if (r) { scene.remove(r.block.root, r.label); disposeBlock(r.block); (r.label.material as THREE.Material).dispose(); raised.delete(i); changed = true; }
      } else if (!r || r.intent !== d.intent || r.character !== d.character || r.level !== d.level) {
        raise(i);
        changed = true;
      }
    });
    if (changed || instant) drawLots();
  }

  // Outlines of empty lots, the selection and the Architect's proposed site.
  const lotLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x2ee6ff, transparent: true, opacity: 0.55, depthWrite: false }));
  lotLines.position.y = 0.3;
  scene.add(lotLines);
  function square(i: number, inset: number): number[] {
    const c = blockCenter(i % SIZE, Math.floor(i / SIZE)), h = BLOCK / 2 - inset;
    const p = [[-h, -h], [h, -h], [h, -h], [h, h], [h, h], [-h, h], [-h, h], [-h, -h]];
    return p.flatMap(([x, z]) => [c.x + x, 0, c.z + z]);
  }
  function drawLots(): void {
    districtLights(shared, [...raised.values()].map(r => r.block), running && !hidden);
    st.invalidateShadows();
    const pts: number[] = [];
    state.districts.forEach((d, i) => {
      if (d || i === CENTRE) return;
      const { x, z } = blockCenter(i % SIZE, Math.floor(i / SIZE));
      for (const a of [1, -1]) for (const b of [1, -1]) {
        const u = x + a * 27, v = z + b * 27;
        pts.push(u, 0, v, u - a * 9, 0, v, u, 0, v, u, 0, v - b * 9);
      }
    });
    lotLines.geometry.dispose();
    lotLines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }
  function marker(color: number): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), transparent: true, depthTest: false, toneMapped: false });
    const line = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(square(0, 1), 3)), mat);
    const c0 = blockCenter(0, 0);
    line.position.set(-c0.x, 0.6, -c0.z);
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(BLOCK - 2, BLOCK - 2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    fill.position.y = 0.5;
    g.add(line, fill);
    g.visible = false;
    g.renderOrder = 5;
    scene.add(g);
    return g;
  }
  const selMarker = marker(0xffffff), hoverMarker = marker(CYAN), adviceMarker = marker(AMBER);
  function putMarker(m: THREE.Group, i: number): void {
    m.visible = i >= 0;
    if (i < 0) return;
    const c = blockCenter(i % SIZE, Math.floor(i / SIZE));
    m.position.set(c.x, 0, c.z);
  }

  // Pick the visible building before testing the ground behind it. Raycast
  // only against completed/rising structures, never holograms or light decals.
  const picker = new THREE.Raycaster(), mouse = new THREE.Vector2();
  function siteAt(clientX: number, clientY: number): number {
    const rect = st.canvas.getBoundingClientRect();
    mouse.set(2 * (clientX - rect.left) / rect.width - 1, 1 - 2 * (clientY - rect.top) / rect.height);
    picker.setFromCamera(mouse, camera);
    let nearest = Infinity, hit = -1;
    const check = (s: Structure, i: number) => {
      if (!s.group?.visible) return;
      const intersection = picker.intersectObject(s.group)[0];
      if (intersection && intersection.point.y >= 0 && intersection.distance < nearest) {
        nearest = intersection.distance;
        hit = i;
      }
    };
    check(spire.structure, CENTRE);
    for (const [i, r] of raised) for (const s of r.block.structures) check(s, i);
    if (hit >= 0) return hit;
    const p = st.pick(clientX, clientY);
    if (!p) return -1;
    const bx = Math.floor((p.x - ORIGIN) / PITCH), bz = Math.floor((p.z - ORIGIN) / PITCH);
    if (bx < 0 || bz < 0 || bx >= SIZE || bz >= SIZE) return -1;
    const c = blockCenter(bx, bz);
    if (Math.abs(p.x - c.x) > BLOCK / 2 + 2 || Math.abs(p.z - c.z) > BLOCK / 2 + 2) return -1;
    return bz * SIZE + bx;
  }

  // ---------- HUD ----------
  function toast(msg: string, kind = 'info'): void {
    if (kind === 'good' || kind === 'warn') audio.cue(kind);
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = msg;
    $('toasts').appendChild(el);
    while ($('toasts').children.length > 3) $('toasts').firstChild!.remove();
    setTimeout(() => el.remove(), 4200);
  }
  function attempt(err: string | null): boolean {
    if (err) toast(err, 'warn');
    else { sync(); advice = advise(state); }
    render(true);
    return !err;
  }
  const costHtml = (cost: Cost) => (Object.keys(cost) as ResKey[]).filter(k => cost[k])
    .map(k => `<span class="c-${k}${state.res[k] < (cost[k] ?? 0) ? ' short' : ''}">${fmt(cost[k]!)} ${LABEL[k]}</span>`).join(' ');
  function shortfall(cost: Cost): string {
    const parts = (Object.keys(cost) as ResKey[]).filter(k => state.res[k] < (cost[k] ?? 0)).map(k => `${fmt(Math.ceil((cost[k] ?? 0) - state.res[k]))} more ${RES_NAME[k]}`);
    return parts.length ? `Needs ${parts.join(' and ')}` : '';
  }
  const bar = (p: number) => `<div class="bar"><div style="width:${Math.round(Math.max(0, Math.min(1, p)) * 100)}%"></div></div>`;

  function topHtml(): string {
    const r = state.rates;
    const stat = (key: Icon, name: string, value: string, title: string, alert = false, extra = '') =>
      `<div class="chip c-${key} ${alert ? 'bad' : ''}" title="${title}"><b>${icon(key)}${name}</b><span>${value}</span>${extra}</div>`;
    const chip = (k: ResKey) => stat(k, RES_NAME[k], fmt(state.res[k]), RES_NAME[k] + ' and income per second', false,
      `<i class="${r.income[k] < 0 ? 'neg' : ''}">${signed(r.income[k])}</i>`);
    return chip('credits') + chip('alloy') + chip('food') + chip('data')
      + stat('power', 'Power', Math.floor(r.powerSupply) + '/' + Math.ceil(r.powerDemand), 'Power supply / demand', r.powerRatio < 1)
      + stat('citizens', 'Citizens', fmt(state.citizens) + '/' + fmt(r.housing), 'Citizens / homes', state.citizens >= r.housing)
      + stat('jobs', 'Jobs', fmt(r.employed) + '/' + fmt(r.workers), 'Workers employed / workforce')
      + stat('morale', 'Morale', Math.round(state.morale) + '%', 'Morale drives output and growth', state.morale < 35)
      + stat('trust', 'Trust', fmt(state.gov.trust), 'Public trust in city hall', state.gov.trust < 30) + threatChip(state);
  }

  function architectHtml(): string {
    if (relay.active) return '';
    const a = advice;
    const o = currentObjective(state);
    const objective = o >= 0 ? `<div class="objective"><b>Objective ${o + 1}/${OBJECTIVES.length}</b>${OBJECTIVES[o].text}</div>` : '<div class="objective"><b>All objectives met</b>The city is yours to shape.</div>';
    const pending = pendingHtml(state);
    if (pending) return pending;
    if (st.walking) return '';
    let proposal = '';
    if (a.kind !== 'wait') {
      const detail = a.kind === 'brief' ? ` <em>${CHARACTERS[a.character!].name}</em>` : '';
      proposal = `<div class="proposal"><div class="what">${a.title}${detail}</div><div class="cost">${costHtml(a.cost!)}</div>
        ${a.affordable ? '' : `<div class="need">${shortfall(a.cost!)}</div>`}
        <div class="btns"><button data-act="approve" class="primary ${a.affordable ? '' : 'off'}">Approve</button><button data-act="show">${icon('pin')} Inspect</button></div></div>`;
    }
    return `<button class="who" data-act="locate" data-k="${CENTRE}">${icon('architect')}Architect <span>LV. 0${state.architect}</span>${icon('next')}</button><p class="says">${a.reason}</p>${proposal}${objective}`;
  }

  function statLines(intent: Intent, character: Character, level: number): string[] {
    const stt = districtStats({ intent, character }, level);
    const lines: string[] = [];
    for (const k of Object.keys(stt.out) as ResKey[]) lines.push(`<span class="c-${k}">+${stt.out[k]!.toFixed(1)} ${RES_NAME[k]}/s</span> at full staff`);
    if (stt.housing) lines.push(`Homes for <b>${stt.housing}</b>`);
    if (stt.power > 0) lines.push(`<b>+${Math.round(stt.power)}</b> power`);
    if (stt.power < 0) lines.push(`<b>${Math.round(-stt.power)}</b> power draw`);
    if (stt.jobs) lines.push(`<b>${stt.jobs}</b> jobs`);
    if (stt.morale) lines.push(`<b>${signed(stt.morale, 0)}</b> morale`);
    return lines;
  }

  function siteHtml(): string {
    if (selected < 0) return '';
    const close = '<button data-act="close" class="x" aria-label="Close">✕</button>';
    if (selected === CENTRE) {
      const up = ARCHITECT_UPS[state.architect - 1];
      const body = state.archUp > 0
        ? `<p>Upgrading: ${Math.ceil(state.archUp)}s</p>${bar(1 - state.archUp / state.archTotal)}`
        : up ? `<div class="btns"><button data-act="upgrade" class="primary ${canAfford(state, up.cost) ? '' : 'off'}">Upgrade to level ${state.architect + 1}<small>${costHtml(up.cost)} · ${up.time}s</small></button></div>
            <p class="note">${shortfall(up.cost) || `Districts can then grow to level ${state.architect + 1}${state.architect === 1 ? ', and research unlocks' : ''}.`}</p>`
          : '<p class="note">The Architect is at its highest level.</p>';
      return `<div class="head"><h3>The Architect <em>Level ${state.architect}</em></h3>${close}</div>
        <p class="desc">The mind that designs and raises your city. Its spire houses the first citizens and powers the first grid.</p>${body}`;
    }
    const d = state.districts[selected];
    if (!d) {
      const intents = INTENT_ORDER.filter(k => k !== 'defence' || state.war).map(k => {
        const def = INTENTS[k], locked = def.unlock > state.architect;
        return `<button data-act="intent" data-k="${k}" class="intent ${draft.intent === k ? 'on' : ''} ${locked ? 'off' : ''}">
          <i style="background:${hex(INTENT_COLOR[k])}"></i>${def.name}<small>${locked ? `Architect level ${def.unlock}` : costHtml(briefCost(k, draft.character, 1))}</small></button>`;
      }).join('');
      const chars = CHARACTER_ORDER.map(k => `<button data-act="character" data-k="${k}" class="${draft.character === k ? 'on' : ''}">${CHARACTERS[k].name}</button>`).join('');
      const cost = briefCost(draft.intent, draft.character, 1);
      const adj = adjacency(state, selected, draft.intent).notes;
      const locked = INTENTS[draft.intent].unlock > state.architect;
      const recommended = advice.kind === 'brief' && advice.site === selected ? `<p class="note rec">The Architect recommends ${INTENTS[advice.intent!].name.toLowerCase()} here.</p>` : '';
      return `<div class="head"><h3>Lot ${String(selected + 1).padStart(2, '0')} <em>District brief</em></h3>${close}</div>${recommended}
        <label>What should stand here?</label><div class="intents">${intents}</div>
        <label>Character</label><div class="seg">${chars}</div><p class="note">${CHARACTERS[draft.character].desc}</p>
        <div class="forecast"><b>Forecast</b>${[...statLines(draft.intent, draft.character, 1), ...adj.map(n => `<span class="adj">${n}</span>`)].map(l => `<div>${l}</div>`).join('')}</div>
        <div class="btns"><button data-act="brief" class="primary ${locked || !canAfford(state, cost) ? 'off' : ''}">Issue brief<small>${costHtml(cost)} · ${Math.ceil(briefTime(draft.intent, 1) / state.mods.build)}s</small></button></div>
        ${locked ? '' : `<p class="note">${shortfall(cost)}</p>`}`;
    }
    const def = INTENTS[d.intent];
    const building = d.build > 0;
    const status = building
      ? `<p>${d.standing ? `Growing to level ${d.level}` : 'Rising'}: ${Math.ceil(d.build / state.mods.build)}s</p>${bar(1 - d.build / d.buildTotal)}`
      : def.jobs ? `<p>Staffed ${Math.round(d.staffing * 100)}%</p>${bar(d.staffing)}` : '';
    const adj = adjacency(state, selected, d.intent).notes;
    let action = '';
    if (!building) {
      if (d.level >= MAX_LEVEL) action = '<p class="note">At the highest level.</p>';
      else if (d.level >= state.architect) action = `<p class="note">Upgrade the Architect to level ${state.architect + 1} to grow this district.</p>`;
      else {
        const cost = briefCost(d.intent, d.character, d.level + 1);
        action = `<div class="btns"><button data-act="grow" class="primary ${canAfford(state, cost) ? '' : 'off'}">Grow to level ${d.level + 1}<small>${costHtml(cost)} · ${Math.ceil(briefTime(d.intent, d.level + 1) / state.mods.build)}s</small></button></div><p class="note">${shortfall(cost)}</p>`;
      }
    }
    return `<div class="head"><h3><i style="background:${hex(INTENT_COLOR[d.intent])}"></i>${def.name} <em>${CHARACTERS[d.character].name} · Level ${d.level}</em></h3>${close}</div>
      <p class="desc">${def.desc}</p>${status}
      <div class="forecast">${[...statLines(d.intent, d.character, Math.max(1, d.standing || d.level)), ...adj.map(n => `<span class="adj">${n}</span>`)].map(l => `<div>${l}</div>`).join('')}</div>
      ${action}
      <button class="wide" data-act="walk">${icon('street')} Walk this district</button>
      ${d.damage > 0.02 ? `<p class="alert">Damaged: running at ${Math.round((1 - d.damage) * 100)}%. Repairs are under way.</p>` : ''}
      <div class="btns">${state.war && !state.war.over ? '<button data-act="protect">Protect this district</button>' : ''}<button data-act="clear" class="danger">${confirmClear ? 'Confirm: clear this site' : 'Clear site'}</button></div>`;
  }

  const last: Record<string, string> = {};
  function setHtml(id: string, html: string): void {
    if (last[id] === html) return;
    const target = $(id);
    const focused = target.contains(document.activeElement) ? [...target.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1;
    last[id] = html;
    target.innerHTML = html;
    if (focused >= 0) target.querySelectorAll('button')[focused]?.focus({preventScroll: true});
    $(id).classList.toggle('empty', !html);
  }
  let hudT = 0, govT = 0;
  function render(force = false): void {
    if (!force && performance.now() - hudT < 250) return;
    hudT = performance.now();
    $('ui').classList.toggle('hidden', !running);
    if (!running) return;
    setHtml('chips', topHtml());
    setHtml('architect', architectHtml());
    setHtml('era', eraButton(state));
    const call = currentCall(state);
    if (call && notified !== state.channel!.history.length) {
      notified = state.channel!.history.length;
      if (notified > 0 && !overlay) {
        toast('Private line · ' + call.title, 'info');
        audio.cue('radio');
      }
    }
    $('radio').classList.toggle('incoming', !!call);
    setHtml('radio', radioBadge(state));
    $('pov').hidden = !st.walking;
    setHtml('pov', icon('focus') + (st.thirdPerson ? 'First person' : 'Third person'));
    $('track').hidden = !relay.active;
    if (relay.active) {
      const distance = relay.distance(st.walkPosition);
      const near = distance <= 3;
      const goal = near ? 'Read relay' : 'Reach the amber relay';
      setHtml('track', `<button data-act="read" ${near ? 'class="primary"' : 'disabled'}>${goal} · ${Math.ceil(distance)} m
        <small>${near ? (st.touch ? 'Tap to inspect' : 'Press E to inspect') : st.touch ? 'Drag to turn · Hold to walk' : 'WASD to walk · Drag to turn'}</small></button>
        <button data-act="field" aria-label="Restart walk" title="Restart walk">↻</button>
        <button data-act="radio" aria-label="Return to call">${icon('close')}</button>`);
    }
    if (!panel) setHtml('site', siteHtml());
    else if (force || performance.now() - govT > 600) {
      govT = performance.now();
      setHtml('site', panel === 'war' ? warHtml(state) : panel === 'govern' ? governHtml(state)
        : panel === 'map' ? districtMap(state, advice.site, INTENT_COLOR) : eraPanel(state, costHtml));
    }
    for (const name of ['war','govern','era','map']) $(name).classList.toggle('on', panel === name);
    $('war').hidden = !state.war;
    setHtml('pause', icon(paused ? 'play' : 'pause'));
    $('pause').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
    $('pause').classList.toggle('on', paused);
    $('speed').textContent = `${speed}×`;
    setHtml('view', st.walking ? icon('city') + 'Skyline' : icon('street') + 'Street');
    $('ui').classList.toggle('walking', st.walking);
    $('message').hidden = !(state.gov.pending && (panel || selected >= 0 || relay.active));
    $('ui').classList.toggle('clean', hidden);
    $('restore').hidden = !hidden;
  }

  function overlayHtml(): void {
    const el = $('overlay');
    el.className = overlay ? 'show ' + overlay : '';
    $('ui').inert = !!overlay;
    st.canvas.inert = !!overlay;
    const finale = ending(state);
    el.classList.toggle('firstCall', st.portrait);
    if (overlay === 'radio') {
      el.innerHTML = radioPanel(state,page,topic);
      return;
    }
    if (overlay === 'end') el.innerHTML = endHtml(state);
    else if (overlay === 'intro') el.innerHTML = titleScreen(mode, !!load(), vista, audio.enabled);
    else if (overlay === 'menu' || overlay === 'settings') el.innerHTML = settings(running, st.glow, st.rain.visible, audio.enabled, labels);
    else if (overlay === 'guide') el.innerHTML = guide();
    else if (overlay === 'replace') el.innerHTML = replaceCity(mode);
    else if (overlay === 'legacy' && finale) el.innerHTML = `<div class="card"><label>2250 &nbsp; / &nbsp; City legacy</label>
      <h1>${finale.title}</h1><p>${finale.text}</p><p class="note">${state.era.completed.map(id => PROJECTS[id].name).join(' · ')}</p>
      ${state.channel && currentCall(state) ? '<button class="wide primary" data-act="radio">Take the last call</button>' : ''}
      <div class="btns"><button class="primary" data-act="resume">Keep building</button><button data-act="walk">Walk the city</button></div></div>`;
    else el.innerHTML = '';
  }

  // ---------- Save ----------
  function save(): boolean {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, events: [] }));
      return true;
    } catch {
      toast('Device storage unavailable. This city has not been saved.', 'warn');
      return false;
    }
  }
  function load(): CityState | null {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      const s = raw ? (JSON.parse(raw) as CityState) : null;
      return s && s.version === 1 && Array.isArray(s.districts) && s.districts.length === SIZE * SIZE ? s : null;
    } catch { return null; }
  }

  function clearScene(): void {
    for (const [, r] of raised) { scene.remove(r.block.root, r.label); disposeBlock(r.block); r.label.material.dispose(); }
    relay.close();
    st.portrait = false;
    notified = -1;
    page = 'case'; topic = 'build';
    raised.clear();
    $('toasts').replaceChildren();
    hover = selected = -1;
    panel = null;
    hidden = false;
    eraIndex = 0;
    acc = saveT = adviceT = 0;
    speed = 1;
    draft = { intent: 'housing', character: 'balanced' };
  }
  function start(s: CityState): void {
    clearScene();
    st.setView(false);
    cityView();
    lotLines.visible = true;
    state = s;
    recompute(state);
    running = true; paused = false; overlay = null; confirmClear = false;
    eraIndex = state.era.completed.length;
    mode = state.war?.difficulty ?? 'peace';
    ambience();
    if (state.channel?.history.length === 0) {
      overlay = 'radio';
      st.thirdPerson = true;
      st.portrait = true;
      st.setView(true);
      audio.cue('radio');
    }
    shownOver = state.war?.over ?? null;
    sync(true);
    advice = advise(state);
    overlayHtml();
    hint();
    render(true);
  }

  function radio(destination: Page = 'case') {
    relay.close();
    st.walkHold = false;
    page = destination;
    overlay = 'radio';
    overlayHtml();
    render(true);
  }

  function hangup() {
    overlay = null;
    overlayHtml();
    render(true);
  }

  function readRelay() {
    if (!relay.active || relay.distance(st.walkPosition) > 3 || !inspectRelay(state)) return;
    save();
    audio.cue('good');
    radio(state.channel?.review ? 'review' : 'case');
  }

  // ---------- Actions ----------
  function act(el: HTMLElement): void {
    const k = el.dataset.k ?? '';
    if (el.dataset.act !== 'clear') confirmClear = false;
    audio.cue('click');
    switch (el.dataset.act) {
      case 'radio': radio(); return;
      case 'hangup': hangup(); return;
      case 'topic': topic = k as Topic; radio('ask'); return;
      case 'page': radio(k as Page); return;
      case 'pov': st.thirdPerson = !st.thirdPerson; break;
      case 'deduce': {
        const right = checkRecord(state,Number(el.dataset.n),Number(el.dataset.o));
        audio.cue(right ? 'good' : 'warn');
        save();
        radio(right ? 'case' : 'review');
        return;
      }
      case 'answer': {
        const first = state.channel?.history.length === 0;
        const choice = Number(el.dataset.o);
        const error = respond(state,Number(el.dataset.n),choice);
        if (error) { toast(error,'warn'); return; }
        advice = advise(state);
        sync();
        save();
        audio.cue('good');
        if (first) {
          st.portrait = false;
          st.setView(false);
          hangup();
          if (choice === 1) openPanel('map');
          else toast('Farms approved · Your seal is on the plans', 'info');
        } else radio('reply');
        return;
      }
      case 'follow':
        st.setView(false);
        hangup();
        if (k === 'inspect') {
          openPanel(null);
          selected = advice.site;
          if (advice.kind === 'brief') draft = { intent: advice.intent!, character: advice.character! };
          focus(selected);
        } else openPanel(k as Panel);
        break;
      case 'field': {
        const site = relaySite(state);
        if (site < 0) return;
        const dest = relay.start(site);
        st.setView(true, dest);
        hangup();
        break;
      }
      case 'read': readRelay(); return;
      case 'era': case 'map': case 'govern': case 'war':
        openPanel(panel === el.dataset.act ? null : el.dataset.act);
        return;
      case 'locate':
        st.setView(false);
        panel = null;
        selected = Number(k);
        focus(selected);
        break;
      case 'buildProject': {
        const id = k as ProjectId;
        if (attempt(beginProject(state, id))) {
          visit(id);
          save();
        }
        break;
      }
      case 'visit': visit(k as ProjectId); break;
      case 'home':
        st.setView(false);
        openPanel(null);
        cityView();
        break;
      case 'hide': hidden = !hidden; drawLots(); break;
      case 'guide': case 'settings': case 'replace': overlay = el.dataset.act; overlayHtml(); break;
      case 'back': overlay = running ? 'menu' : 'intro'; overlayHtml(); break;
      case 'title':
        if (!save()) { overlay = null; overlayHtml(); break; }
        st.setView(false);
        clearScene();
        preview();
        break;
      case 'screen':
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen().catch(() => {});
        break;
      case 'vista':
        vista = (vistas.length + vista + Number(k)) % vistas.length;
        composition(camera, controls, vista);
        overlayHtml();
        break;
      case 'sound': case 'glow': case 'rain': case 'labels':
        if (el.dataset.act === 'sound') audio.set(!audio.enabled);
        if (el.dataset.act === 'glow') st.glow = !st.glow;
        if (el.dataset.act === 'rain') st.rain.visible = !st.rain.visible;
        if (el.dataset.act === 'labels') labels = !labels;
        try { localStorage.setItem('city-display', JSON.stringify({glow: st.glow, rain: st.rain.visible, labels})); } catch { /* optional */ }
        ambience();
        overlayHtml();
        break;
      case 'approve': {
        const a = advice;
        if (a.kind === 'wait') break;
        if (!a.affordable) { toast(shortfall(a.cost!) || 'Not yet', 'warn'); break; }
        const err = a.kind === 'brief' ? brief(state, a.site, a.intent!, a.character!) : a.kind === 'grow' ? grow(state, a.site) : upgradeArchitect(state);
        if (attempt(err)) focus(a.site);
        break;
      }
      case 'show': panel = null; selected = advice.site; if (advice.kind === 'brief') draft = { intent: advice.intent!, character: advice.character! }; focus(advice.site); break;
      case 'intent': draft.intent = k as Intent; break;
      case 'character': draft.character = k as Character; break;
      case 'brief':
        if (attempt(brief(state, selected, draft.intent, draft.character))) {
          focus(selected);
          if (innerWidth <= 760) openPanel(null);
        }
        break;
      case 'grow': attempt(grow(state, selected)); break;
      case 'upgrade': attempt(upgradeArchitect(state)); break;
      case 'clear':
        if (!confirmClear) confirmClear = true;
        else { confirmClear = false; attempt(clearSite(state, selected)); }
        break;
      case 'message': if (relay.active) st.setView(false); openPanel(null); return;
      case 'close': openPanel(null); return;
      case 'mode': mode = modes[(modes.indexOf(mode) + Number(k) + modes.length) % modes.length]; overlayHtml(); break;
      case 'posture': warAct(w => setPosture(w, k as Posture)); break;
      case 'fleet': warAct(w => { const n = Number(el.dataset.o); return n > 0 ? commissionFleet(state, w, n) : standDownFleet(w, -n); }); break;
      case 'objective': warAct(w => setObjective(state, w, (k === 'none' ? { kind: 'none' } : { kind: k, rival: el.dataset.r as RivalId }) as Objective)); break;
      case 'protect': if (warAct(w => setObjective(state, w, { kind: 'protect', site: selected }))) toast('The Architect will defend this district first', 'good'); break;
      case 'op': if (warAct(w => launchOperation(state, w, k as Op, (el.dataset.r as RivalId) ?? null))) toast('Operation launched', 'info'); break;
      case 'offer': if (warAct(w => propose(state, w, el.dataset.r as RivalId, (k === 'tribute' ? { kind: 'tribute', credits: 500 } : { kind: k }) as Offer))) toast('Message sent', 'info'); break;
      case 'policy': { const err = setPolicy(state, k as PolicyKey, Number(el.dataset.o)); if (err) toast(err, 'warn'); break; }
      case 'autonomy': setAutonomy(state, Number(el.dataset.o)); break;
      case 'decide': { const err = decide(state, Number(el.dataset.o) as 0 | 1); if (err) toast(err, 'warn'); else sync(); break; }
      case 'walk':
        st.setView(true, selected < 0 ? undefined : blockCenter(selected % SIZE, Math.floor(selected / SIZE)));
        overlay = null;
        overlayHtml();
        break;
      case 'resume': overlay = running ? null : 'intro'; overlayHtml(); break;
      case 'new': case 'free': {
        const city = newGame(1 + Math.floor(Math.random() * 9999), mode);
        if (el.dataset.act === 'new') city.channel = openChannel();
        start(city);
        save();
        break;
      }
      case 'continue': { const s = load(); if (s) start(s); break; }
    }
    render(true);
  }
  /** Run a conflict command, show its refusal reason if any, and pass on whatever the engine reports. */
  function warAct(fn: (w: NonNullable<CityState['war']>) => string | null): boolean {
    const w = state.war;
    if (!w) return false;
    const err = fn(w);
    if (err) toast(err, 'warn');
    for (const ev of w.events.splice(0)) toast(ev.msg, ev.kind);
    return !err;
  }
  function visit(id: ProjectId) {
    st.setView(false);
    flyTo = null;
    const p = landmarkPosition(id);
    controls.target.copy(p);
    camera.position.copy(p).add(new THREE.Vector3(p.x === -500 ? 1 : 0.4, 0.36, p.x === -500 ? 0.4 : 1).multiplyScalar((p.y + 145) * (camera.aspect < 0.8 ? 1.6 : 1.4)));
    controls.update();
    if (innerWidth <= 760) openPanel(null);
  }
  /** Swing the orbit camera to look at a site without changing its distance. */
  function focus(i: number): void {
    if (i < 0 || st.walking) return;
    if (Math.abs(controls.target.x) > 380 || Math.abs(controls.target.z) > 380) cityView();
    const c = i === CENTRE ? { x: 0, z: 0 } : blockCenter(i % SIZE, Math.floor(i / SIZE));
    flyTo = new THREE.Vector3(c.x, controls.target.y, c.z);
    if (reduced) panToSite(1);
  }
  function panToSite(fraction: number) {
    if (!flyTo) return;
    const delta = flyTo.clone().sub(controls.target);
    if (delta.lengthSq() < 0.04 || fraction === 1) flyTo = null;
    else delta.multiplyScalar(fraction);
    controls.target.add(delta);
    camera.position.add(delta);
  }
  for (const id of ['ui', 'overlay']) {
    let pressed: HTMLElement | null = null;
    const action = (e: Event) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (el) act(el);
    };
    // A tap on the canvas can reveal a button directly underneath it.
    // Only activate touches that actually started on the button.
    $(id).addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      if (e.pointerType === 'touch') pressed = (e.target as HTMLElement).closest('[data-act]');
      else action(e);
    });
    $(id).addEventListener('pointercancel', () => { pressed = null; });
    $(id).addEventListener('pointerup', e => {
      if (e.pointerType !== 'touch') return;
      const el = pressed;
      pressed = null;
      if (el && el.contains(document.elementFromPoint(e.clientX, e.clientY))) act(el);
    });
    $(id).addEventListener('click', e => { if (!e.detail) action(e); });
  }
  $('menu').innerHTML = icon('menu');
  $('restore').innerHTML = icon('hide');
  $('home').innerHTML = icon('focus');
  $('hide').innerHTML = icon('hide');
  $('map').innerHTML = icon('map') + 'Map';
  $('govern').innerHTML = icon('govern') + 'Govern';
  $('war').innerHTML = icon('war') + 'Defence';
  $('govern').dataset.act = 'govern';
  $('war').dataset.act = 'war';
  $('pause').addEventListener('click', () => { paused = !paused; render(true); });
  $('speed').addEventListener('click', () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; render(true); });
  $('view').addEventListener('click', () => st.setView(!st.walking));
  $('menu').addEventListener('click', () => { overlay = 'menu'; overlayHtml(); });
  document.addEventListener('fullscreenchange', overlayHtml);

  let hintTimer = 0;
  function hint(): void {
    $('hint').classList.remove('fade');
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => $('hint').classList.add('fade'), 8000);
    $('hint').textContent = st.walking
      ? (st.touch ? 'Drag to look around. Hold the button to walk.' : 'Drag to look. W A S D or arrow keys to walk, Shift to run.')
      : (st.touch ? 'Tap a lot to brief the Architect. Drag to orbit, pinch to zoom.' : 'Click a lot to brief the Architect. Drag to orbit, scroll to zoom, right-drag to pan.');
  }
  st.onView = street => {
    ($('walk-hold') as HTMLElement).hidden = !(street && st.touch);
    flyTo = null;
    if (street) openPanel(null);
    else relay.close();
    ambience();
    if (street) hover = -1;
    lotLines.visible = !street;
    hint();
    render(true);
  };
  const hold = $('walk-hold');
  hold.addEventListener('pointerdown', e => { st.walkHold = true; hold.setPointerCapture(e.pointerId); });
  for (const ev of ['pointerup', 'pointercancel']) hold.addEventListener(ev, () => { st.walkHold = false; });

  // Lot picking: a press and release without dragging.
  let down: { x: number; y: number; id: number } | null = null;
  st.canvas.addEventListener('pointerdown', e => { if (e.button === 0) down = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  st.canvas.addEventListener('pointercancel', () => { down = null; });
  st.canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && !st.walking && running && !overlay && e.buttons === 0) hover = siteAt(e.clientX, e.clientY);
  });
  st.canvas.addEventListener('pointerleave', () => { hover = -1; });
  st.canvas.addEventListener('pointerup', e => {
    const d = down;
    down = null;
    if (!d || d.id !== e.pointerId || st.walking || !running || overlay || hidden) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7) return;
    const i = siteAt(e.clientX, e.clientY);
    confirmClear = false;
    selected = i;
    if (i >= 0) { panel = null; $('site').scrollTop = 0; }
    if (i >= 0 && !state.districts[i] && advice.kind === 'brief' && advice.site === i) draft = { intent: advice.intent!, character: advice.character! };
    render(true);
  });
  addEventListener('keydown', e => {
    if (!e.repeat && running && !overlay && !hidden) {
      if (e.code === 'KeyQ') { radio(); return; }
      if (st.walking && e.code === 'KeyV') { st.thirdPerson = !st.thirdPerson; render(true); return; }
      if (st.walking && e.code === 'KeyE') { readRelay(); return; }
    }
    if (e.key === 'Escape') {
      if (st.portrait) return;
      if (overlay === 'end' || overlay === 'intro') return;
      if (overlay) {
        overlay = running ? (overlay === 'guide' ? 'menu' : null) : 'intro';
        overlayHtml();
      } else if (hidden) { hidden = false; drawLots(); }
      else if (panel || selected >= 0) openPanel(null);
      else if (st.walking) st.setView(false);
      else { overlay = 'menu'; overlayHtml(); }
      render(true);
    } else if (e.key === ' ' && running && !overlay && !st.walking && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault(); paused = !paused; render(true);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && running && !isLost(state)) save();
    prev = performance.now();
    audio.visibility(document.hidden);
  });
  addEventListener('pagehide', () => { if (running && !isLost(state)) save(); });

  // ---------- Loop ----------
  let prev = performance.now(), acc = 0, saveT = 0, adviceT = 0;
  const rising: Structure[] = [];
  function frame(now: number): void {
    const simDelta = Math.min(1, Math.max(0, (now - prev) / 1000));
    const dt = Math.min(0.12, simDelta);
    prev = now;
    if (running && !overlay && !paused && !document.hidden) {
      acc += simDelta * speed;
      let n = 0;
      while (acc >= DT && n++ < 40) { tick(state); acc -= DT; }
      if (acc > DT) acc = 0;
      sync();
      saveT += simDelta; adviceT += simDelta;
      if (saveT > 15 && !isLost(state)) { saveT = 0; save(); }
      if (adviceT >= 1) { adviceT = 0; advice = advise(state); }
      for (const ev of state.events.splice(0)) toast(ev.msg, ev.kind);
      if (eraIndex !== state.era.completed.length) {
        eraIndex = state.era.completed.length;
        st.invalidateShadows();
        ambience();
        if (ending(state)) {
          hidden = false;
          st.setView(false);
          cityView();
          camera.position.set(530, 325, 610);
          openPanel(null);
          overlay = 'legacy';
          overlayHtml();
        }
        if (!isLost(state)) save();
      }
      // The war is decided: show the outcome once. A lost city is over; a won one carries on.
      const over = state.war?.over ?? null;
      if (over && over !== shownOver) {
        shownOver = over;
        overlay = 'end';
        if (isLost(state)) { try { localStorage.removeItem(SAVE_KEY); } catch { /* storage unavailable */ } } else save();
        overlayHtml();
      }
    }
    lotLines.visible = running && !hidden && !st.walking;
    for (const [i, r] of raised) {
      const damaged = (state.districts[i]?.damage ?? 0) > 0.15;
      r.label.visible = lotLines.visible && (labels || damaged || selected === i || hover === i || !!state.districts[i]?.build);
      r.label.material.color.setHex(damaged ? 0xff5a4d : 0xffffff);
    }
    // Animate on the simulation clock, interpolated between ticks, so pause and speed apply.
    const clock = state.time + (running && !overlay && !paused ? acc : 0);
    rising.length = 0;
    for (const [i, r] of raised) {
      r.block.structures.forEach((s, k) => {
        if (s.done) return;
        const d = state.districts[i]!;
        animateStructure(r.block, s, k, d.buildTotal - d.build + (clock - state.time) * state.mods.build);
        if (s.done) st.invalidateShadows();
        if (!s.done && s.p > s.from) rising.push(s);
      });
    }
    putMarker(selMarker, !lotLines.visible || selected === CENTRE ? -1 : selected);
    putMarker(hoverMarker, !lotLines.visible || hover === selected || hover === CENTRE ? -1 : hover);
    const showAdvice = lotLines.visible && advice.kind === 'brief' && advice.site !== selected && !st.walking;
    putMarker(adviceMarker, showAdvice ? advice.site : -1);
    adviceMarker.scale.setScalar(1 + (reduced ? 0 : Math.sin(now / 300) * 0.03));
    if (flyTo) panToSite(1 - Math.exp(-simDelta * 8));
    if (!running && !reduced) composition(camera, controls, vista, now / 1000);
    relay.update(camera,now / 1000);
    monuments.update(landmarks(state), clock);
    life.update(running ? clock : now / 1000, camera, running ? state.citizens : 1600, state.gov.policies.oversight, !!state.gov.strike, st.glow, st.rain.visible);
    st.frame(dt, now / 1000, rising, spire.structure, spire.top, rising.length > 0 || state.archUp > 0);
    render();
    requestAnimationFrame(frame);
  }

  function preview() {
    running = false;
    flyTo = null;
    state = newGame(1, 'peace');
    overlay = 'intro';
    composition(camera, controls, vista);
    stagePreview((i, intent, level) => {
      state.districts[i] = {intent, level, standing: level, character: 'balanced', build: 0, buildTotal: 0, damage: 0, staffing: 1};
    });
    sync(true);
    lotLines.visible = false;
    overlayHtml();
    render(true);
  }
  preview();
  requestAnimationFrame(frame);

  (window as unknown as Record<string, unknown>).__city = {
    get state() { return state; },
    start: (seed = 1, m: Mode = 'peace') => start(newGame(seed, m)),
    run: (seconds: number) => { for (let i = 0; i < seconds / DT; i++) tick(state); sync(); advice = advise(state); render(true); },
    approve: () => { const el = document.createElement('i'); el.dataset.act = 'approve'; act(el); },
    select: (i: number) => { selected = i; render(true); },
    screen: (i: number) => { const c = blockCenter(i % SIZE, Math.floor(i / SIZE)); const v = new THREE.Vector3(c.x, 0, c.z).project(camera); const r = st.canvas.getBoundingClientRect(); return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }; },
    stage: st,
  };
}
