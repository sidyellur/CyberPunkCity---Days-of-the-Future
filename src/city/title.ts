import { icon, wordmark } from './graphics';
import type { Mode } from './engine';
import { vistas } from './skyline';

export const modes: Mode[] = ['peace', 'easy', 'normal', 'hard'];
const names = { peace: 'Peaceful', easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const selector = (mode: Mode) => `<div class="selector"><span>Rival cities</span>
  <button aria-label="Previous difficulty" data-act="mode" data-k="-1">${icon('prev')}</button>
  <strong>${names[mode]}</strong>
  <button aria-label="Next difficulty" data-act="mode" data-k="1">${icon('next')}</button></div>`;

export function titleScreen(mode: Mode, saved: boolean, vista: number, sound: boolean) {
  const start = saved ? 'Continue' : 'Begin story';
  return `<div class="title">
    <div class="displayTools">
      <button data-act="sound" aria-label="${sound ? 'Mute' : 'Enable sound'}">${icon(sound ? 'sound' : 'mute')}</button>
      ${document.fullscreenEnabled ? `<button data-act="screen" aria-label="Toggle fullscreen">${icon(document.fullscreenElement ? 'collapse' : 'expand')}</button>` : ''}
    </div>
    <div class="launch">
      ${wordmark}
      <nav>
        <button class="primary launchBtn" data-act="${saved ? 'continue' : 'new'}">${start}${icon('arrow')}</button>
        ${!saved ? '<button class="navBtn" data-act="free">'+icon('city')+'Free build</button>' : ''}
        ${saved ? `<button class="navBtn" data-act="replace">${icon('city')}New city</button>` : selector(mode)}
        <button class="navBtn" data-act="guide">${icon('guide')}How to play</button>
        <button class="navBtn" data-act="settings">${icon('tune')}Settings</button>
      </nav>
    </div>
    <div class="vista">
      <div><small><b></b> Live cam &nbsp; / &nbsp; 0${vista + 1}</small>${vistas[vista].name}</div>
      <button data-act="vista" data-k="-1" aria-label="Previous camera">${icon('prev')}</button>
      <button data-act="vista" data-k="1" aria-label="Next camera">${icon('next')}</button>
    </div>
  </div>`;
}

export function guide() {
  return `<div class="card"><label>Field guide &nbsp; / &nbsp; 2050 – 2250</label><h1>How to play</h1>
    <p>You are Elias Vale. Only you know about the Architect. It designs the city while you sleep between eras. The crews take orders from you.</p><p>Open the private line with Q. Answer calls, ask for advice or walk to a relay for evidence. At 65 bond you build faster. At 75 suspicion an inquiry cuts commerce income until you lower suspicion.</p>
    <h4>01 &nbsp; Give the Architect a brief</h4>
    <p>Approve the first farm to stop food stocks falling. Or select any open lot to design a district yourself. Put shops near homes and keep factories away.</p>
    <h4>02 &nbsp; Choose your future</h4>
    <p>Finish two districts to unlock the first pair of landmarks. Open the year panel to see costs and goals. Each landmark changes the city permanently.</p>
    <h4>03 &nbsp; Share power</h4>
    <p>Open Govern to change policy or let the Architect build on its own. Watch trust and jobs. With rivals on, prepare for raids or make peace through Defence.</p>
    <h4>04 &nbsp; Explore</h4>
    <p>Drag to orbit, pinch or scroll to zoom, and pan with two fingers or right-drag. Open the map to reach hidden lots. In Street view, drag to look and walk with WASD or the touch control. Press V to change perspective.</p>
    <p class="note">Space pauses time. Escape closes panels. Your city saves on this device.</p>
    <button data-act="back" class="primary wide">Back</button></div>`;
}

export function settings(paused: boolean, glow: boolean, rain: boolean, sound: boolean, labels: boolean) {
  const toggle = (action: string, name: string, value: boolean) =>
    `<button class="toggle" data-act="${action}" aria-pressed="${value}">${name}<b>${value ? 'On' : 'Off'}</b></button>`;
  return `<div class="card"><h1>${paused ? 'Paused' : 'Settings'}</h1>
    ${toggle('sound', 'City soundscape', sound)}
    ${toggle('glow', 'Cinematic lighting', glow)}
    ${toggle('rain', 'Rain', rain)}
    ${toggle('labels', 'District labels', labels)}
    <p class="note">Turn off cinematic lighting for faster rendering.</p>
    <div class="btns col">
      <button data-act="resume" class="primary">${paused ? 'Resume' : 'Back'}</button>
      ${paused ? '<button data-act="guide">How to play</button><button data-act="title">Save and return to title</button>' : ''}
    </div></div>`;
}

export function replaceCity(mode: Mode) {
  return `<div class="card"><h1>New city</h1>
    <p>Starting a new city replaces your saved city on this device.</p>
    ${selector(mode)}
    <div class="btns"><button data-act="back">Cancel</button><button data-act="new" class="danger">Begin story</button></div><button class="wide" data-act="free">Replace with free build</button></div>`;
}
