# CyberPunk City: Days of the Future

In 2050, 24 people live in the Nexus. You tell a superintelligence called the Architect
what they need. It designs the districts, raises the skyline and takes as much control
as you give it. What will those citizens leave behind in 2250?

All four layers are playable in 3D in the browser. The city, signs, weather and sounds
are generated locally. The Architect uses simulation rules and works offline.

## Play

**Play in your browser: https://sidyellur.github.io/CyberPunkCity---Days-of-the-Future/**

That page is rebuilt from `main` on every push. To run it yourself:

```
npm install
npm run dev        # http://localhost:5173
```

`npm run single` builds self-contained single files in `dist/` that can be opened or hosted anywhere.

Open `dist/cyberpunk-city.html` in a modern browser with WebGL 2. A hardware GPU is
recommended. On slower devices turn off cinematic lighting in Settings. Sound starts muted.
The browser keeps one local autosave per origin. A new city replaces it after confirmation.
Earlier version 1 cities enter 2050 with their existing districts and economy.

## From the first farm to orbit

1. Approve vertical farms, then build another district. Select **2050** when both finish.
2. Pick the Rain Canopy to grow food in parks or the Fusion Heart for power and alloy.
   You only get one. When the first citizens ask how to use it, your answer affects
   the next two minutes of city life.
3. Meet the goals in the year panel to unlock each new pair of landmarks. Upgrade the
   Architect by selecting the Nexus. At 2250 the game tells the story of your choices.
   You can keep building and dealing with rivals after the epilogue.

Drag to orbit. Scroll or pinch to zoom. Right-drag or use two fingers to pan.
**Map** reaches districts hidden behind towers. Select a building and choose **Walk this
district** to visit its street corner. Drag to look and use WASD, arrows or the touch
control to walk. The eye hides the interface. Escape brings it back or closes a panel.

## How it plays

- **Brief the Architect.** Pick an empty lot, choose what should stand there (housing, vertical
  farms, industry, commerce, power, green space, research) and its character (dense, balanced,
  green). The Architect projects a plan, then raises the district.
- **Or approve its proposals.** The Architect watches the city's numbers and proposes the next move
  with a reason. Approve it, ignore it, or brief something else. It is rule-based (`src/city/architect.ts`).
- **One economy.** Districts provide homes, jobs, food, alloy, credits, power and data. Citizens
  staff the jobs; a brownout or hunger cuts output and morale; morale drives growth.
- **Neighbours matter.** Homes beside industry are unhappy, homes beside green space are happier,
  and shops next to homes earn more.
- **Build upward.** Upgrade the Architect to grow districts to higher levels; towers get taller.
- **Walk it.** The Street button drops you to eye level between the towers.

- **Govern.** Three groups of citizens (Labour, Enterprise, Commons) want different things. Four
  policies (wealth, oversight, housing, working hours) each please some and anger others. Unhappy
  groups strike.
- **Decide how much to trust the AI.** The autonomy dial runs from Advisory (nothing happens without
  you) to Sovereign (the Architect runs the city, policy included). More autonomy is faster; people
  trust it less. The Architect also proposes initiatives, some of them efficient and troubling, and
  the city throws up crises with two real choices.

- **Defend, and choose how to fight.** Two rival cities, each run by its own AI, leave you alone for
  the first few minutes. You never command units: you raise defence districts, fund a fleet, set a
  posture (Defend, Deter, Raid, All-out) and an objective, and the Architect does the fighting. You
  can also hack them, or deal with them: truces, trade, gifts, demands, a buyout or a pact. Raids
  that break through damage districts and wear down the Nexus; at zero the city falls. You win when
  both rivals have yielded, been absorbed or allied. Choose Peaceful at the start for no rivals.

## Pages

| Page | What it is |
| --- | --- |
| `index.html` | The 2050–2250 campaign. Source in `src/city/`. |
| `slice.html` | District 07 in 2250. Orbit Meridian Exchange, view the canal and orbital tether from Overview, or walk through the night market. The Architect can regenerate the showcase in three styles. Source in `src/slice/`. |
| `classic.html` | The first 2D prototype, with squads and a raiding rival. Source in `src/sim/` and `src/ui/`. Its combat rules are the starting point for Layer 3. |

## Code

- `src/city/model.ts`: the city simulation. Pure, DOM-free, plain-JSON state. Balance numbers live here.
- `src/city/architect.ts`: the Architect's rules for what to propose and where.
- `src/city/governance.ts`: Layer 2 rules: groups, policies, trust, autonomy, initiatives, events.
  It writes `state.mods`, which the model reads. `src/city/govhud.ts` is its HUD markup.
- `src/city/conflict.ts`: Layer 3 rules: rivals, doctrine, fleet, raids, hacking, diplomacy, endings.
  `src/city/warhud.ts` is its HUD markup.
- `src/city/engine.ts`: the one entry point: `newGame(seed, mode)` and `tick(state)` run the model,
  eras, governance and conflict in order.
- `src/city/main.ts`: game shell: brief flow, HUD, keeping the 3D city in step with the simulation.
- `src/slice/city.ts`: generates a city block from a seed and a style. The same seed gives the same
  lots, so growing a district makes its existing towers taller.
- `src/slice/stage.ts` supplies the playable city with its 3D stage.
- `src/slice/district07.ts` generates the showcase district and its landmarks for `slice.html`.
- `tests/city.test.ts`: rules, plus two scripted players who only approve the Architect's proposals
  and must end with a thriving level-4 city (`VITE_BOT_LOG=1 npm test` prints their progress).
- `scripts/cityplay.mjs`, `sliceshots.mjs`, `playtest.mjs`: drive each built page in headless
  Chromium and save screenshots.
- `src/city/eras.ts` defines the landmark costs, requirements, hearings and epilogues.
  `campaign.ts` draws the timeline and district map. `audio.ts` synthesizes ambience and cues.
- `src/slice/architecture.ts` and `facade.ts` generate district forms and materials.
  `blueHour.ts`, `harbor.ts` and `ground.ts` build the setting. `life.ts` animates traffic,
  pedestrians and policy effects. `landmarks.ts` renders construction at the waterfront.
- `tests/eras.test.ts` covers branching runs, costs, effects, hearings and save migration.
  `tests/geometry.test.ts` checks the spire and deterministic district upgrades.

## Verification

Run `npm test` and `npm run single`. With Playwright available and `npm run preview -- --port 4179`
running, create a screenshot directory and pass it to `node scripts/cityplay.mjs` and
`node scripts/sliceshots.mjs`. For a system Chromium set `CHROMIUM_PATH` to its executable.
On software WebGL set `STEP_FRAMES=1` to render on demand at each capture. This checks the
game state and individual frames. Use normal playback to evaluate motion and frame rate.
