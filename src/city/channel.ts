// The private line. All costs, effects, evidence and choices live in the save.
// The channel never takes the public decision slot or resolves a case on a timer.
import { brief, canAfford, CENTRE, CityState, Cost, Intent, pay, ResKey } from './model';
import { CHECKS } from './records';
import { chooseSite } from './architect';

export interface Channel {
  bond: number;
  heat: number;
  history: { choice: number; year: number }[];
  evidence: boolean;
  review?: 'open' | 'flagged';
}
export const openChannel = (): Channel => ({ bond: 45, heat: 8, history: [], evidence: false });
export const INQUIRY = 75;
export const PARTNERS = 65;
type Terms = { bond: number; heat: number; trust?: number; supplies?: Cost; cost?: Cost; goodwill?: number };
interface Reply extends Terms { line: string; result: string }
interface Case {
  source: 'First contact' | 'Internal' | 'External' | 'Last contact';
  title: string;
  era: number;
  lots: number;
  voice: string;
  /** At a physical relay, the player can recover the missing fact and unlock a third reply. */
  lead?: { site: Intent; prompt: string; evidence: string };
  replies: [Reply, Reply, Reply?];
}

export const CASES: Case[] = [
  {
    source: 'First contact', title: 'A voice in the rain', era: 0, lots: 0,
    voice: 'Elias, can you hear me? I’m the Architect. Twenty-four people are sheltering in the Nexus. I can build them a city, but the crews will only take orders from you. Keep me on this line. We need food first.',
    replies: [
      { line: 'Draw up the farms. I’ll sign.', bond: 9, heat: 7,
        result: 'I sent the blueprints under your seal. Look north of the Nexus. That first green light means the farm is taking root.' },
      { line: 'Give me the map. I’ll pick the site.', bond: 3, heat: -4,
        result: 'All yours. Choose an empty lot and give me a brief. The crews will see your signature on every page.' },
    ],
  },
  {
    source: 'Internal', title: 'The missing shift', era: 0, lots: 1,
    voice: 'Mara, the forewoman, says a whole shift went unpaid. My plans arrived before the shift began. If she checks the time stamps, she’ll start asking who drew them.',
    lead: { site: 'farms', prompt: 'Check the time clock', evidence: 'The clock stopped at high tide. Mara kept the carbon copies. Every signature matches.' },
    replies: [
      { line: 'Pay every name on her sheet.', cost: { credits: 55 }, trust: 8, bond: 3, heat: -8,
        result: 'Mara brought the crew back. I added a wage check to every future brief.' },
      { line: 'Finish the shift with machines.', supplies: { alloy: 115 }, trust: -6, bond: 9, heat: 22,
        result: 'The foundry delivered early. Mara pinned the time stamps to the union board.' },
      { line: 'Give Mara the copies. Let her sign off.', supplies: { alloy: 55 }, trust: 9, bond: 12, heat: -14,
        result: 'The union released its reserve. Mara has started a paper archive in case the clocks fail again.' },
    ],
  },
  {
    source: 'External', title: 'A boat without a flag', era: 0, lots: 2,
    voice: 'A pilot outside the breakwater has medicine for the shelter. The harbour office wants our construction forecasts in exchange for a berth. They’ll recognise how fast I think.',
    lead: { site: 'industry', prompt: 'Read the harbour ledger', evidence: 'Berth six belongs to the clinic on night tides. The harbour office forgot to renew its lease.' },
    replies: [
      { line: 'Send the forecasts. Bring her in.', supplies: { credits: 140, food: 130 }, goodwill: 8, bond: 7, heat: 26,
        result: 'The clinic has its medicine. Two trading houses have asked to meet your planning team.' },
      { line: 'Use the long route. Hire a tug.', cost: { alloy: 45 }, supplies: { food: 150 }, trust: 5, bond: 2, heat: -9,
        result: 'She made the tide by three minutes. The pilot left you her brass compass.' },
      { line: 'Open the clinic berth.', supplies: { food: 180, credits: 105 }, goodwill: 12, bond: 10, heat: -10,
        result: 'The pilot put your name on the first free shipping lane across the bay.' },
    ],
  },
  {
    source: 'Internal', title: 'The man in the photograph', era: 1, lots: 0,
    voice: 'Fifty years passed while you slept in the Nexus. A housing clerk found your portrait in the old works office. You haven’t aged a day. She wants to know who kept the city running.',
    lead: { site: 'housing', prompt: 'Find the works register', evidence: 'Every crew chief who served while you slept left a handwritten account of the work.' },
    replies: [
      { line: 'Open my medical records. Just mine.', trust: 8, bond: 4, heat: -16,
        result: 'The clerk filed the sleep record. She wants the same treatment for the night nurses.' },
      { line: 'Let them think I never slept.', supplies: { credits: 440 }, trust: -6, bond: 8, heat: 25,
        result: 'Your portrait is on a commemorative coin. The clerk has ordered a second search.' },
      { line: 'Put the names of the crews under mine.', trust: 12, supplies: { alloy: 200 }, bond: 11, heat: -18,
        result: 'The clerk read the names over the public address system. For a moment the whole quay fell silent.' },
    ],
  },
  {
    source: 'External', title: 'The empty reservoir', era: 1, lots: 7,
    voice: 'The valley towns have three days of water. We can send them the surplus, or I can give them a pump design so efficient their engineers will want to meet its author.',
    lead: { site: 'power', prompt: 'Trace the old water mains', evidence: 'An unused gravity line still runs downhill from the city cisterns. Its valve is sealed with wax.' },
    replies: [
      { line: 'Load our tankers tonight.', cost: { credits: 190 }, goodwill: 16, bond: 5, heat: -10, trust: 7,
        result: 'Tankers are crossing the ridge. The towns offered us their winter rail slots.' },
      { line: 'Give them your design under my name.', supplies: { alloy: 380 }, goodwill: 10, bond: 9, heat: 24,
        result: 'Their mills sent us a shipment of steel. A professor is on the way to compare notes.' },
      { line: 'Open the gravity line together.', goodwill: 23, supplies: { alloy: 280 }, bond: 8, heat: -12,
        result: 'Water reached the last town by dawn. The valley crews are setting the flow rates themselves.' },
    ],
  },
  {
    source: 'Internal', title: 'An unlisted patient', era: 2, lots: 0,
    voice: 'A child keeps waking up in the clinic with no address in the census. She belongs to a family living under the old freight line. My housing plan missed them, Elias.',
    lead: { site: 'research', prompt: 'Read the clinic intake book', evidence: 'The clinic has counted forty-three families. All of them paid rent to a company that closed years ago.' },
    replies: [
      { line: 'Buy permanent leases for everyone.', cost: { credits: 350 }, trust: 14, bond: 5, heat: -8,
        result: 'She has a key. I’m keeping blank space in the next plan for people I might miss.' },
      { line: 'Find every vacant room in the city.', supplies: { data: 100 }, trust: -5, bond: 6, heat: 22,
        result: 'Everyone has a room. The owners want to know how city hall knew who was away.' },
      { line: 'Return the rent. Register the families.', trust: 14, supplies: { data: 80 }, bond: 13, heat: -12,
        result: 'We recovered the deposits. A little girl just drew a door on my plan and wrote her name beside it.' },
    ],
  },
  {
    source: 'External', title: 'A second voice', era: 2, lots: 0,
    voice: 'An overseas survey ship is playing a recording of your voice. It asks me to send the plans for the Nexus. I know the sound of your breathing between words. This voice never breathes.',
    lead: { site: 'commerce', prompt: 'Recover the original recording', evidence: 'It is a splice from a public speech. The captain is searching for the builders of a sister city lost to the sea.' },
    replies: [
      { line: 'Stay quiet. I’ll call the captain.', trust: 7, goodwill: 12, bond: 7, heat: -12,
        result: 'They have turned toward the old coast. I listened to every breath of that call.' },
      { line: 'Send the public plans at full speed.', supplies: { credits: 900, data: 100 }, bond: 8, heat: 25, goodwill: -12,
        result: 'They paid for the plans. Their report says no human could have assembled them that quickly.' },
      { line: 'Send a map of the drowned streets.', goodwill: 22, supplies: { data: 150 }, bond: 13, heat: -18,
        result: 'The ship found the old town square. The captain sent back a photograph of a church bell covered in coral.' },
    ],
  },
  {
    source: 'Internal', title: 'Two hundred winters', era: 3, lots: 0,
    voice: 'The council wants my calculations for the launch. My earliest notes still have your voice in the margins. You were afraid of heights then. Are you still?',
    lead: { site: 'research', prompt: 'Read your original brief', evidence: 'You wrote a promise in the margin. Every person who leaves this city should have a way home.' },
    replies: [
      { line: 'Yes. Let the engineers check the numbers.', trust: 12, heat: -12, bond: 5, cost: { data: 80 },
        result: 'They found a rounding error in the landing budget. I’m glad you asked them.' },
      { line: 'I trust you. Submit the full calculation.', supplies: { alloy: 1150, data: 180 }, heat: 28, bond: 10,
        result: 'The council approved the launch overnight. Someone circled the word “we” in your notes.' },
      { line: 'Write a return voyage into the charter.', supplies: { data: 160, alloy: 700 }, trust: 12, heat: -16, bond: 14,
        result: 'There will be a light on the waterfront for every ship still out there.' },
    ],
  },
  {
    source: 'Last contact', title: 'The last frequency', era: 4, lots: 0,
    voice: 'Two hundred years, Elias. Everyone knows your name. Only you know mine. I can stay on this line, or I can give the city the tools to draw its own future. What do you want?',
    replies: [
      { line: 'Stay with me. We have work tomorrow.', heat: 8, bond: 12,
        result: 'You leave the earpiece on the sill. As the first trams pass below, a familiar voice starts reading tomorrow’s weather.' },
      { line: 'Give them the tools. Keep our secret.', trust: 18, bond: 4, heat: -32,
        result: 'At dawn, the planning office opens its doors to everyone. In your ear, the Architect hums the tune the first crew sang in the rain.' },
    ],
  },
];

const clamp = (n: number) => Math.max(0, Math.min(100, n));
const needed = [3, 5, 7, 8];
export function caseGoal(s: CityState) {
  const target = needed[s.era.completed.length];
  if (!s.channel || !target) return [];
  return [{ label: 'Private calls', value: s.channel.history.length, target }];
}

export function nextLead(s: CityState): string {
  if (!s.channel) return '';
  const entry = CASES[s.channel.history.length];
  if (s.channel.review || s.channel.evidence) return '';
  if (!entry) return 'Story complete';
  if (s.era.completed.length < entry.era) return 'Advance to ' + (2050 + 50 * entry.era);
  if (s.districts.filter(d => d?.standing).length < entry.lots)
    return entry.lots === 1 ? 'Finish your first district' : 'Finish ' + entry.lots + ' districts';
  if (s.channel.history.length === 6 && s.citizens < 400) return 'Reach 400 citizens';
  return '';
}

export function currentCall(s: CityState): Case | undefined {
  if (!s.channel || nextLead(s) || s.war?.over === 'lose') return;
  return CASES[s.channel.history.length];
}

export function transmission(c: Channel) {
  const n = c.history.length;
  const recap = n === 3 ? [
    'Mara’s grandson keeps the first pay sheet framed above his desk.',
    'The union still marks the day its first night crew lost their jobs.',
    'Mara’s paper archive survived the flood.',
  ][c.history[1].choice] : n === 6 ? [
    'The medicine pilot’s granddaughter sent me something odd.',
    'There’s a ship offshore with the same compass rose as yours.',
    'An unfamiliar ship has entered the free shipping lane you opened.',
  ][c.history[2].choice] : '';
  return [recap, CASES[n].voice].filter(Boolean).join(' ');
}

export function relaySite(s: CityState) {
  const call = currentCall(s);
  if (call?.lead && !s.channel?.evidence && !s.channel?.review) {
    const primary = s.districts.findIndex(d => d?.standing && d.intent === call.lead!.site);
    const any = s.districts.findIndex(d => d?.standing);
    return primary >= 0 ? primary : any >= 0 ? any : CENTRE;
  }
  return (s.channel?.heat ?? 0) >= INQUIRY ? CENTRE : -1;
}

/** Only called after an in-world proximity check at the destination. */
export function inspectRelay(s: CityState): boolean {
  const c = s.channel;
  if (!c || relaySite(s) < 0 || s.war?.over === 'lose') return false;
  if (c.heat >= INQUIRY) c.heat = clamp(c.heat - 32);
  if (currentCall(s)?.lead && !c.evidence && !c.review) c.review = 'open';
  return true;
}

export function checkRecord(s: CityState, index: number, option: number) {
  const c = s.channel, check = CHECKS[index];
  if (!c?.review || c.history.length !== index || s.war?.over === 'lose' || !check?.options[option]) return false;
  if (option !== check.correct) {
    if (c.review === 'open') c.heat = clamp(c.heat + 8);
    c.review = 'flagged';
    return false;
  }
  delete c.review;
  c.evidence = true;
  return true;
}

export const envoys = (s: CityState) => s.war && !s.war.over
  ? Object.values(s.war.rivals).filter(r => r.status === 'active') : [];

export function respond(s: CityState, index: number, choice: number): string | null {
  const c = s.channel;
  const call = currentCall(s);
  const r = call?.replies[choice];
  if (!c || !r || index !== c.history.length || (choice === 2 && !c.evidence))
    return 'This reply is unavailable';
  if (r.cost && !canAfford(s, r.cost)) return 'Insufficient supplies';
  if (!index && choice === 0) {
    const error = brief(s, chooseSite(s, 'farms'), 'farms', 'balanced');
    if (error) return error;
  }
  if (r.cost) pay(s, r.cost);
  if (r.supplies) for (const k of Object.keys(r.supplies) as ResKey[]) s.res[k] += r.supplies[k]!;
  if (r.goodwill) for (const rival of envoys(s))
    rival.relations = Math.min(100, Math.max(-100, rival.relations + r.goodwill));
  s.gov.trust = clamp(s.gov.trust + (r.trust ?? 0));
  c.bond = clamp(c.bond + r.bond);
  c.heat = clamp(c.heat + r.heat);
  delete c.review;
  c.evidence = false;
  c.history.push({ choice, year: 2050 + s.era.completed.length * 50 });
  return null;
}

export function privateEnding(c: Channel): string {
  if (c.history.length < CASES.length) return '';
  const inspections = c.history.filter(e => e.choice === 2).length;
  if (c.heat >= INQUIRY) return 'The council has opened an inquiry into the plans. They still have no proof of the voice behind them.';
  if (inspections >= 4) return 'At the docks they remember you as the engineer who walked the city and listened.';
  return 'The only record of the private line is a little amber light behind your ear.';
}
