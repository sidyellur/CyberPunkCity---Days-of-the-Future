import { describe, expect, it } from 'vitest';
import { brief, damageDistrict, DT, recompute, type CityState } from '../src/city/model';
import { newGame, tick } from '../src/city/engine';
import { decide, INITIATIVES, setAutonomy } from '../src/city/governance';
import { beginProject, ending, eraGoals, landmarks, PROJECTS, projectStatus, type ProjectId } from '../src/city/eras';

function run(s: CityState, seconds: number) {
  for (let i = 0; i < seconds / DT; i++) tick(s);
}

function starter() {
  const s = newGame(11, 'peace');
  brief(s, 31, 'farms', 'balanced');
  brief(s, 39, 'park', 'balanced');
  run(s, 15);
  return s;
}

describe('landmarks', () => {
  it('requires completed districts, the right era and payment, then locks in one choice', () => {
    const s = newGame(7, 'peace');
    brief(s, 31, 'farms', 'balanced');
    brief(s, 39, 'park', 'balanced');
    expect(eraGoals(s)[0].value).toBe(0);
    expect(beginProject(s, 'canopy')).toMatch(/districts/);
    run(s, 15);
    expect(beginProject(s, 'sentinel')).toMatch(/era/);
    s.res.credits = 0;
    expect(beginProject(s, 'canopy')).toMatch(/resources/);
    expect(s.era.active).toBeNull();
    s.res.credits = 500;
    const alloy = s.res.alloy;
    expect(beginProject(s, 'canopy')).toBeNull();
    expect(beginProject(s, 'fusion')).toMatch(/rising/);
    expect(s.res.credits).toBe(500 - PROJECTS.canopy.cost.credits!);
    expect(s.res.alloy).toBe(alloy - PROJECTS.canopy.cost.alloy!);
    run(s, PROJECTS.canopy.time);
    expect(s.era.completed).toEqual(['canopy']);
    expect(projectStatus(s, 'fusion')).toMatch(/era/);
    expect(ending(s)).toBeNull();
  });

  it('migrates old cities and resumes a half-built project without paying twice', () => {
    const s = starter();
    Reflect.deleteProperty(s, 'era');
    recompute(s);
    expect(landmarks(s)).toEqual([]);
    beginProject(s, 'fusion');
    run(s, PROJECTS.fusion.time / 2);
    expect(landmarks(s)[0].progress).toBeCloseTo(0.5);
    const copy: CityState = JSON.parse(JSON.stringify(s));
    recompute(copy);
    for (const city of [s, copy]) run(city, PROJECTS.fusion.time / 2 + 1);
    expect(copy).toEqual(s);
    expect(landmarks(s)).toEqual([{ id: 'fusion', progress: 1 }]);
  });

  it('changes the economy according to the choice, without compounding on each tick', () => {
    const gardens = starter(), reactor = starter();
    beginProject(gardens, 'canopy');
    beginProject(reactor, 'fusion');
    for (const s of [gardens, reactor]) run(s, 40);
    expect(reactor.rates.powerSupply - gardens.rates.powerSupply).toBe(36);
    expect(gardens.rates.income.food).toBeGreaterThan(reactor.rates.income.food + 1);
    expect(gardens.mods.draw).toBeCloseTo(1.1);
    expect(reactor.mods.out.alloy).toBeCloseTo(1.25);
    expect(gardens.gov.trust).toBeGreaterThan(reactor.gov.trust);
  });

  it('repairs faster with a foundry and applies the Forum opening only once', () => {
    const s = starter();
    s.war = newGame(11, 'normal').war!;
    s.era.completed = ['fusion', 'foundry'];
    s.era.active = { id: 'forum', progress: 0.999 };
    const rival = s.war.rivals.meridian;
    const before = rival.relations;
    damageDistrict(s, 39, 0.5);
    run(s, 10);
    expect(s.districts[39]!.damage).toBeCloseTo(0.42);
    expect(s.mods.build).toBeCloseTo(1.5);
    expect(rival.relations - before).toBeCloseTo(30, 0); // includes passive diplomatic drift
    expect(s.mods.out.credits).toBeCloseTo(0.9);
  });

  it('waits for a free decision slot, survives a reload and acts on the answer once', () => {
    const s = starter();
    beginProject(s, 'canopy');
    s.gov.pending = { id: 'automation', kind: 'initiative', t: 50, total: 50, site: -1 };
    run(s, 46);
    expect(s.gov.pending?.id).toBe('automation');
    const copy: CityState = JSON.parse(JSON.stringify(s));
    decide(copy, 1);
    run(copy, 1);
    expect(copy.gov.pending?.id).toBe('canopy');
    decide(copy, 0);
    run(copy, 1);
    expect(copy.mods.out.alloy).toBeCloseTo(1.35);
    run(copy, 121);
    expect(copy.mods.out.alloy).toBeCloseTo(1);
    expect(copy.gov.pending).toBeNull();
  });

  it('leaves lost cities frozen', () => {
    const s = starter();
    s.war = newGame(11, 'normal').war!;
    s.war.over = 'lose';
    expect(beginProject(s, 'fusion')).toMatch(/fallen/);
    run(s, 30);
    expect(landmarks(s)).toEqual([]);
  });
});

// No seeded stockpiles or free upgrades. A player delegates routine briefs,
// responds to crises and commissions each landmark when the treasury permits.
for (const [path, title] of [
  [['canopy', 'arcology', 'forum', 'tether'], 'The Orbital Republic'],
  [['fusion', 'foundry', 'sentinel', 'ark'], 'The Watchful Stars'],
] as [ProjectId[], string][]) {
  it(`a delegated city can reach ${title} and keep playing`, () => {
    const s = newGame(11, 'peace');
    setAutonomy(s, 2);
    let first = Infinity;
    for (let i = 0; i < 60 * 60 / DT && !ending(s); i++) {
      tick(s);
      if (i % 40) continue;
      const p = s.gov.pending;
      if (p) decide(s, p.kind === 'initiative' && INITIATIVES[p.id].troubling ? 1 : 0);
      if (!s.era.active && !beginProject(s, path[s.era.completed.length])) first = Math.min(first, s.time);
    }
    expect(first).toBeLessThan(60);
    expect(s.era.completed).toEqual(path);
    const epilogue = ending(s);
    expect(epilogue?.title).toBe(title);
    expect(eraGoals(s)).toEqual([]);
    expect(landmarks(s).map(p => p.id)).toEqual(path);
    const time = s.time;
    run(s, 60);
    expect(ending(s)).toEqual(epilogue);
    expect(s.time).toBeGreaterThan(time);
  }, 30000);
}
