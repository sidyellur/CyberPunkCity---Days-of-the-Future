import { CityState, Cost, INTENTS, CENTRE, SIZE, Intent } from './model';
import { ERAS, PROJECTS, ending, eraGoals, landmarks, projectStatus } from './eras';
import { icon } from './graphics';

export function eraButton(s: CityState) {
  const era = ERAS[s.era.completed.length];
  const active = s.era.active;
  const next = eraGoals(s).find(g => g.value < g.target);
  const detail = active ? `${PROJECTS[active.id].name} · ${Math.floor(active.progress * 100)}%`
    : next ? `${next.label} &nbsp; ${next.value} / ${next.target}`
    : era.choices.length ? 'Choose a landmark' : 'View legacy';
  return `<div><strong>${era.year}</strong> ${era.name}</div><small class="${next ? '' : 'ready'}">${detail}</small>${icon('next')}`;
}
const close = `<button data-act="close" class="x" aria-label="Close">${icon('close')}</button>`;
export function eraPanel(s: CityState, cost: (c: Cost) => string) {
  const index = s.era.completed.length;
  const era = ERAS[index];
  const finale = ending(s);
  const goals = eraGoals(s);
  const timeline = ERAS.map((item, n) =>
    `<span class="${index === n ? 'current' : n < index ? 'past' : ''}">${item.year}</span>`).join('');
  const requirements = goals.map(g => `<div class="row"><span>${g.label}</span><b class="${g.value >= g.target ? 'ready' : ''}">${g.value} / ${g.target}</b></div>`).join('');
  const choices = era.choices.map(id => {
    const p = PROJECTS[id];
    const blocked = projectStatus(s, id);
    return `<section class="project">
      <h4>${p.name}</h4><p>${p.desc}</p><p class="effect">${p.effect}</p>
      <button data-act="buildProject" data-k="${id}" class="wide ${blocked ? 'off' : 'primary'}">Commission · ${p.time}s<small>${cost(p.cost)}</small></button></section>`;
  }).join('');
  const works = landmarks(s).reverse().map(({id, progress}) =>
    `<section class="project"><div class="row"><h4>${PROJECTS[id].name}</h4>
      <button data-act="visit" data-k="${id}">View ${icon('arrow')}</button></div>
      <p class="effect">${PROJECTS[id].effect}</p>
      ${progress < 1 ? `Rising · ${Math.ceil((1 - progress) * PROJECTS[id].time)}s<div class="bar"><div style="width:${progress * 100}%"></div></div>` : ''}</section>`).join('');
  return `<div class="head"><h3>${era.name}</h3>${close}</div><div class="timeline">${timeline}</div>
    ${finale ? `<h4>${finale.title}</h4><p>${finale.text}</p>` :
      s.era.active ? `<label>Entering ${ERAS[index + 1].year}</label>` :
      `<label>Next era &nbsp; / &nbsp; ${ERAS[index + 1].name}</label>${requirements}
       <p class="note">Meet these goals, then commission one permanent landmark. The other design will be retired.</p>${goals.some(g => g.label === 'Private calls' && g.value < g.target) ? '<button class="wide" data-act="radio">Open private line</button>' : ''}${choices}`}
    ${works}`;
}

export function districtMap(s: CityState, advice: number, colors: Record<Intent, number>) {
  const map = s.districts.map((d, i) => {
    const name = i === CENTRE ? 'Nexus' : d ? INTENTS[d.intent].name : 'Empty';
    const color = d ? '#' + colors[d.intent].toString(16).padStart(6, '0') : '';
    return `<button data-act="locate" data-k="${i}" class="${advice === i ? 'on' : ''}" title="${name} · Lot ${i+1}"
      aria-label="${name} · Lot ${i+1}" style="--lot:${color || 'transparent'}">
      ${i === CENTRE ? icon('architect') : d ? (d.build ? '⋯' : d.level) : '+'}</button>`;
  }).join('');
  const legend = (Object.keys(colors) as Intent[]).filter(k => k !== 'defence' || s.war)
    .map(k => `<span><b style="color:#${colors[k].toString(16).padStart(6, '0')}">■</b> ${INTENTS[k].name}</span>`).join('');
  return `<div class="head"><h3>District map</h3>${close}</div>
    <p class="note">Select a lot to inspect it. Numbers show district levels.</p>
    <div class="districtMap" style="grid-template-columns:repeat(${SIZE},1fr)">${map}</div>
    <div class="legend">${legend}</div>`;
}
