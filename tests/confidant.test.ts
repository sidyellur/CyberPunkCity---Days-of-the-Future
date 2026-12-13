import { describe, expect, it } from 'vitest';
import { advise } from '../src/city/architect';
import { CASES, INQUIRY, PARTNERS, checkRecord, inspectRelay, openChannel, respond } from '../src/city/channel';
import { consult, TOPICS } from '../src/city/confidant';
import { DIFFICULTIES, propose } from '../src/city/conflict';
import { newGame, tick } from '../src/city/engine';
import { brief } from '../src/city/model';

describe('Elias’s private radio', () => {
  it('gives the same advice after a save and spends no time, resources or randomness', () => {
    const s = newGame(22);
    s.channel = openChannel();
    const before = JSON.stringify(s);
    for (const topic of TOPICS) {
      const message = consult(s, topic);
      expect(message).toEqual(consult(JSON.parse(before), topic));
      expect(message.question.endsWith('?')).toBe(true);
      expect(message.answer).not.toMatch(/undefined|NaN/);
      expect(Boolean(message.action)).toBe(Boolean(message.label));
    }
    expect(JSON.stringify(s)).toBe(before);
  });

  it('identifies the actual proposal and only quotes missing supplies when short', () => {
    const s = newGame(22);
    const first = consult(s, 'build');
    expect(first.action).toBe('inspect');
    expect(first.answer).toContain(`vertical farms on lot ${advise(s).site + 1} in 14 seconds`);
    expect(first.answer).toContain('100 credits and 60 alloy');
    s.res.alloy = 50.6;
    expect(consult(s, 'build').answer).toContain('short 10 alloy');
  });

  it('respects landmark prerequisites including unanswered private calls', () => {
    const s = newGame(22, 'peace');
    brief(s, 31, 'farms', 'balanced');
    brief(s, 39, 'park', 'balanced');
    for (let i = 0; i < 160; i++) tick(s);
    expect(consult(s, 'build').action).toBe('era');
    expect(consult(s, 'build').answer).toMatch(/Rain Canopy.*Fusion Heart/);
    s.channel = openChannel();
    expect(consult(s, 'build').action).not.toBe('era');
  });

  it('distinguishes trust, strike risk and actual unrest', () => {
    const s = newGame(22, 'peace');
    s.gov.trust = 29.9;
    expect(consult(s, 'people').answer).toContain('growth rate in half');
    s.gov.trust = 17;
    expect(consult(s, 'people').answer).toContain('leaving');
    s.gov.trust = 60;
    s.gov.groups.labour.sat = 24;
    expect(consult(s, 'people').answer).toContain('below 28');
    s.gov.policies.oversight = 2;
    expect(consult(s, 'people').answer).not.toContain('walk out');
    s.gov.strike = { group: 'enterprise', t: 12.2 };
    expect(consult(s, 'people').answer).toMatch(/research.*half speed.*13 seconds/);
  });

  it('follows the first incoming rival and the outcome of diplomacy', () => {
    const s = newGame(22, 'hard');
    const w = s.war!;
    expect(consult(s, 'outside').answer).toContain(`${DIFFICULTIES.hard.grace} seconds`);
    w.time = DIFFICULTIES.hard.grace;
    w.rivals.karst.muster = 10;
    w.rivals.meridian.muster = 1.1;
    expect(consult(s, 'outside').answer).toMatch(/2 seconds.*Meridian Exchange.*truce/);
    expect(propose(s, w, 'meridian', { kind: 'truce' })).toBeNull();
    expect(consult(s, 'outside').answer).toMatch(/10 seconds.*Karst Hold/);
    w.over = 'win';
    expect(consult(s, 'outside').action).not.toBe('war');
    expect(consult(newGame(22, 'peace'), 'outside').action).not.toBe('war');
  });

  it('carries the final decision into the next conversation after 2250', () => {
    const s = newGame(22, 'peace');
    s.channel = openChannel();
    s.channel.history = CASES.map(c => ({ choice: 0, year: 2050 + c.era * 50 }));
    expect(consult(s, 'secret').answer).toMatch(/rain/);
    s.channel.history[CASES.length - 1].choice = 1;
    expect(consult(s, 'secret').action).toBe('map');
    s.channel.heat = INQUIRY;
    expect(consult(s, 'secret').answer).toMatch(/Nexus/);
  });

  it('remembers the player’s actual words and recognises an inspection', () => {
    const s = newGame(22, 'peace');
    s.channel = openChannel();
    expect(respond(s, 0, 0)).toBeNull();
    expect(consult(s, 'secret').answer).toContain(CASES[0].replies[0].line);
    expect(consult(s, 'people').answer).toContain('20 jobs opening up on lot 32');
    for (let i = 0; i < 160; i++) tick(s);
    s.channel.heat = INQUIRY;
    expect(consult(s, 'secret').answer).toMatch(/15%.*lot 32/);
    expect(inspectRelay(s)).toBe(true);
    expect(consult(s, 'secret').answer).toContain('field notes');
    expect(checkRecord(s,1,1)).toBe(true);
    expect(consult(s, 'secret').answer).toContain('third way');
    expect(respond(s, 1, 2)).toBeNull();
    expect(s.channel.bond).toBeGreaterThanOrEqual(PARTNERS);
    expect(consult(s, 'secret').answer).toContain('12% faster');
  });
});
