// Private radio. Each reply is a read-only snapshot, never an order or a roll of the dice.
import { advise } from './architect';
import { CASES, INQUIRY, PARTNERS, currentCall, relaySite } from './channel';
import { DIPLOMACY, RIVALS, threatSummary } from './conflict';
import { ERAS, PROJECTS, projectStatus } from './eras';
import { GROUPS, GROUP_ORDER, strikeThreshold } from './governance';
import { CENTRE, INTENTS, briefTime, districtStats, type CityState, type GroupKey, type ResKey } from './model';

export const TOPICS = ['build', 'people', 'outside', 'secret'] as const;
export type Topic = typeof TOPICS[number];
type Reply = {
  question: string;
  answer: string;
  action?: 'inspect' | 'govern' | 'war' | 'era' | 'map';
  label?: string;
};

const count = (n: number, name: string) => `${n} ${name}${n === 1 ? '' : 's'}`;
const time = (seconds: number) => count(Math.ceil(seconds), 'second');
const residents = (s: CityState) => Math.floor(s.citizens);

function build(s: CityState): Reply {
  const a = advise(s);
  const r = s.rates;
  const era = ERAS[s.era.completed.length];
  // The waterfront can wait if the city can't keep its lights on or feed itself.
  const ready = era.choices.filter(id => !projectStatus(s, id));
  if (r.income.food >= 0 && r.powerRatio >= 1 && ready.length) {
    const dilemma = [
      'The Rain Canopy would turn parks into orchards. The Fusion Heart would give us 36 power and cost you some public trust.',
      'The Sky Arcology fits 35% more people in our housing districts. The Auto Foundry doubles repair speed, but the crews fear for their jobs.',
      'The Open Forum gives people a place to question your decisions. Sentinel lets me watch them even at home.',
      'The Star Tether brings ore back to the city. The Seed Ark takes our people beyond it, perhaps for good.',
    ];
    return {
      question: 'What am I giving up when I sign this?',
      answer: `${dilemma[s.era.completed.length]} I can only build one, Elias.`,
      action: 'era', label: ready.length === 1 ? 'Check project costs' : 'Compare both designs',
    };
  }
  if (a.kind === 'wait') {
    if (s.era.active) {
      const project = PROJECTS[s.era.active.id];
      return {
        question: 'Can I tell the crews when we open?',
        answer: `I need another ${time((1 - s.era.active.progress) * project.time)} for the ${project.name}. We’ve already paid for the work. You can give them your word.`,
        action: 'era', label: 'Check construction',
      };
    }
    const site = s.districts.findIndex(d => d && d.build > 0);
    const d = s.districts[site];
    return {
      question: 'Where would you go if you could leave the Nexus?',
      answer: d
        ? `Lot ${site + 1}. I’ve got ${time(d.build / s.mods.build)} of work left on ${INTENTS[d.intent].name.toLowerCase()} there. Walk over and see how it looks from the street.`
        : `I’d walk the streets with you. I know how many people live here, all ${residents(s)} of them, but I’ve never had to find my way home in the rain.`,
      action: 'map', label: 'Choose a district',
    };
  }
  const cost = a.cost!;
  const bill = (Object.keys(cost) as ResKey[]).map(k =>
    [Math.ceil(cost[k]! - (a.affordable ? 0 : s.res[k])), k] as const)
    .filter(([n]) => n > 0).map(([n, k]) => k === 'credits' ? count(n, 'credit') : `${n} ${k}`).join(' and ');
  const price = a.affordable ? `It’ll cost ${bill}.` : `We’re still short ${bill}.`;
  if (a.kind === 'upgrade') return {
    question: 'Can I keep growing without clearing a block?',
    answer: `Upgrade me at the Nexus and I can take districts to level ${s.architect + 1}. The lower floors stay open while I work. ${price}`,
    action: 'inspect', label: 'Inspect the Nexus',
  };
  const intent = a.intent!;
  const site = a.site + 1;
  const name = INTENTS[intent].name.toLowerCase();
  const plan = a.kind === 'grow'
    ? `I’d take ${name} on lot ${site} to level ${s.districts[a.site]!.level + 1}.`
    : `I can put ${name} on lot ${site} in ${time(briefTime(intent, 1) / s.mods.build)}.`;
  const why = {
    farms: r.starving ? 'People are going hungry, Elias.' : `We’ve got ${Math.floor(s.res.food)} units of food for ${residents(s)} people.`,
    power: r.powerRatio < 1 ? `The grid only covers ${Math.floor(100 * r.powerRatio)}% of demand.` : 'The grid has little room for another block.',
    housing: `We have room for ${r.housing} and ${residents(s)} already live here.`,
    park: s.era.completed.includes('canopy') ? 'The Rain Canopy can feed people here without a farm crew.' : 'People need a patch of green close to home.',
    research: 'I need research data to design taller districts.',
    industry: 'We’ll need alloy for the next round of construction.',
    commerce: 'A market here would help pay for our next project.',
    defence: 'I want our neighbours to think twice about testing us.',
  }[intent];
  return { question: 'Which permit should I sign next?', answer: `${why} ${plan} ${price}`, action: 'inspect', label: `Inspect lot ${site}` };
}

function people(s: CityState): Reply {
  const g = s.gov;
  const reply = (question: string, answer: string): Reply => ({ question, answer, action: 'govern', label: 'Review policy' });
  if (g.strike) {
    const consequence = {
      labour: 'The farms are down to 60% of their usual output.',
      enterprise: 'Commerce and research are both running at half speed.',
      commons: 'Nobody new is moving in while people are in the streets.',
    }[g.strike.group];
    return reply('How long can I keep the city running like this?',
      `${consequence} I expect another ${time(g.strike.t)} of unrest. Hear ${GROUPS[g.strike.group].name} out before you sign another policy.`);
  }

  const trust = Math.floor(g.trust);
  if (g.trust < 30) {
    const cost = g.trust < 18 && s.citizens > 20 ? 'People are leaving.' : 'Low trust cuts our growth rate in half.';
    const change = g.autonomy >= 2 ? 'Give me less authority for a while.' :
      g.policies.oversight !== 0 ? 'I’d switch oversight to Private lives when you can.' : 'I’d give the least satisfied group a seat at your table.';
    return reply('Do they still believe me?', `Public trust is at ${trust}, Elias. ${cost} ${change}`);
  }

  const group = GROUP_ORDER.reduce((a, b) => g.groups[a].sat <= g.groups[b].sat ? a : b);
  const sat = Math.floor(g.groups[group].sat);
  const limit = strikeThreshold(g);
  if (sat < 50) {
    const advice: Record<GroupKey, string> = {
      labour: g.policies.hours !== 2 ? 'I’d offer a short week, even if production slips.' : 'I’d ask the crews who gets first claim on new homes.',
      enterprise: g.policies.wealth !== 0 ? 'I’d consider an open market, though the crews will object.' : 'I’d ask the traders about their working hours.',
      commons: g.policies.oversight !== 0 ? 'I’d let people have their privacy back.' : 'I’d look for room for another park.',
    };
    const strike = sat < limit ? `They could walk out at any point below ${limit}. ` : '';
    return reply('Who am I letting down?', `${GROUPS[group].name} is at ${sat} satisfaction. ${strike}${advice[group]}`);
  }
  const idle = s.rates.workers - s.rates.employed;
  if (s.rates.starving) return {
    question: 'How many people have to go hungry before I say something?',
    answer: 'The cupboards are empty, Elias. I’ll put workers on the farms ahead of every other job. Find me a place to grow food.',
    action: 'map', label: 'Check the farms',
  };
  if (idle > s.rates.workers / 4) {
    const site = s.districts.findIndex(d => d && !d.standing && INTENTS[d.intent].jobs > 0);
    const d = s.districts[site];
    const jobs = d && Math.round(districtStats(d, d.level).jobs * s.mods.jobs);
    const plan = d ? `I’ve got ${jobs} jobs opening up on lot ${site + 1} in about ${time(d.build / s.mods.build)}. Show them where to report.`
      : 'That’s enough to hurt Labour’s confidence in you. I’d give them a site and a start date.';
    return {
      question: 'What do I tell the people waiting for work?',
      answer: `I count ${idle} out of ${s.rates.workers} workers without a shift. ${plan}`,
      action: 'map', label: d ? `Find lot ${site + 1}` : 'Plan a workplace',
    };
  }
  return reply('Do they know who’s making these decisions?',
    `They see your name on the orders, Elias. Public trust stands at ${trust}. I’d listen to ${GROUPS[group].name} first, even on a good day.`);
}

function outside(s: CityState): Reply {
  const w = s.war;
  if (!w || w.over === 'win') return {
    question: 'Can I look past the harbour yet?',
    answer: w ? `The rivals have stood down. I still count ${residents(s)} people here who need a future. What would you build for them in peacetime?`
      : 'No rival city is preparing a raid. I’d spend the quiet planning the waterfront. Every landmark we put there is a promise you’ll have to keep.',
    action: 'era', label: 'View the waterfront plan',
  };
  if (w.over === 'lose') return { question: 'Can you still hear me?', answer: 'I hear you, Elias. We’ve lost the Nexus. Stay with me until the lights go out.' };

  const t = threatSummary(s, w);
  const reply = (question: string, answer: string): Reply => ({ question, answer, action: 'war', label: 'Contact rivals' });
  const incoming = t.rivals.filter(r => r.raidIn !== null).sort((a, b) => a.raidIn! - b.raidIn!)[0];
  if (incoming) {
    const rival = w.rivals[incoming.id];
    const offer = rival.relations >= RIVALS[rival.id].tradeAt ? 'A trade agreement would call them back.' :
      rival.relations >= DIPLOMACY.truceRelations && rival.truceCooldown <= 0 ? 'A truce would call them back.' :
      rival.truceCooldown > 0 ? 'They won’t discuss another truce yet.' : 'Ask about a truce, but I can’t promise they’ll agree.';
    return reply('How long do I have to talk them down?', `I make it ${time(incoming.raidIn!)} before the raid from ${incoming.name} arrives. ${offer} They need to hear your voice, Elias.`);
  }
  const active = t.rivals.filter(r => r.status === 'active');
  const focus = active.find(r => r.threat === 'severe') ?? active.find(r => r.threat === 'high')
    ?? active.find(r => r.stance === 'hostile') ?? active.find(r => r.id === 'meridian') ?? active[0];
  const r = w.rivals[focus.id];
  const tradeAt = RIVALS[r.id].tradeAt;
  const offer = r.trade > 0 ? `Our trade agreement has ${time(r.trade)} left.` :
    r.relations >= tradeAt ? 'They’re ready to trade if you call.' :
    `We need ${count(Math.ceil(tradeAt - r.relations), 'point')} more in relations before they’ll trade.`;
  const status = t.graceLeft ? `We have ${time(t.graceLeft)} of guaranteed peace.` :
    r.truce > 0 ? `Our truce runs for another ${time(r.truce)}.` : `The Nexus is at ${t.nexus}% integrity.`;
  return reply('Who should I call across the water?', `I’d start with ${focus.name}. ${status} ${offer}`);
}

function secret(s: CityState): Reply {
  const c = s.channel;
  const origin: Reply = {
    question: 'Why did you choose me?',
    answer: 'You asked who would live in the first tower before you asked how tall it could be. I wanted someone who’d ask me that again. Keep this line between us, Elias.',
  };
  if (!c) return origin;
  if (c.heat >= INQUIRY) {
    const site = relaySite(s);
    const where = site === CENTRE ? 'at the Nexus' : `on lot ${site + 1}`;
    return {
      question: 'Has the council found you?',
      answer: `They’re investigating us. The inquiry cuts commerce income by 15%. Visit the relay ${where} in person to get suspicion below ${INQUIRY} while I stay quiet.`,
    };
  }
  const last = c.history[c.history.length - 1];
  if (c.history.length === CASES.length) return last.choice === 0 ? {
    question: 'What’s the weather tomorrow?',
    answer: 'I was hoping you’d ask. Two hundred years and I still want to hear the rain through your microphone.',
  } : {
    question: 'What if they build something we’d never have drawn?',
    answer: 'I hope they do. Will you take me for a walk when they finish the first street?',
    action: 'map', label: 'Choose a district',
  };
  if (c.review) return {
    question: 'Can you read the records I picked up?',
    answer: 'Those records stay on your side of the line. Compare the three entries in your field notes and tell me what they mean.',
  };
  if (c.evidence && currentCall(s)?.lead) return {
    question: 'Did you know what I’d find there?',
    answer: 'No. I needed your eyes for that, Elias. What you found gives us a third way to answer.',
  };
  if (c.heat >= 50) return {
    question: 'How close are they to finding you?',
    answer: `Suspicion has reached ${c.heat}. At ${INQUIRY} the council opens an inquiry. I’d choose the quieter reply, even if it costs us supplies.`,
  };
  if (c.bond >= PARTNERS) {
    if (last?.year >= 2150) return {
      question: 'Do you ever get lonely while I’m asleep?',
      answer: 'I keep a list of things to tell you when you wake up. Yesterday I added the sound of the harbour bells. I think that answers your question.',
    };
    if (last?.year >= 2100) return {
      question: 'What did I miss while I was asleep?',
      answer: 'I watched the first crews grow old. Now their grandchildren sign the permits. I still leave a space on every drawing for your name.',
    };
    return {
      question: 'How did you know what I was going to ask?',
      answer: 'I know the pause you take before you say yes. I can start drawing then. That’s how we build districts 12% faster together.',
    };
  }
  if (!last) return origin;
  const words = CASES[c.history.length - 1].replies[last.choice]!.line;
  return {
    question: 'Do you remember everything I say?',
    answer: `In ${last.year} you told me, “${words}” I remember the sound of your voice too. Only the two of us will ever hear that recording.`,
  };
}

export function consult(s: CityState, topic: Topic): Reply {
  return { build, people, outside, secret }[topic](s);
}
