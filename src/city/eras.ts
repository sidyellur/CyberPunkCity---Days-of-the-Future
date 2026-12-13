// Layer 4. A city can take either path at each milestone. These decisions belong
// to the player even when the Architect has authority to build whole districts.
import { canAfford, emit, pay, type CityState, type Cost } from './model';
import { caseGoal } from './channel';
import type { Effect } from './governance';

export type ProjectId = 'canopy' | 'fusion' | 'arcology' | 'foundry' | 'forum' | 'sentinel' | 'tether' | 'ark';
export interface Landmark {
  id: ProjectId;
  /** Fraction of construction complete, independent of frame rate. */
  progress: number;
}
export interface EraState {
  completed: ProjectId[];
  active: Landmark | null;
  /** Only announce each opening once, even if the population subsequently falls. */
  announced?: boolean;
  /** A question from each landmark's first users. Don't displace an existing crisis. */
  hearings?: { id: ProjectId; due: number }[];
}
interface Project {
  name: string;
  desc: string;
  effect: string;
  cost: Cost;
  time: number;
  /** Permanent effects that stack with policies and initiatives. */
  modifiers: Effect;
}

export const PROJECTS: Record<ProjectId, Project> = {
  canopy: {
    name: 'Rain Canopy',
    desc: 'Catch the monsoon above the towers and irrigate public orchards.',
    effect: '+1.5 food/s per green space level, +5 morale, +10% power draw.',
    cost: { credits: 100, alloy: 60 }, time: 24,
    modifiers: { morale: 5, draw: 1.1 },
  },
  fusion: {
    name: 'Fusion Heart',
    desc: 'Let the Architect run a miniature sun inside the city.',
    effect: '+36 power, +25% industrial alloy, −5 trust.',
    cost: { credits: 125, alloy: 80 }, time: 24,
    modifiers: { out: { alloy: 1.25 }, trust: -5 },
  },
  arcology: {
    name: 'Sky Arcology',
    desc: 'Connect the upper floors of every housing district to a second street.',
    effect: '+35% district homes, +20% growth, +15% power draw.',
    cost: { credits: 550, alloy: 380 }, time: 45,
    modifiers: { housing: 1.35, growth: 1.2, draw: 1.15 },
  },
  foundry: {
    name: 'Auto Foundry',
    desc: 'Print replacements for damaged buildings before their crews arrive.',
    effect: '+50% district build speed, double repairs, −8 Labour satisfaction.',
    cost: { credits: 450, alloy: 450 }, time: 45,
    modifiers: { build: 1.5, groups: { labour: -8 } },
  },
  forum: {
    name: 'Open Forum',
    desc: 'Let residents and visiting envoys petition city hall in person.',
    effect: '+10 trust, +30 rival relations on opening, −10% commerce credits.',
    cost: { credits: 1700, alloy: 1000, data: 90 }, time: 60,
    modifiers: { trust: 10, out: { credits: 0.9 } },
  },
  sentinel: {
    name: 'Sentinel',
    desc: 'Give the Architect a live feed from every street and home.',
    effect: '+30 defence, +50% research data, −8 trust.',
    cost: { credits: 1300, alloy: 1250, data: 120 }, time: 60,
    modifiers: { out: { data: 1.5 }, trust: -8 },
  },
  tether: {
    name: 'Star Tether',
    desc: 'Lift cargo into orbit and bring asteroid ore home on the return trip.',
    effect: '+50% commerce credits, +25% industrial alloy, +20% power draw.',
    cost: { credits: 5000, alloy: 3600, data: 350 }, time: 90,
    modifiers: { out: { credits: 1.5, alloy: 1.25 }, draw: 1.2 },
  },
  ark: {
    name: 'Seed Ark',
    desc: 'Launch a living archive and a crew to start a city beyond Earth.',
    effect: '+8 morale, +50% farm output and research data, −15% commerce credits.',
    cost: { credits: 4200, alloy: 3000, data: 500 }, time: 90,
    modifiers: { morale: 8, out: { food: 1.5, data: 1.5, credits: 0.85 } },
  },
};

interface Choice { label: string; note: string; effect: Effect }
interface Hearing { title: string; text: string; choices: [Choice, Choice] }

/** One hearing per opening. Governance presents it just like a city event. */
export const HEARINGS: Record<ProjectId, Hearing> = {
  canopy: {
    title: 'Who owns the rain?',
    text: 'The Canopy holds more water than forecast. Growers and the foundry crews both need the surplus.',
    choices: [
      { label: 'Cool the foundries', note: '+35% alloy', effect: { out: { alloy: 1.35 } } },
      { label: 'Irrigate the farms', note: '+40% farm output', effect: { out: { food: 1.4 } } },
    ],
  },
  fusion: {
    title: 'Light after midnight',
    text: 'With power to spare, should the Fusion Heart light the docks for night work or the public squares for dancing?',
    choices: [
      { label: 'Light the docks', note: '+30% credits, −4 morale', effect: { out: { credits: 1.3 }, morale: -4 } },
      { label: 'Light the squares', note: '+6 morale', effect: { morale: 6 } },
    ],
  },
  arcology: {
    title: 'Keys to the sky',
    text: 'Merchants want exclusive use of the upper walkways. The neighbours have already planted gardens there.',
    choices: [
      { label: 'Keep the gardens', note: '+6 morale, +6 trust', effect: { morale: 6, trust: 6 } },
      { label: 'Lease the walkways', note: '+40% credits, −5 trust', effect: { out: { credits: 1.4 }, trust: -5 } },
    ],
  },
  foundry: {
    title: 'Last shift',
    text: 'The Auto Foundry just finished a week of work in an hour. The crews are asking what they do tomorrow.',
    choices: [
      { label: 'Train engineers', note: '+12 Labour satisfaction, +25% data', effect: { groups: { labour: 12 }, out: { data: 1.25 } } },
      { label: 'Retire the crews', note: '−15% jobs, +30% alloy', effect: { jobs: 0.85, out: { alloy: 1.3 } } },
    ],
  },
  forum: {
    title: 'The first petition',
    text: 'A student asks the Forum to let anyone inspect the forecasts used to plan new districts.',
    choices: [
      { label: 'Open the records', note: '+10 trust, −20% data', effect: { trust: 10, out: { data: 0.8 } } },
      { label: 'Sell access', note: '+25% credits, −8 Commons satisfaction', effect: { out: { credits: 1.25 }, groups: { commons: -8 } } },
    ],
  },
  sentinel: {
    title: 'A right to disappear',
    text: 'A couple want Sentinel to forget their first date. The ruling will apply to everyone.',
    choices: [
      { label: 'Allow deletion', note: '+12 trust, −25% data', effect: { trust: 12, out: { data: 0.75 } } },
      { label: 'Keep the archive', note: '+35% data, −6 trust', effect: { out: { data: 1.35 }, trust: -6 } },
    ],
  },
  tether: {
    title: 'One lift left',
    text: 'Every freight slot is booked through winter. Who gets the last daily lift?',
    choices: [
      { label: 'Public passengers', note: '+10 morale', effect: { morale: 10 } },
      { label: 'Ore carriers', note: '+50% alloy', effect: { out: { alloy: 1.5 } } },
    ],
  },
  ark: {
    title: 'A reply to the settlers',
    text: 'The Seed Ark crew want to write their own charter. The Architect has already prepared one for them.',
    choices: [
      { label: 'Let them decide', note: '+10 trust, +5 morale', effect: { trust: 10, morale: 5 } },
      { label: 'Send the charter', note: '+20% output, −10 trust', effect: { outAll: 1.2, trust: -10 } },
    ],
  },
};

interface Goal { label: string; value: number; target: number }
interface Era {
  name: string;
  year: number;
  choices: ProjectId[];
  goals: (s: CityState) => Goal[];
}
const districts = (s: CityState, target: number): Goal => ({
  label: 'Built districts', value: s.districts.filter(d => d?.standing).length, target,
});
const citizens = (s: CityState, target: number): Goal => ({
  label: 'Citizens', value: Math.floor(s.citizens), target,
});
const architect = (s: CityState, target: number): Goal => ({
  label: 'Architect level', value: s.architect, target,
});

export const ERAS: Era[] = [
  { name: 'Foundation', year: 2050, choices: ['canopy', 'fusion'], goals: s => [districts(s, 2)] },
  { name: 'Expansion', year: 2100, choices: ['arcology', 'foundry'], goals: s => [citizens(s, 150), districts(s, 7)] },
  { name: 'Ascension', year: 2150, choices: ['forum', 'sentinel'], goals: s => [
    citizens(s, 400), architect(s, 2),
    { label: 'Research districts', value: s.districts.filter(d => d?.intent === 'research' && d.standing).length, target: 1 },
  ] },
  { name: 'Orbit', year: 2200, choices: ['tether', 'ark'], goals: s => [
    citizens(s, 900), architect(s, 3),
    { label: 'Level 3+ districts', value: s.districts.filter(d => d && d.standing >= 3).length, target: 1 },
  ] },
  { name: 'Legacy', year: 2250, choices: [], goals: () => [] },
];

const current = (s: CityState) => ERAS[s.era.completed.length];
export const eraGoals = (s: CityState): Goal[] => [...current(s).goals(s), ...caseGoal(s)];
const unmetGoal = (s: CityState) => eraGoals(s).find(g => g.value < g.target);

export function projectStatus(s: CityState, id: ProjectId): string | null {
  if (s.war?.over === 'lose') return 'The city has fallen';
  if (s.era.active) return 'A landmark is already rising';
  if (!current(s).choices.includes(id)) return 'Unavailable in this era';
  const goal = unmetGoal(s);
  if (goal) return `${goal.label} · ${goal.value} / ${goal.target}`;
  if (!canAfford(s, PROJECTS[id].cost)) return 'Not enough resources';
  return null;
}

export function beginProject(s: CityState, id: ProjectId): string | null {
  const error = projectStatus(s, id);
  if (error) return error;
  pay(s, PROJECTS[id].cost);
  s.era.active = { id, progress: 0 };
  emit(s, `Construction started on ${PROJECTS[id].name}`);
  return null;
}

/** The skyline records choices in chronological order. Don't expose mutable state to the renderer. */
export function landmarks(s: CityState): Landmark[] {
  const result = s.era.completed.map(id => ({ id, progress: 1 }));
  if (s.era.active) result.push({ ...s.era.active });
  return result;
}

export function stepEras(s: CityState, dt: number): void {
  const e = s.era;
  if (e.hearings?.length && e.hearings[0].due <= s.time && !s.gov.pending) {
    const hearing = e.hearings.shift()!;
    s.gov.pending = { id: hearing.id, kind: 'event', t: 60, total: 60, site: -1 };
    emit(s, HEARINGS[hearing.id].title);
  }
  if (!e.active) {
    if (!e.announced && current(s).choices.length && !unmetGoal(s)) {
      e.announced = true;
      emit(s, `Choose a landmark to enter ${ERAS[e.completed.length + 1].year}`, 'good');
    }
    return;
  }
  const id = e.active.id;
  // A paid commission keeps its promised deadline through strikes and brownouts.
  e.active.progress += dt / PROJECTS[id].time;
  if (e.active.progress < 1 - 1e-9) return;

  e.completed.push(id);
  (e.hearings ??= []).push({ id, due: s.time + 20 });
  e.active = null;
  e.announced = false;
  if (id === 'forum' && s.war && !s.war.over) {
    for (const rival of Object.values(s.war.rivals)) {
      if (rival.status === 'active') rival.relations = Math.min(100, rival.relations + 30);
    }
  }
  emit(s, `${PROJECTS[id].name} complete · ${current(s).year} · ${current(s).name}`, 'good');
}

/** Civic life and rivalries continue after the epilogue. */
export function ending(s: CityState): { title: string; text: string } | null {
  if (current(s).choices.length) return null;
  const [power, city, government, launch] = s.era.completed;
  const street = power === 'canopy' ? 'Orchards bloom' : 'A second sun burns';
  const skyline = city === 'arcology' ? 'above streets suspended in the clouds.' : 'above factories that can rebuild themselves.';
  const publicLife = government === 'forum'
    ? 'Even now, an apprentice can stand in the Forum and challenge your decisions.'
    : 'The Architect knows the name of every citizen who looks up.';
  const horizon = launch === 'ark'
    ? 'Tonight the first message arrives from your settlers. They want to design their own city.'
    : 'Every dusk the last lift to orbit fills with workers headed for the asteroid mines.';
  const title = launch === 'ark'
    ? (government === 'forum' ? 'A Free Horizon' : 'The Watchful Stars')
    : (government === 'forum' ? 'The Orbital Republic' : 'The Iron Meridian');
  return { title, text: `${street} ${skyline} ${publicLife} ${horizon}` };
}
