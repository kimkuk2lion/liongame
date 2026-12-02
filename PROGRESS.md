# Development Progress

Last updated: 2026-11-27

## Latest checkpoint — reference obstacle layouts

- Replaced the previous obstacle layout with 6 rails and 5 stones on Royal Navy, 8 rails and 4 stones on Emerald Club, and 6 rails and 3 stones on Crimson Lounge. Measured centers, sizes and rail endpoints relative to each reference felt boundary. The shared swept collider matches the rounded visible outline, including rails at arbitrary angles. Map previews reuse the board textures.
- Automated physics reached the first pocket from all four seats and each later pocket on each map. Royal Navy retained direct central routes. Team difficulty and match duration remain open, so stage 06 remains 4/5 and overall progress remains 50/60 (83.3%).

## Latest checkpoint — fixed map obstacles

- Two Royal Navy rails, four mirrored Emerald Club obstacles, and four staggered Crimson Lounge obstacles now use shared map geometry for collision and rendering. The three layouts interrupt two, two, and four consecutive-pocket routes, respectively. Every blocked segment has a two-leg detour.
- Local and four-browser first-pocket/rebound checks passed. Royal Navy also completed one server-driven full match. Stage 06 remains 4/5 and the total remains 50/60 (83.3%) pending human difficulty and seat-balance review. Stage 08 has not started.

## Latest checkpoint — local start screen buttons

- Enlarged and centered Game Start, Map Selection and How to Play. Added a restrained gold outline glow to the main action and more vertical spacing. Edge verified the three controls in windowed/fullscreen layouts and started a local game on the selected map.

## Latest checkpoint — stage 06 maps

- Royal Navy remains the default. Emerald Club and Crimson Lounge add distinct six-pocket layouts using the existing 720 × 1300 board geometry, textures and shared physics. Map cards derive their previews from the same table and pocket data used in play.
- Local matches keep the selected map on restart. Online hosts set the map in the lobby. Changing it clears all ready flags. The server stores the selection per room and carries it into each game, resume and rematch.
- Stage 06 has 4/5 accepted roadmap items and overall progress is 50/60 (83.3%). Scripted progression and four-browser compatibility passed. Human playtesting across all seats for map balance remains open. Stage 05 remains 8/9, with listening and presentation-hardware checks deferred to stage 08. Stage 08 has not started.

## Latest checkpoint — stage 04 sign-off and stage 05 audio and effects

- Stage 04 remains 8/8. The delayed-table-load online regression passed after the scoreboard layout change. The pre-stage-05 working-tree source archive is `test-results/stage05/worktree-before.tar`.
- Stage 05 covers 8/9 roadmap items. Implemented original synthesized lounge music and effects, browser-local audio controls, shot/impact broadcasts, state-driven audio and short HUD/board/victory effects. Presentation audio uses the existing authoritative shot and accepted snapshot paths. The optional music starts disabled.
- Current feature progress is 46/60 (76.7%). Stage 05 still requires lower-end-device performance and presentation checks. Human listening is pending. See TEST_REPORT.md for live browser coverage and capture paths. Stage 06 has not started.

## Latest checkpoint — HUD and board alignment

- Verified the existing scoreboard layout with a separate HUD area, shared frame edges, spaced player cards and board-space aiming. The resumed pass required no gameplay source edits. Stage 05 remains pending.

## Latest checkpoint — sports scoreboard HUD

- Restyled the in-game HUD with fixed-seat cards, progress segments, icon controls, and a shared full-width progress/power row. The display fits above the existing table geometry.

## Latest checkpoint — pocket progress presentation

- Moved pocket progress into the existing HUD row. Kept the brass pockets and guide line, marked only the active pocket with a gold chevron and glow, and replaced progress with the lion emblem when appropriate.

## Latest checkpoint — HUD layout polish

- Tightened the in-game HUD, integrated home and fullscreen controls, highlighted the active player's card edge, and resized the start-screen color previews. Board geometry and gameplay remain as previously verified.

## Latest checkpoint — stage 04 PC presentation features

- The current scope is a four-PC university presentation on the same Wi-Fi. Stages 03 and 07 are excluded. Stage 06 remains limited to 2–3 new maps and stage 08 is LAN rehearsal and presentation preparation.
- Current implementation is 38/60 items (63.3%) across the feature roadmap, with 01 at 18/18, 02 at 12/12 and 04 at 8/8. Stage 00 is tracked separately at 4/5. Stages 05, 06 and 08 are still pending.
- Stage 04 adds the rules guide, separate local/online name drafts and seat defaults, a readable HUD, numbered pockets, aim cancellation, per-match statistics, fullscreen and a clearer power indicator. The four-context browser and stats checks are recorded in `TEST_REPORT.md`.
- The existing 3001 and 8080 services are preserved. To use online statistics, restart the user's 3001 server on the new code when no room is in use. No work on stage 05 was started.

## Latest checkpoint — online first-shot synchronization fix

- Reproduced the reported freeze on the existing localhost setup by delaying the table material image in guests. All sockets received the first shot's final state, but three Phaser scenes had not subscribed and remained at revision 0. The socket now retains the newest matching snapshot, which Game applies once it is ready through the existing snapshot validator.
- Verified actual UI room setup, repeated mouse shots, live movement, exact final sprite and shadow positions, turn changes, and delayed-load recovery. Physics, server gameplay and stage 02 artwork are unchanged. No later roadmap stage was started.

## Latest checkpoint — stage 02 complete

- Stage 02 covers 12/12 roadmap items. The final pass adds the victory redesign, shared action colors and a visual review of the start screen, online lobby, table and victory screens. Stage 03 has not been started.
- Online winner and guest views were verified in a live four-page match. Local victory restart and the result panel's home button are listed as manual follow-up in `TEST_REPORT.md`.

## Latest checkpoint — stage 02 gameplay visuals

- Stage 02 implementation covers 9 of 12 roadmap items (75%). This pass adds the board and materials, marble treatment, pocket depth and focus, lion rendering, aiming and power feedback, and in-game HUD. The victory redesign and phase-wide visual consistency and acceptance remain open.
- The default table retains its existing orthographic geometry. The client uses existing server snapshots and local System output for the new effects. Shot power is sourced from the existing launch calculation.

## Latest checkpoint — stage 02 lounge redesign

- Stage 02 implementation covers 3 of 12 roadmap items (25%) within the two requested scenes: shared visual theme and typography, the start screen, and the multiplayer lobby. The two-scene browser matrix and captures are recorded in `TEST_REPORT.md`. The phase-wide visual gate remains open.
- The new lounge and original lion medallion are independent raster assets. Shared Canvas textures provide glass marbles, rounded brass-trimmed surfaces, and icons. Gameplay, the in-game HUD and victory UI are deferred to later work.
- The request attachment contained only instructions. Visual review used the written brief. A target-image comparison remains pending.

## Latest checkpoint — stage 02 start screen and online lobby

- Updated the shared visual theme and the presentation of the start screen and online lobby. Both scenes use a navy felt surface, layered wood frame, brass accents, raised buttons, and system fonts.
- The start screen includes refined name fields, color controls and room-join presentation. The lobby includes a separate room-code panel, stronger player-card hierarchy, and distinct host, ready, and reconnect states.
- Browser acceptance is pending by request. The stage 01 acceptance record is retained below. Gameplay board, in-game HUD, and victory-screen redesign remain outside this phase.

## Latest checkpoint — stage 01 complete

- 01-01–01-11 retain the previously recorded acceptance evidence. 01-12–01-18 now have runtime evidence in the latest section of `TEST_REPORT.md`. Stage 01 is 18/18 implemented and verified within the recorded matrix. That is 18/77 in-scope roadmap items (23.4%).
- 01-12–01-15: Four live browser sessions agreed on authoritative final coordinates, lion and elimination rendering, and the winner after a complete 27-shot match. A separate four-socket test verified bonus/turn broadcast and checked the corresponding HUD on four Phaser scenes.
- 01-16–01-18: Browser resume restored the same match and coordinates. The host's victory-screen button restarted all four browsers in the same room with a new match ID and reset board. Two concurrent four-player rooms were isolated across 129 seconds. Physics completed during a disconnect and the same seat resumed after the 120-second grace interval. A browser-driven explicit mid-match departure closed the room for the other three players.
- The current work used the existing worktree on `master`. No commit, push, deployment, or backup was created. Stage 02 remains deferred by request. Stages 06 and 07 retain their revised scope.
- Stage 08 follow-up includes multi-hour stability/load, real WAN/device coverage, and full local collision/hole/lion UI regression. A temporarily disconnected active seat waits for its player to return. The server's in-memory rooms do not survive a restart.

The earlier checkpoint below is retained as history. `ROADMAP.md` remains the acceptance-criteria reference and was left as supplied.

## Current checkpoint
- **Current item:** 01-14 — bonus shots and turn-transition synchronization.
- **Status:** 01-13 server progression and the existing four-client broadcast evidence remain intact. A new headless Edge/Playwright test now inspects actual Phaser marble objects: lion texture/visibility, exact game-space position, eliminated marble alpha/visibility, and rejection of stale sequence, stale revision, wrong-match, and malformed coordinate snapshots all pass. A shared-physics test passes right-cushion reflection, stop coordinates, cushion-hit bonus acquisition, bonus-shot readiness, and retention of the current turn. 01-14 HUD handling now consumes authoritative bonus and turn fields; direct scene tests pass for earned/ready messages and active-player changes. Four live browser pages showing lion/elimination together and exact screen-pixel comparison are still manual acceptance items.
- **Next:** Complete an actual four-client bonus/turn broadcast check if a stable UI flow is available, then continue with 01-15. Keep the 01-12/01-13 multi-page visual and screen-pixel checks open for release QA. Stage 07 remains excluded; stage 06 is limited to 2–3 extra maps.

## Progress definitions
- Feature implementation is counted over 77 in-scope items in roadmap stages 01–06 and 08. Stage 07 is explicitly excluded by the revised user scope; stage 06 now focuses on 2–3 additional maps.
- Verification counts only items with recorded runtime or test evidence; compilation alone does not count.
- Counts below are roadmap-item counts, not a claim that every edge case has exhaustive coverage.

| Area | Implemented | Runtime verified | Notes |
|---|---:|---:|---|
| Stage 00 prerequisites | 3/5 | 0/5 | Structure, worktree, and physics inventory inspected. Backup strategy and a pre-change baseline remain outstanding. A post-change local-play regression now passes (recorded below), but it is not counted as a pre-change baseline. |
| Feature implementation (in-scope stages 01–06, 08) | 14/77 (18.2%) | 11/77 (14.3%) | 01-14 implementation is present; its full live multiplayer acceptance still requires all clients to receive the same bonus/turn state. |
| Online stage 01 | 14/18 | 11/18 | 01-12/01-13 server and renderer logic has focused evidence, but all-four final graphics and exact screen-pixel comparison remain pending. 01-14 HUD logic and shared bonus rules pass focused tests; full socket broadcast acceptance remains pending. |

Stage 07 player services are excluded and do not count toward implementation or verification percentages. Stage 06 is reduced from eight to five map-focused items.

## Completed implementation
- 01-01 through 01-12: Socket.IO connection, rooms/lobby, player setup, ready/start flow, turn permissions, validated server shots, shared server physics, snapshot delivery, and client interpolation are present.
- 01-13: Client now validates the game snapshot's turn, revision, hole geometry, and marble lifecycle fields, then renders authoritative target-hole focus, lion state, and alive state. Server shot validation now allows a living marble to resume from a hole when its turn returns; `System` clears `inHole` when the launch starts.
- 01-14: Online HUD now reflects server-authoritative bonus-shot status and active-turn ownership using the existing status banner; the local bonus UI and physics path remain unchanged.
- Added a development-only (`import.meta.env.DEV`) Phaser render inspection/injection harness and reusable Playwright/shared-physics checks. Production output is verified not to contain the test harness.
- Existing TypeScript diagnostics found by `npx tsc --noEmit` were corrected surgically in the touched game/start scenes. The final client type-check, client production build, server build, and server syntax check all pass.

## Verification evidence and limitations
- Prior isolated four-client session: room creation/join, player setup, readiness, synchronized game start, repeated shots, server state delivery, movement on all four clients, final positions, input lock, turn progression, and local-game entry/shot were exercised.
- Fresh four-page browser test in room `UHRNCA`: all four players created/joined, readied, and entered the same match through the UI. Initial board layouts agreed. A real host-page mouse drag produced server physics completion at revision 1 / sequence 9 / turn 1; each page received the same nine snapshots and final marble coordinates (`marble 0: 208.6596, 1154.8196`; marbles 1–3 unchanged at `(295,1200)`, `(425,1200)`, `(555,1200)`). Captures from all four pages visibly showed the moved marble. The server logged start speed `332.60`, velocity `(231.12,-239.18)`, and successful completion.
- Local-play regression: the local mode was started in a separate browser page, a marble was dragged and released, the visible position changed, and the turn advanced from player 1 to player 2. This verifies basic local launch/turn behavior only, not the full collision/hole/lion matrix.
- 01-12 remains incomplete as an exhaustive item: cushion reflection and exact pixel-coordinate comparison were not recorded.
- Verification passed: `npx tsc --noEmit`, `npm run build`, `npm run build:server`, and `node --check server/server.js`.
- 2026-11-26 resumed checks: `npx tsc --noEmit`, `npm run build:server`, `node --check server/server.js`, `node --check scripts/verify-online-hole-sync.cjs`, and the four-client progression/elimination script all passed. A new Vite production build was not run because no client source changed.
- Four-page browser/socket test in room `DIHFKX` completed 24 turns and all six hole entries. All four recorded the same match and final snapshot: revision 24 / sequence 129; marble 0 at `(360,150)`, `hole: 6`, `lion: true`, `inHole: true`, `alive: true`; all remaining marble coordinates also matched.
- Reusable test `scripts/verify-online-hole-sync.cjs` passed against the isolated current-source server on 2026-11-26. Room `53A1XP`, match `9253859a-60d1-4419-8dad-bd5d08641b2c`: 21 validated shots, 110 snapshots on each of four independent clients, identical final snapshots at revision 21 / sequence 110, current turn 1; marble 0 at `(360,150)`, hole 6, `lion:true`, `alive:true`, `inHole:true`. This proves server state broadcast agreement, not browser rendering.
- Latest reusable test `scripts/verify-online-hole-sync.cjs` passed against the isolated current-source server on 2026-11-26. Room `75ZSC3`, match `dd8e96e1-7063-45d3-b803-204851f381af`: 25 validated shots, 143 snapshots on each of four clients, identical final snapshots at revision 25 / sequence 143. Marble 0 reached hole 6 and remained a lion; its collision eliminated marble 1, whose `alive:false` state was identical on all clients. This verifies server state delivery, not Phaser rendering of the lion or eliminated marble.
- Resumed four-page UI test: all four pages created/joined room `JIEOR4`, readied, started the same match, and issued actual UI drags that reached server physics. Server logs show authoritative hole progression through at least hole 5 and later real shots. Final screenshots from all pages showed matching intermediate board positions. The automation script then timed out waiting for Phaser console messages on all pages; it did not establish the lion's final visual state. No application-source defect was demonstrated.
- The `DIHFKX` host screenshot visibly showed the lion at the final hole. The test server had a test-only 120-second `pingTimeout`; later logs recorded background clients timing out, and screenshots from the remaining pages were not a reliable all-four lion-rendering pass. This was an isolated-test heartbeat limitation, not proof of a source synchronization defect.
- Re-ran the UI flow in room `UHRNCA` with a test-only 600-second heartbeat. All four pages stayed connected through a real UI shot and visibly showed the same movement. The long six-hole lion visual run has not yet been repeated under this stable timeout.
- The Vite CLI rejected the unsupported `--watch` option. Starting via Vite's Node API with polling worked. A previous watcher attempt also reported `EBUSY` for `docs/assets/bg.png`.
- Current pre-change TypeScript diagnostics were: 3 unused symbols in `Game.ts`, a literal-union `includes(number)` mismatch and a narrowed-index issue in `Start.ts`. Those exact diagnostics are now resolved.
- A focused post-change local-play regression passed; it did not cover the full collision, cushion, hole, or lion-rule matrix.
- Latest focused checks: `npm run test:physics-cushion` verified a right-wall rebound snapshot at `(682.2475,600)` with `vx=-15.1`, subsequent stop at `(682.1217,600)`, and a separate cushion-then-hit path that emitted `earned`, ended `ready`, and retained turn 0. `npm run test:client-render` used headless Edge/Playwright to assert lion at `(360,150)` with `marble_red` and visible lion glyph, eliminated marble alpha 0/hidden, earned/ready bonus messages, turn change 2→0, and rejection of stale sequence, stale revision, wrong match, and non-finite position.
- TypeScript and production client build pass after the 01-14 HUD change. The production build used a temporary output directory and confirmed `__lionGameTestHarness` is absent; the output was removed afterward. No 4-client server test was repeated in this work segment.
- `npm install --save-dev playwright` reported 6 high-severity audit findings. No `npm audit fix` was run and no unrelated dependency updates were made.

## Worktree and process safety
- Existing user worktree changes were present before this checkpoint and have been preserved.
- An existing Socket.IO listener on port 3001 was observed and left untouched.
- The test-owned Vite process on 8087 and temporary production output were cleaned up. Final listener inspection showed only the pre-existing port 3001 service (PID 14548); ports 3015, 8080, and 8087 were not listening.
- The isolated test Socket.IO server (port 3015), Vite server (port 8087), and headless Edge process (PID 25484 / DevTools port 9223) have been stopped, and the test screenshots and browser profile have been removed. The existing Socket.IO listener on port 3001 (PID 14548) remains running and was not stopped or modified.
- On 2026-11-26, the isolated Socket.IO server on port 3015 and Vite server on port 8087 were stopped after testing; final listener inspection found only the existing port 3001 listener (PID 14548). The four integrated-browser pages later became inaccessible to the automation API; closure of those tabs could not be confirmed. No local process for the isolated server/frontend or a dedicated browser profile remained.
- No commit, push, or deployment was performed.

## Changed files in this checkpoint
- `AGENTS.md`, `ROADMAP.md`, `PROGRESS.md`, `TEST_REPORT.md`, `CHANGELOG.md` (project workflow records).
- `src/game/scenes/Game.ts` (snapshot validation and authoritative hole/lion presentation; unused import/iteration variables removed).
- `src/game/scenes/Start.ts` (two pre-existing client TypeScript diagnostics fixed).
- `server/server.js` (allow a living marble in a hole to continue its existing hole progression on its next valid turn).
- `scripts/verify-online-hole-sync.cjs` (repeatable four-client server state progression, lion conversion, and elimination test).

## Remaining work
1. Repeat the six-hole progression with the stable test heartbeat and verify all four pages visibly show the lion at the same final position.
2. Verify dead-marble rendering and malformed/stale snapshot rejection.
3. Extend local regression to collisions, cushion reflection, holes, and lion behavior.
4. Complete 01-12 cushion and exact pixel-coordinate checks.
5. Continue to 01-14 only after the 01-13 visual/state acceptance gates pass; deployment remains approval-gated.
