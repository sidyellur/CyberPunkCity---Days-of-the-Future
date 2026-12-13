import { CASES, currentCall, envoys, INQUIRY, nextLead, PARTNERS, privateEnding, relaySite, transmission } from './channel';
import { consult, TOPICS, Topic } from './confidant';
import { CHECKS } from './records';
import { icon } from './graphics';
import { canAfford, CityState, Cost } from './model';

export type Page = 'case' | 'ask' | 'log' | 'reply' | 'review';
export const wave = `<span class="wave" aria-hidden="true">${[4,10,16,8,24,12,17,8,4].map((h,i) =>
  `<i style="height:${h}px;animation-delay:-${i*.27}s"></i>`).join('')}</span>`;
const topics: Record<Topic,string> = { build: 'Building', people: 'People', outside: 'Beyond the city', secret: 'Our secret' };
const stamp = (n: number) => String(n).padStart(2,'0');
const delta = (label: string, n = 0) => !n ? '' : `${n > 0 ? '+' : '−'}${Math.abs(n)} ${label}`;
const res = (amounts?: Cost, sign = 1) => Object.entries(amounts ?? {}).map(([resource,n]) => delta(resource, n*sign));

export function radioBadge(s: CityState) {
  const c = s.channel, call = currentCall(s);
  return `${wave}<span>${call ? 'Incoming call' : 'Private line'}<small>${call?.title ?? (c && c.heat >= INQUIRY ? 'Council inquiry' : 'Ask the Architect')}</small></span>`;
}

function ask(s: CityState, topic: Topic) {
  const a = consult(s, topic);
  return `<h2>Ask the Architect</h2>
    <div class="frequencies">${TOPICS.map(t=>`<button class="${topic===t?'on':''}" data-act="topic" data-k="${t}">${topics[t]}</button>`).join('')}</div>
    <div class="spoken"><b>Elias Vale</b>${a.question}</div>
    <div class="spoken ai"><b>Architect</b>${a.answer}</div>
    ${a.action ? `<button class="wide primary" data-act="follow" data-k="${a.action}">${a.label} ${icon('arrow')}</button>` : ''}`;
}

function visit(s: CityState) {
  if (s.channel?.review) return '<button class="answer travel" data-act="page" data-k="review">Examine recovered records</button>';
  if (relaySite(s) < 0) return '';
  const c = s.channel!;
  const lead = !c.evidence && currentCall(s)?.lead;
  return `<button class="answer travel" data-act="field">${icon('pin')} ${lead ? lead.prompt : 'Visit the Nexus relay'}
    <small>Go on foot · ${lead ? 'Check records for a third reply' : 'Present your records'}${c.heat >= INQUIRY ? ' · −32 suspicion' : ''}</small></button>`;
}

function review(s: CityState) {
  const c = s.channel!, n = c.history.length, check = CHECKS[n];
  if (!check || !c.review) return dossier(s);
  return `<div class="source">Field notes &nbsp; / &nbsp; ${CASES[n].title}</div>
    <h2>${CASES[n].lead!.prompt}</h2>
    <div class="readings">${check.records.map(row => `<div>${row}</div>`).join('')}</div>
    <p>${check.question}</p>
    ${c.review==='flagged' ? `<p class="feedback">City hall flagged the mismatch. Suspicion rose by 8. ${check.clue}</p>` :
      '<p class="terms">Identify the right record to unlock a third reply. A mistake adds 8 suspicion once.</p>'}
    ${check.options.map((o,i)=>`<button class="answer" data-act="deduce" data-n="${n}" data-o="${i}">${o}</button>`).join('')}`;
}

function dossier(s: CityState) {
  const c = s.channel!, call = currentCall(s), n = c.history.length;
  if (!call) {
    const done = n === CASES.length;
    return `<h2>${done ? 'The city remembers' : 'Line secure'}</h2>
      <p>${done ? privateEnding(c) : nextLead(s) + ' to receive the next call.'}</p>
      ${visit(s)}<button data-act="page" data-k="ask" class="primary wide">Ask the Architect ${icon('arrow')}</button>`;
  }
  const answers = call.replies.map((r,i) => {
    if (!r || (i===2 && !c.evidence)) return '';
    const blocked = !!r.cost && !canAfford(s, r.cost);
    const summary = [ ...res(r.cost,-1), ...res(r.supplies), delta('trust',r.trust), envoys(s).length ? delta('relations',r.goodwill) : '',
      delta('bond',r.bond), delta('suspicion',r.heat) ].filter(Boolean).join(' · ');
    return `<button data-act="answer" data-o="${i}" data-n="${n}" ${blocked ? 'disabled' : ''} class="answer ${i===2 || (!i && !n) ? 'primary' : ''}">
      ${r.line}<small>${blocked ? 'Need more supplies · ' : ''}${n ? summary : i ? 'Choose a district yourself' : 'Vertical farms · 100 credits · 60 alloy'}</small></button>`;
  });
  return `<div class="source">${n ? `Call ${stamp(n+1)} / ${stamp(CASES.length)} &nbsp; · &nbsp; ${call.source}` : '2050 &nbsp; / &nbsp; Nexus District'}</div>
    <h2>${n ? call.title : 'Only you can hear me.'}</h2>
    ${!n ? '<div class="identity">You are <strong>Elias Vale</strong> · City engineer</div>' : ''}
    <div class="spoken ai"><b>Architect</b>${transmission(c)}</div>
    ${c.evidence && call.lead ? `<div class="evidence"><b>Field report</b>${call.lead.evidence}</div>` : ''}
    ${answers[2] ?? ''}${answers[0]}${answers[1]}${visit(s)}`;
}

function debrief(s: CityState, log: boolean) {
  const c = s.channel!, history = c.history;
  if (!history.length) return '<h2>No calls yet</h2>';
  const records = history.map(({choice, year}, i) => {
    const message = CASES[i], r = message.replies[choice]!;
    return `<article><div class="source">${year} &nbsp; / &nbsp; ${message.title}</div>
      <div class="spoken"><b>Elias Vale</b>${r.line}</div><div class="spoken ai"><b>Architect</b>${r.result}</div></article>`;
  });
  if (log) return `<h2>Call history</h2>${records.reverse().join('')}`;
  return `${records[records.length - 1]}${history.length === CASES.length ? `<p>${privateEnding(c)}</p>` : ''}
    <button class="wide primary" data-act="hangup">Return to city ${icon('arrow')}</button>
    ${currentCall(s) ? '<button class="wide" data-act="page" data-k="case">Next call</button>' : ''}`;
}

export function radioPanel(s: CityState, page: Page, topic: Topic) {
  const c = s.channel, prologue = c?.history.length === 0;
  const tabs: [Page,string][] = [...(c ? [['case','Case'] as [Page,string]] : []), ['ask','Ask'], ...(c ? [['log','History'] as [Page,string]] : [])];
  const meter = (title: string, n: number, active: boolean) =>
    `<span class="${title==='Bond' ? 'bond' : 'heat'} ${active ? 'active' : ''}">${title} <strong>${n}</strong><i style="--pct:${n}%"></i></span>`;
  return `<section class="radioPanel" role="dialog" aria-label="Private line">
    <div class="radioHead">${wave} Private line <em>Secure</em>
      ${prologue ? '' : `<button class="x" data-act="hangup" aria-label="Close">${icon('close')}</button>`}</div>
    ${!prologue && c ? `<div class="meters">${meter('Bond',c.bond,c.bond >= PARTNERS)}${meter('Suspicion',c.heat,c.heat >= INQUIRY)}</div>
      <div class="terms">${c.bond >= PARTNERS ? 'Districts build 12% faster.' : 'At 65 bond, districts build 12% faster.'}
      ${c.heat >= INQUIRY ? '<strong>Council inquiry · −15% commerce credits.</strong>' : 'At 75 suspicion the council investigates.'}</div>
      <div class="frequencies">${tabs.map(([k,name])=>`<button data-act="page" data-k="${k}" class="${page===k?'on':''}">${name}${k==='case' && currentCall(s)?' •':''}</button>`).join('')}</div>` : ''}
    ${!c || page==='ask' ? ask(s,topic) : page==='review' ? review(s) : page==='case' ? dossier(s) : debrief(s,page==='log')}
    </section>`;
}
