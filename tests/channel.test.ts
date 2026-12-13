import { describe, it, expect } from 'vitest';
import { CHECKS } from '../src/city/records';
import { newGame, tick } from '../src/city/engine';
import { CASES, checkRecord, inspectRelay, currentCall, nextLead, openChannel, privateEnding, relaySite, respond, transmission } from '../src/city/channel';
import { beginProject, ending, ERAS } from '../src/city/eras';
import { decide, INITIATIVES, setAutonomy } from '../src/city/governance';
import { brief, CENTRE, CityState, DT, recompute } from '../src/city/model';

function story() {
  const s = newGame(11,'normal');
  s.channel = openChannel();
  return s;
}
function advance(s: CityState, seconds: number) {
  for (let i=0; i<seconds/DT; i++) tick(s);
}

describe('Elias and the private line', () => {
  it('funds the requested farm exactly once and leaves manual site selection free', () => {
    const s = story(), manual = story();
    expect(respond(s,0,0)).toBeNull();
    expect(s.districts[31]?.intent).toBe('farms');
    expect(s.res.credits).toBe(600);
    expect(nextLead(s)).toMatch(/first district/);
    expect(respond(manual,0,1)).toBeNull();
    expect(manual.districts.some(Boolean)).toBe(false);
    expect(manual.res.credits).toBe(700);
    expect(relaySite(s)).toBe(-1);
    advance(s,16);
    expect(respond(s,0,0)).toBeTruthy();
    expect(currentCall(s)).toBe(CASES[1]);
  });

  it('unlocks an evidence reply once, survives save and feeds back into the next era', () => {
    const s = story();
    respond(s,0,0);
    advance(s,16);
    expect(respond(s,1,2)).toBeTruthy();
    expect(relaySite(s)).toBe(31);
    expect(inspectRelay(s)).toBe(true);
    expect(inspectRelay(s)).toBe(false);
    const copy: CityState = JSON.parse(JSON.stringify(s));
    recompute(copy);
    const original = copy.channel!.heat;
    expect(respond(copy,1,2)).toBeTruthy();
    expect(checkRecord(copy,1,0)).toBe(false);
    expect(checkRecord(copy,1,2)).toBe(false);
    expect(copy.channel!.heat).toBe(original+8);
    expect(checkRecord(copy,1,1)).toBe(true);
    const before = copy.res.alloy;
    expect(respond(copy,1,2)).toBeNull();
    expect(copy.res.alloy).toBe(before+55);
    expect(copy.channel!.evidence).toBe(false);
    expect(brief(copy,39,'industry','balanced')).toBeNull();
    advance(copy,18);
    expect(copy.mods.build).toBeCloseTo(1.12);
    expect(beginProject(copy,'canopy')).toMatch(/Private calls/);
    const old = copy.war!.rivals.meridian.relations;
    expect(respond(copy,2,0)).toBeNull();
    expect(copy.war!.rivals.meridian.relations).toBe(old+8);
    expect(beginProject(copy,'canopy')).toBeNull();
    advance(copy,25);
    expect(transmission(copy.channel!)).toMatch(/archive/);
  });

  it('a council inquiry cuts commercial returns until you visit a relay', () => {
    const s = story();
    respond(s,0,0);
    advance(s,16);
    respond(s,1,1);
    s.channel!.heat=99;
    tick(s);
    expect(s.mods.out.credits).toBeCloseTo(.85);
    expect(relaySite(s)).toBe(CENTRE);
    expect(inspectRelay(s)).toBe(true);
    tick(s);
    expect(s.channel!.heat).toBe(67);
    expect(s.mods.out.credits).toBe(1);
    expect(relaySite(s)).toBe(-1);
  });

  it('checks costs before applying any choices and freezes the line on defeat', () => {
    const s = story();
    respond(s,0,0);
    advance(s,16);
    s.res.credits=0;
    const copy = JSON.stringify(s);
    expect(respond(s,1,0)).toBeTruthy();
    expect(JSON.stringify(s)).toBe(copy);
    s.war!.over='lose';
    expect(inspectRelay(s)).toBe(false);
    expect(respond(s,1,1)).toBeTruthy();
  });

  it('reaches 2250 from a new city with delegated building and no seeded stockpile', () => {
    const s = story();
    s.war = null;
    respond(s,0,0);
    setAutonomy(s,2);
    for (let i=0; i<3600/DT && s.channel!.history.length < CASES.length; i++) {
      tick(s);
      if (i % 40) continue;
      const p = s.gov.pending;
      if (p) decide(s,p.kind==='initiative' && INITIATIVES[p.id].troubling ? 1 : 0);
      if (currentCall(s)) {
        const n = s.channel!.history.length;
        const field = inspectRelay(s);
        if (field) expect(checkRecord(s,n,CHECKS[n].correct)).toBe(true);
        expect(respond(s,s.channel!.history.length,field ? 2 : 0)).toBeNull();
      }
      if (!s.era.active && s.era.completed.length<4) beginProject(s, ERAS[s.era.completed.length].choices[0]);
    }
    expect(s.channel!.history).toHaveLength(CASES.length);
    expect(ending(s)?.title).toBe('The Orbital Republic');
    expect(privateEnding(s.channel!)).toMatch(/walked/);
    expect(currentCall(s)).toBeUndefined();
    expect(nextLead(s)).toBe('Story complete');
  }, 30000);
});
