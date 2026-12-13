// Hand-lettered title. Straight cuts line up across both rows at any resolution.
const glyphs: Record<string, [number,string]> = {
  C: [47,'M11 0H47V14H17V50H47V64H0V11Z'],
  Y: [52,'M0 0H18L26 22L35 0H52L34 39V64H17V39Z'],
  B: [50,'M0 0H41L49 8V25L42 32L50 38V55L41 64H0ZM17 13V26H32V13ZM17 38V51H33V38Z'],
  E: [45,'M0 0H45V14H17V25H41V38H17V50H45V64H0Z'],
  R: [51,'M0 0H41L50 9V31L40 40L51 64H32L22 41H17V64H0ZM17 14V28H33V14Z'],
  P: [49,'M0 0H40L49 9V33L39 43H17V64H0ZM17 14V29H32V14Z'],
  U: [50,'M0 0H17V50H33V0H50V54L40 64H10L0 54Z'],
  N: [53,'M0 0H17L37 33V0H53V64H36L16 31V64H0Z'],
  K: [53,'M0 0H17V24H21L34 0H53L35 31L53 64H33L21 39H17V64H0Z'],
  I: [17,'M0 0H17V64H0Z'],
  T: [50,'M0 0H50V14H34V64H16V14H0Z'],
};
function letters(word: string) {
  let x = 0;
  return [...word].map(letter => {
    const [w, path] = glyphs[letter];
    const shape = `<path transform="translate(${x})" d="${path}"/>`;
    x += w + 5;
    return shape;
  }).join('');
}
export const wordmark = `<h1 class="wordmark" aria-label="Cyberpunk City — Days of the Future">
<svg viewBox="0 0 518 142" fill="currentColor" fill-rule="evenodd" aria-hidden="true">
  <g transform="translate(25 2) skewX(-10)">
    ${letters('CYBERPUNK')}
    <g transform="translate(0 72)" fill="var(--gold)">${letters('CITY')}</g>
    <path d="M201 72h6v64h-6zM211 72h2v64h-2z" fill="var(--gold)"/>
  </g>
  <g font-family="Arial, sans-serif" font-weight="700" font-size="24" letter-spacing="5">
    <text x="246" y="100" textLength="163" lengthAdjust="spacing">DAYS OF</text>
    <text x="241" y="135" textLength="236" lengthAdjust="spacing">THE FUTURE</text>
  </g>
</svg></h1>`;

const paths = {
  play: 'M6 4v16l13-8z',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  arrow: 'M3 12h17m-7-7 7 7-7 7',
  prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M5 5l14 14M19 5 5 19',
  guide: 'M12 6v15c-3-3-7-3-10-3V4c4 0 7 0 10 2 3-2 6-2 10-2v14c-4 0-7 0-10 3',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  tune: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  collapse: 'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
  architect: 'M12 2l10 17H2zM7 19l5-8 5 8M12 2v5',
  city: 'M2 21h20M4 21V10l4-2v13m3 0V5l4-3v19m3 0V9l3 2v10',
  layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  focus: 'M9 4H4v5m0 6v5h5m6 0h5v-5m0-6V4h-5M8 12h8m-4-4v8',
  street: 'M4 21 9 3h6l5 18M12 5v2m0 4v3m0 3v4',
  govern: 'M2 9l10-6 10 6zM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
  war: 'M4 4l8-2 8 2v7q0 6-8 11-8-5-8-11zM12 6v11',
  credits: 'M18 7l-3-3H8L3 9v6l5 5h7l3-3M8 10h13M8 14h11',
  alloy: 'M3 17l4-10h10l4 10zM7 7l4 10m2 0 4-10',
  food: 'M5 18C0 5 15 7 21 3c0 17-8 18-16 15zM3 21 15 10',
  data: 'M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5m-9 5v9',
  power: 'M14 2 4 14h7l-1 8 10-12h-7z',
  citizens: 'M8 14a4 4 0 1 1 0-8 4 4 0 1 1 0 8M1 21a7 7 0 0 1 14 0M15 6a4 4 0 0 1 0 8q6 0 7 7',
  morale: 'M12 21a9 9 0 1 1 .01 0M8 14q4 5 8 0M9 9v1m6-1v1',
  trust: 'M2 12h5l3-8 4 16 3-8h5',
  jobs: 'M3 7h18v13H3zM8 7V4h8v3M3 12h18m-9-1v3',
  menu: 'M3 6h18M3 12h18M3 18h18',
  pin: 'M12 22q-7-8-7-13a7 7 0 0 1 14 0q0 5-7 13M12 12a3 3 0 1 1 .01 0',
  hide: 'M2 12q10-15 20 0-10 15-20 0M12 15a3 3 0 1 1 .01 0',
  map: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
};
export type Icon = keyof typeof paths;
export const icon = (key: Icon) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
