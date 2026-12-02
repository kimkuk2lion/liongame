# Changelog

## 2026-11-27

- Replaced the initial obstacle pass with reference-based brass rails and stone blocks, including embossed lion blocks for Royal Navy and Emerald Club, and added swept diagonal and rounded block collisions.
- Added static wood-and-brass rails and posts to all three maps, reflected in both in-game tables and map previews.
- Added swept obstacle collision to shared physics while keeping outer-wall-only cushion bonus eligibility.
- Enlarged and spaced the three local start-screen buttons, with a gold glow on Game Start and clearer map and instructions labels.
- Added Emerald Club and Crimson Lounge, three matching board previews and local map selection while preserving the Royal Navy default.
- Added host-only lobby map selection with readiness reset, authoritative match geometry, and map restoration on reconnect and rematch.
- Added original Web Audio launch, cushion, glass, menu and match feedback, a single optional lounge music loop, and per-browser sound settings in Start, Lobby and Game.
- Added short gold pocket/lion/elimination and victory effects and HUD turn and bonus accents. Online launch and impact cues use transient room events from the shared physics callbacks. Match effects follow accepted snapshots.
- Completed the post-layout stage 04 delayed-load regression and verified stage 05 audio events, multiplayer presentation and rematch behavior in isolated Edge sessions.
- Verified the separated scoreboard HUD and table, shared frame edges, player-card spacing, and aiming in windowed and browser fullscreen views.

## 2026-11-26

- Redesigned the in-game HUD as a flat navy sports scoreboard with brass active-seat trim, six-segment progress bars, compact controls, and a full-width progress/power strip.

- Replaced board-side numbers with HUD progress discs and added a gold target triangle above the existing highlighted pocket.

- Refined the game HUD and compact navigation, corrected fullscreen label fit, and reduced the start screen's color-preview size.
- Rescoped development to a same-Wi-Fi four-PC presentation. Excluded stages 03 and 07, limited stage 04 to eight items, kept 2–3 new maps in stage 06, and replaced deployment with LAN QA and presentation prep. The feature roadmap now has 60 items.
- Completed the eight stage 04 PC features. Added rule guidance, separated local and online names, expanded turn/progress presentation, numbered pockets, added aim cancellation and fullscreen, clarified the power gauge, and added authoritative in-memory result statistics.
- Fixed online first-shot desynchronization when a browser finishes loading the table after the shot. The socket retains the newest room/match snapshot and Game validates and applies it on initialization.
- Added four-context regression coverage through the real lobby UI and mouse gestures, including delayed game assets, synchronized shadows, cushion/collision and bonus feedback.
- Finished the stage 02 visual pass with a lounge-themed victory panel, the winner's original glass marble color, shared action colors, and separate winner and guest feedback. Verified the host rematch through the new result layout.
- Redesigned the gameplay table with original walnut and navy felt material art, shared lion branding, brass pockets, synchronized glass marbles and shadows, and a compact player HUD.
- Added state-driven pocket, lion and elimination effects plus an aiming arrow and power gauge derived from the existing launch velocity calculation. Retained the existing victory presentation.
- Reworked the two lounge screens around original generated billiards photography and a shared bronze-gold lion medallion. Added independent Canvas materials, glass marbles, iconography, responsive color-list paging controls, and centered 2×2 lobby player cards.
- Added a repeatable Playwright acceptance run that uses existing room flows, captures 10 desktop and mobile-sized screens, and checks four-player game entry and lobby resume.
- Redesigned the Phaser start screen and online lobby with a shared navy felt, dark wood, and brass theme. Refined titles, buttons, name fields, room-code presentation, and lobby cards while retaining the established game and room flows.
- Finished stage 01 online multiplayer verification. Four live browsers agreed on hole/lion progression, elimination, the winner, and the board reset after the host started a rematch. Verified bonus/turn delivery, browser reconnect, two concurrent four-player rooms, shot resolution during a disconnect, and local drag/turn regression.
- Bound rematch requests to the finished match ID and required the full connected roster. Displayed rematch failures on the victory screen and handled resume into a newer match. Kept online shot acknowledgements from overwriting the authoritative bonus banner.
- An explicit departure during active play now closes the room and prompts for confirmation. A transport disconnect retains the seat for reconnect. This prevents a departed marble from leaving the game stuck on an unplayable turn.
- Resumed work from the 01-13 verification checkpoint and applied the user's revised scope: removed stage 07 player services from the delivery scope and narrowed stage 06 to 2–3 additional maps.
- Recalculated roadmap scope from 88 to 77 in-scope items; current implementation/runtime evidence is 13/77 and 11/77 respectively. No feature or gameplay source code was changed as part of this scope update.
- Added `scripts/verify-online-hole-sync.cjs` for a repeatable four-client server-state test. The final run passed with 25 shots, 143 snapshots per client, identical final lion state through hole 6, and matching `alive:false` state after lion elimination.
- Resumed four-page UI testing through shared game start and real shots; all pages showed matching intermediate positions, but browser console observation timed out before final all-four lion visual verification. This automation failure is recorded separately from game behavior.
- `npx tsc --noEmit` passed. No gameplay source was changed. Outstanding 01-12/01-13 acceptance checks remain blockers to starting 01-14.
- Changed test strategy after repeated integrated-browser observation failures: added Playwright as a dev dependency and a dev-only Phaser inspection/injection API; production build output confirms that API is absent.
- Added `scripts/verify-client-rendering.cjs` and `scripts/verify-physics-cushion.cjs`. Headless rendered-object checks pass for lion/dead-marble visuals, exact game-space coordinates, bonus notices, turn changes, and stale/malformed snapshots. Shared System checks pass for cushion reflection, bonus-shot award/readiness, stop coordinates, and retained turn.
- Implemented 01-14 online HUD synchronization from server snapshot bonus/turn state. The local System and local bonus UI path were not changed. Focused Playwright testing found and fixed a final-state banner overwrite that obscured the ready bonus message.
- Updated implementation progress to 14/77 (18.2%); fully acceptance-verified items remain 11/77 (14.3%). 01-12 screen-pixel and all-four final visual checks, and 01-14 live four-client broadcast acceptance, remain open. No existing four-client server test was repeated.
- Final `npx tsc --noEmit` and production client build passed. Playwright package installation reported 6 high-severity audit findings; no automatic audit remediation was run. Test Vite/build processes and temporary output were cleaned; only the pre-existing port 3001 listener remains.

## 2026-11-25
- Added project development rules and a staged roadmap/progress/test-record structure.
- Continued online multiplayer stage 01-13: client snapshot validation now covers turn/revision, hole geometry, and marble lifecycle state, and online rendering updates target-hole focus and guide-line visibility from server-authoritative state.
- Rejects null/malformed snapshot objects and hole/marble entries before applying online state.
- Allowed a living marble to resume from a hole on its next valid turn so the existing sequential hole progression can reach lion conversion.
- Removed unused symbols and fixed two pre-existing client TypeScript diagnostics encountered during the requested type-check.
- Verified the 4-client server state through lion conversion and passed TypeScript, client production, server compilation, and server syntax checks. The browser test reached hole 2 before test sessions timed out; lion rendering still needs browser verification. See `TEST_REPORT.md`.
- Follow-up QA: a fresh four-page UI test on isolated ports 8087/3015 verified room setup, shared game start, one real mouse shot, nine identical snapshots per client, matching final coordinates, and visible movement on all four pages. A focused local-play drag/launch and turn advance also passed.
- The six-hole progression confirmed identical `lion:true` snapshots on all four clients and the host's lion graphic, but the test-only 120-second heartbeat timed out background clients before an all-four visual pass. A test-only 600-second heartbeat was used for the fresh UI movement test; repeat the full six-hole visual run before accepting 01-13 or starting 01-14. No game source changes were made during this follow-up.
