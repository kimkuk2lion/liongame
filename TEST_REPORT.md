# Test Report

Last updated: 2026-11-27

## 2026-11-27 reference obstacle designs

- BACKUP — Pre-edit source and untracked project files in `test-results/obstacle-reference/worktree-before.tar`. The archive listing was verified. Dependencies, Git metadata and generated test outputs were excluded.
- PASS physics — `scripts/verify-obstacle-physics.cjs` checked rail sides/endcaps and stone sides/corners, outward separation, no penetration at rendered steps, and weak and capped-speed hits. The real System with existing launch speed and friction reached goal 1 from all four seats while routing around the other starting positions, and reached goals 2–6 from the preceding pockets on every board. Initial shots by seat were Royal 1/1/1/1, Emerald 1/1/1/1, Crimson 1/1/1/2. Later segment launches were Royal 1/1/1/1/1, Emerald 1/3/1/2/1, Crimson 2/1/1/2/2. These are isolated cue-ball routes with other turns skipped, not human game durations.
- PASS local — Headless Edge verified the three real game boards, preview textures, all six unchanged pockets, mouse aim, first-pocket entry, subsequent obstacle interaction, and cancel/turn behavior.
- PASS online — Independent four-context mouse runs in rooms 0YQVR7 (Emerald), 6YXTJ6 (Crimson) and RCGK3X (Royal) checked first-pocket entry, obstacle-normal velocity reversal, exact four-way final coordinates, and turn alignment. Emerald delayed three guests by 3.8 seconds and recovered the first authoritative stop before subsequent live shots.
- CAPTURES — `test-results/obstacle-reference/` contains all three boards, aim screens, and local and lobby previews.
- OPEN — Human play balance, full match duration, and physical presentation devices. All layouts use the existing board and pocket locations. No move or resize was needed after the relative-coordinate conversion.

## 2026-11-27 fixed map obstacles

- PASS geometry — Swept contact lands one marble radius from the visible capsule outline, and moving away does not cause a second hit. Straight center routes blocked are Royal 1→2 and 2→3, Emerald 2→3 and 4→5, and Crimson 1→2 through 4→5. A grid search found a clear two-leg detour for each.
- PASS local — Real Edge mouse input entered the first pocket and played an obstacle rebound on all three layouts. Final marbles were outside expanded colliders. The next aim showed power and Escape cancelled it without changing the turn. The map picker drew each obstacle at its declared position.
- PASS online — Four independent Edge contexts agreed on world positions, turns and first pocket on Emerald room 7U93ZX (5 shots), Crimson MHMM01 (5), and Royal ULNAM3 (9). All four saw authoritative velocity reverse along the tested obstacle impact axis and the same final positions. Selection and readiness reset were exercised on the changed lobby maps. On Emerald, three guests delayed the table load by 3.8 seconds and recovered the already-settled first shot, then rendered the remaining four live.
- PASS lifecycle — One scripted Royal Navy match U308NS used 38 authoritative launches and detours to check all six pockets, lion, elimination, victory, reload and rematch. Full lifecycle was not repeated on the two other maps. The focused shared physics suite passed outer-wall reflection, stop and bonus progression.
- PASS builds — Client TypeScript, server TypeScript and syntax, client production build, and DEV hook absence. Captures are in `test-results/stage06-obstacles/`. The first local test also refreshed the same-named earlier map screenshots in `test-results/stage06/` before the obstacle output directory was set.
- OPEN — Human route difficulty and seat balance, low-end physical devices, and presentation Wi-Fi. No stage 08 testing was run.

## 2026-11-27 local start screen buttons

- PASS — Headless Edge at 1366 × 768 in windowed and browser fullscreen modes. Verified the three hit areas share center x=360 and measure 400 × 100, 320 × 54 and 270 × 64 game units, with gaps of 24 and 34 units. Opened and closed instructions in fullscreen, selected Emerald Club in windowed mode, toggled online/local, and entered local play on Emerald Club by clicking the newly widened hit area.
- CAPTURES — Before and after images in `test-results/start-buttons/` for both modes. TypeScript and isolated production build passed. Multiplayer matches and physical fullscreen hardware were not exercised in this UI pass.

## 2026-11-27 stage 06 maps

- BACKUP — `test-results/stage06/worktree-before.tar` captures the pre-edit working tree with untracked source. The archive listing was checked. Dependencies, Git metadata and generated test/build outputs were excluded.
- PASS baseline and local — After sharing the default initial-state helpers, Royal Navy room C3RV05 passed eight real mouse launches in four contexts and a local launch. The three-map local picker test then verified the six visual pocket centers in each preview and game, active gold texture and chevron location, HUD/frame alignment, and real mouse aiming and launches.
- PASS actual four-player input — Royal Navy G21044 (eight shots), Emerald Club KBVLU7 (four shots), and Crimson Lounge E3JMVR (four shots) each used the lobby UI and real mouse input in four independent Edge contexts. Every map passed the first pocket, exact final rendered positions and turns, and canonical pocket geometry. All guests could view the selected map; guest map requests, invalid IDs, stale readiness and map changes after start were rejected. On Emerald, three guests had the game table material delayed by 3.8 seconds, rehydrated the first settled state, and rendered all three subsequent shots live.
- PASS full server gameplay — One 27-shot scripted Socket.IO match per map (Emerald X5RJT4, Crimson 4U0Y45, Royal AFOHPU) verified six ordered pocket entries at the exact selected centers, lion conversion, three eliminations, victory, browser reload/resume with the correct map, and rematch with the same geometry. In the two new-map runs, a parallel Royal Navy room was started and received zero snapshots from the other room. These matches used server requests, with no forced marble positions.
- PASS regression/build — The client renderer harness rejected wrong-map and duplicate-pocket snapshots as well as previously covered malformed/stale snapshots. The shared cushion, stop and bonus test, client TypeScript, server build and syntax check, and isolated production build passed. DEV harness identifiers were absent from production.
- CAPTURES — `test-results/stage06/` contains local and online pickers, all three boards and both new-map aiming views. The `*-results` directories show the real online match endings.
- OPEN — Human difficulty and seat balance, a full local match through the restart button, alternate browsers and physical LAN PCs were not exercised. Stage 05 listening and low-end performance stay deferred to stage 08. Only the isolated test listeners were closed.

## 2026-11-27 stage 04 final and stage 05

- BACKUP — `test-results/stage05/worktree-before.tar` contains the pre-edit source and working-tree project files, including untracked source. Git metadata, dependencies and generated test/build directories were excluded. Checked the archive listing for the main scene, server and roadmap.
- PASS stage 04 — Playwright room JNNH3K used four independent Edge contexts and eight genuine mouse shots, with table material delayed for three guests. The guests recovered the first shot's final rendered coordinates and next turn when their scenes loaded. All four rendered the next seven shots live and agreed with the server on final marble and shadow positions for all eight. The run also checked instructions, isolated names, aim cancellation, fullscreen and power. The same-day renderer, stats and prior stage 04 evidence below cover the rest of the eight-item gate.
- PASS shot and impact sounds — In FQO71E, every browser started exactly one approved launch buffer for each of eight mouse shots. The local shot played once and cancel paths sent zero requests. Rooms E9UW07 and UL400H exercised a real cushion-to-glass bank shot. UL400H verified matching impact counts, exactly one bonus cue per browser, unchanged bonus turn, and one music source across the lobby-to-Game transition.
- PASS full online effects — In room CGEHXQ, an existing test drove one 27-shot match via real Socket.IO requests from four browsers. Each browser started 27 launch buffers, five pocket cues, one lion cue, three elimination cues, and its victory or defeat cue once. Both ordinary and own-turn feedback were observed. Final rendered coordinates, lion texture, hidden eliminated marbles, winner and four statistics rows agreed. Reconnect during the rematch readiness check succeeded. The host's next match reset the board and stats, added one new launch, and preserved a single music loop without playing the previous win cue again.
- PASS local audio and layout — The renderer run with `VERIFY_AUDIO_SETTINGS=1` enabled music on Start, retained one source on entering Game, verified real launch playback, muted a second real shot, and restored mute, music toggle and volume on reload. Settings were independent across browser contexts. Tested window/fullscreen rendering and board-aligned mouse aim. Development snapshots exercised lion, elimination, bonus, stale snapshot handling and victory rendering.
- PASS builds — Client TypeScript, server TypeScript, server JavaScript syntax, client Vite production build, and focused cushion/stop/bonus physics regression. Production JS was checked for absence of DEV hooks.
- CAPTURES — `test-results/stage05/effects/` has real-match pocket, lion, winner, guest, results and settings. `test-results/stage05/bonus/bonus-ready.png` shows the four-client bank-shot HUD. `test-results/stage05/local/victory-transition.png` shows a development-snapshot transition mid-animation. Local gameplay, aim and fullscreen shots are in the same local directory.
- LIMITS — Audio tests inspected Web Audio source starts and settings behavior. Human listening, sound balance, music quality and speaker output are pending. No low-end physical PC, alternate browser engine, or presentation Wi-Fi was exercised. No extended heap or frame-time benchmark was performed. Test-owned processes on 18128 and 18338 closed. User services were left alone.

## 2026-11-27 scoreboard HUD and board alignment

- PASS — Client TypeScript and isolated production build with Vite's native config loader. DEV harness identifiers were absent from production JavaScript. The first DEV launch hit a sandbox path error in the default config loader. The successful Playwright run used inline Vite config on port 18127, which was closed at the end of the run.
- PASS — Edge checked equal HUD and board edges, 21 Phaser units of separation, and the full board inside the canvas. CSS edge positions and gaps were 683.32–1236.49 / 16.27 px at 1920×1080, 485.65–879.00 / 11.57 px at 1366×768, and 179.59–558.61 / 11.15 px at 740×740.
- PASS — The compact capture showed the long Korean nickname and controls within their allotted space. A real mouse drag selected the visible marble, matched expected power within the test tolerance, moved the marble and advanced the local turn. Browser fullscreen showed the aiming guide anchored at the marble and the power gauge. Fullscreen exit and the return to Start through the HUD home control also passed.
- Captures are in `test-results/hud-board-resume/`. Online rendering checks used DEV snapshots. Live multiplayer, physical monitor fullscreen and other browser engines were not rerun.

## 2026-11-26 sports scoreboard HUD

- PASS — TypeScript, client production build and focused Edge renderer regression on the existing Vite URL. Real local drag covered aim, power and turn change. Existing development snapshots covered pocket progress, bonus, lion and elimination. A 740×740 window with a 12-character Korean nickname exercised layout, hover hints and fullscreen entry/return.
- CAPTURES — Desktop and compact-window views in `test-results/scoreboard-hud/`. Inspected card text, status rows and the shared progress/power strip. The referenced B image was unavailable. A complete live online match and other browser engines were not repeated.

## 2026-11-26 pocket progress UI

- PASS — Client TypeScript, production client build, and focused Edge renderer checks for initial progress, cleared pockets and marker advance, lion state, and hiding/restoring the indicators during a local mouse drag. The online cases used existing development snapshots.
- VISUAL REVIEW — A 740×740 Edge viewport showed the slim HUD, six indicators, target triangle and guide line without clipping or overlap. The existing Vite/server processes stayed running. No full online match was repeated.

## 2026-11-26 HUD layout polish

- PASS — Client TypeScript and isolated production build. Updated the existing browser scripts' click coordinates and checked script syntax.
- NOT RUN — Browser rendering and interaction checks, per request. Manually verify fullscreen label fit, color preview spacing, current turn trim, HUD alignment, and the relocated home/fullscreen controls.

## 2026-11-26 stage 04 PC acceptance

- Scope and backup — Stage 04 has eight agreed items. The overall scope is 60 feature items plus stage 00. The pre-edit working tree is archived at `test-results/stage04/worktree-before.tar`, including untracked project files, with Git metadata, dependencies and existing test outputs excluded. The archive listing was verified.
- PASS — On isolated ports 8103/3037, room 8TRBCI used the ordinary UI and four independent Edge contexts. Verified instructions open/close by button and Escape, four default names, custom local/online name isolation, distinct online guest defaults, fullscreen entry/return in Start, Lobby and Game, eight actual mouse shots and matching rendered marble/shadow positions and turns. Both Escape and right click reset the aim while the left mouse button was held and sent zero shot requests. A fresh full-screen drag afterward matched the speed indicator and moved all four renders. Verified the 1–6 labels and local first shot/stat count.
- PASS — Room 4C7MQ5 repeated the eight-shot real mouse sequence with three delayed game loaders. Late scenes loaded the first stopped state and correct next turn. All four displayed the following seven live shots and matching final positions and turns.
- PASS — Room 2ZZ28O used scripted Socket.IO shots through the browsers for 27 approved launches. Final stats matched across all four clients, including six passes, lion conversion and three eliminations for the winner. The result table showed four rows. Stats survived a disconnect/resume and reset on rematch. The focused physics test confirmed one shot and one earned bonus for a cushion-then-collision sequence.
- Build — Client TypeScript, server TypeScript, server syntax and production build passed. DEV hook identifiers were absent from the output. Test processes were isolated from user-run 3001/8080 services.
- Captures — `test-results/stage04/01-start.png` through `06-match-stats.png`. The desktop review covered instructions, names, board HUD, numbered pockets, power feedback and the result table.
- Limits — Four physical PCs over presentation Wi-Fi, OS-level Escape fullscreen exit, complete local win-to-results progression and alternate browser engines were not exercised. An initial integration run identified missing stats in the physics snapshot serializer. The snapshot now requires the stats field, and the successful retest is recorded above. A concurrent browser run also timed out loading the start scene and passed when run by itself.

## 2026-11-26 live first-shot synchronization regression

- Environment — Existing Vite `http://localhost:8080` (Node PID 5792) served `/src/main.ts`. Browser HTTP and WebSocket traffic used `localhost:3001` (Node PID 28924). Engine.IO v4 handshake and the current room/shot/snapshot contract were exercised on that process. Windows denied process command-line inspection, so the exact source revision in the running server is unverified. The current-source control used isolated ports 8101/3035 with an explicit Vite socket URL.
- PASS baseline — Without an artificial delay, the existing pair passed eight real mouse shots through four independent browser contexts and the ordinary lobby UI before the fix. The original user session was not captured.
- REPRODUCED — Delaying the table material by 3.8 seconds in three guests reproduced the reported freeze (AXEDEW). The first shot moved on the host only. All four sockets received eight snapshots including the stopped snapshot at revision 1, sequence 8, turn 1 (zero-based). The host scene applied it. The three guests rendered revision 0, sequence 0 and turn 0 because their game-state subscriptions were created after the asset loader finished.
- PASS fixed — With the same delay (S42CQV), the late guests rendered the stopped state and next turn on scene creation, then rendered movement in all seven following shots. Without delay (7BPBUM), all four Phaser renderers moved for each of the eight mouse shots, with all four seats shooting twice. Shot acknowledgements, sequence, exact final body coordinates and shadow offsets were checked. Browser test launch did not inject shot requests or coordinates for this UI run.
- PASS bank-shot UI — Room G9BHHD used a real mouse drag for the opening bank shot. Four sockets saw the velocity sign change, the collision displaced another marble, all four rendered movement and identical final coordinates, and all four HUDs showed the bonus-ready message with the host's turn retained. Eight total shots and a separate local mouse shot passed.
- PASS long online checks — A 27-shot regression using direct requests through the browser's actual Socket.IO connection passed on both the existing ports (4OXNOG) and the isolated current-source pair (055KLP). It verified all six holes, four rendered final coordinates, lion texture, three eliminations, winner UI, same-room rematch and first rematch shot. These 27 shots were scripted requests, with no position injection, and the rematch button was clicked via the UI.
- Harness issues corrected — Playwright must wait for the shot acknowledgement independently of the final snapshot. On the running Vite instance, importing a bare socket module when the application imported a timestamped Vite URL created a duplicate socket and displaced the test seat. Full progression now reuses the loaded module URL. These were test-script issues.
- Limits — The original end-user session, physical touch and other browser engines were not reproduced. The full six-hole route and victory were verified through real server requests and rendering, while manual mouse coverage was limited to the eight-shot runs.
- PASS — Browser resume test on 8080/3001 (4EBXGZ), focused cushion/stop/bonus physics, TypeScript, test-script syntax, server build and isolated production Vite build. Development inspection code was absent from bundles. The isolated processes and build output were cleaned up while both user listeners retained their original PIDs.

## 2026-11-26 stage 02 final visual pass

- PASS — Client type check (`npx.cmd tsc --noEmit`), `npm.cmd run build:server`, and `npm.cmd run build -- --configLoader native --outDir .codex-victory-build`. The development hooks and result inspection fields were absent from production JavaScript.
- PASS — A single focused Playwright run using `scripts/verify-online-hole-sync.cjs` exercised a real 27-shot match in four independent Edge sessions (room YVB8DO). Verified the winner text and original purple glass, different messages for the winner and guests, host-only rematch affordance, rematch retry after a disconnected player returned, same-room transition, and a successful first shot after rematch.
- VISUAL REVIEW — Compared the existing Start, Lobby and Game captures with new host and guest result captures in `test-results/victory-redesign/`. Reviewed title hierarchy, fonts, buttons and disabled presentation, player badges, spacing, borders, shadows, glass finish, and readability. In this run, only the result views were recaptured. Browser and test listeners were cleaned up. The old distribution and user processes were preserved.
- MANUAL FOLLOW-UP — Finish a local match and check the restart action and result-panel home action. Confirm host home confirmation and guest return from a finished match, plus narrow-screen touch and long-name wrapping. Those paths were not repeated during this final pass.

## 2026-11-26 gameplay table redesign

- PASS — `verify-client-rendering.cjs`: local launch, marble movement and turn advance, four 34-unit marbles and moving shadows, active pocket, drag gauge ratio from launch speed and cleanup on release. DEV snapshots verified lion rendering, dead marble and shadow hiding, bonus notices, stale-state rejection and the existing winner panel.
- PASS — `verify-online-hole-sync.cjs`: room LHL19E, 27 server-computed shots, six pockets, matching lion and elimination state and visible final positions in four independent browsers, and a same-room rematch with a successful first shot. `verify-online-bonus-turn.cjs` confirmed bonus and turn broadcast plus matching HUD, and `verify-room-reconnect.cjs` confirmed resumed board coordinates. Shared cushion/stop/bonus physics test passed.
- PASS — TypeScript client check, server build, script syntax, and isolated Vite production build. The DEV inspector identifiers were absent from production JS. The test-only server and Vite listeners were stopped, and generated production output was removed.
- CAPTURES — Nine PNGs in `test-results/table-redesign/`. Local interaction produced gameplay, four marbles, aim, power and target-pocket views. DEV snapshots produced lion, bonus and elimination views, with real live-state assertions in the four-browser test. Manually inspected the desktop and 390×844 views for texture, depth, readability and overlap.
- NOT RUN TO ACCEPTANCE — Playwright touch emulation timed out entering a local match. The mobile-sized capture used a mouse event. Physical-device touch, other engines, all ten color choices individually, and full local lion/winner progression remain outside this run. The existing winner flow was verified online.
- Original art — `public/assets/lounge/table-materials.png`, built-in ImageGen. Prompt: Generate a square flat orthographic PBR diffuse material atlas for a premium billiards 2D game, two clean equal vertical halves with sharp split at center: entire left half very dark ink navy billiard felt with incredibly subtle fine fiber microtexture; entire right half dark toasted walnut with straight subtle vertical wood grain. Even diffuse studio lighting, texture only, no vignettes, no perspective, no object, no rail, no text, no decorative elements, no seams except split. Realistic physically based materials, restrained and dark.

## 2026-11-26 lounge redesign acceptance

- PASS — `node scripts/verify-lounge-redesign.cjs` with headless Edge, an isolated Vite server on 8097, and a Socket.IO server on 3027. Four independent browser contexts exercised local setup and entry, online mode, name editing, marble selection by wheel and paging buttons, duplicate-color rejection, room creation and clipboard copy, bad-code feedback, room join, non-host leave and rejoin, lobby reload/resume, 12-character nickname and color changes, ready/cancel, host-only start and entry into the same four-player game. Rendered Phaser labels, marble textures and active scenes were asserted.
- PASS — Client TypeScript, server TypeScript build, test-script syntax and production build. The DEV lounge scene probe was absent from production assets. Test browser and servers were closed. The existing 3001 listener was preserved.
- CAPTURES — `test-results/lounge-redesign/01-start.png` through `10-mobile-lobby.png`. Edge captured desktop at 1000×1100 and mobile-sized at 390×844. The visual review checked the background, emblem, glass highlights, input layering, panel spacing, 12-character name fit, and card states. Follow-up edits separated the host badge and slot label, reduced card sheen, and styled the modal consistently.
- NOT RUN — Matching against a reference image, physical phones and their on-screen keyboards, and other browser engines. The supplied attachment contained the written brief.
- BACKUP — `test-results/lounge-redesign/worktree-before.tar` contains the pre-edit worktree including untracked project files, with `.git`, dependencies and the results directory excluded.

### Original art

Both PNGs were created with the built-in ImageGen tool. Canvas-generated surfaces, marbles and icons are defined in `src/game/loungeTheme.ts`.

- `public/assets/lounge/room.png` — Portrait 9:16 photographic background plate for a premium billiard videogame UI. Private modern billiard lounge after hours, editorial architectural photography, warm pool-table pendants and dark walnut joinery, navy pool felt, black leather and brushed brass. Strong depth and restrained amber light at edges and upper corners, dark navy low contrast middle for overlay live interface. Soft depth of field, realistic dark photographic textures. No people, game tiles, lettering, watermark, border, logo or UI.
- `public/assets/lounge/lion.png` — Transparent isolated original premium billiards game logo mark, a regal front-facing lion head with handsome symmetrical angular mane in dimensional brushed antique gold, integrated into a compact beveled circular brass medallion with thin concentric rings and dark navy enamel. Restrained, clean Art Deco influenced branding, no words or letters, no crown, no external shadow, centered artwork fills square.

## 2026-11-26 stage 02 start screen and online lobby

- PASS — Client TypeScript (`node_modules/.bin/tsc.cmd --noEmit`) and production build (`npm.cmd run build -- --configLoader native --outDir .codex-stage02-build`). The temporary output was removed and the existing distribution output was preserved.
- NOT RUN — Browser and functional UI testing, per request. Manually check title and text fit in narrow viewports, alignment and focus of DOM input overlays, mode switching, color picker, room creation and joining, and lobby edit/ready/host controls. This run did not start test services or touch pre-existing service processes.

## 2026-11-26 Codex handoff and stage 01 acceptance

| Check | Result | Evidence / limitation |
|---|---|---|
| 01-12–01-13 snapshot/rendering | PASS | Four independent Edge contexts resumed real seats, consumed live Socket.IO snapshots, and rendered the same 27-shot match in room `RO85CG`. Final revision/sequence 27/167 agreed. Lion rendered as `marble_red` with visible glyph and all three eliminated marbles were hidden. The lion's game coordinates were (299.0126, 1166.8600), mapping to CSS viewport coordinates (407.0052, 807.8262) on all four canvases. The comparison used Phaser objects and canvas bounds. Raw screenshot pixel-buffer comparison was not run. |
| 01-14 bonus and turn | PASS | `verify-online-bonus-turn.cjs` verified authorized server broadcast to four sockets in room `RXE4UJ`. Bonus `ready` retained turn 0 at revision 1, then the bonus shot passed control to player 2 at revision 2. Four Phaser HUDs displayed the actual captured server snapshots through the DEV fixture. Live browser transport was exercised by the hole/winner/rematch run. |
| 01-15 victory | PASS | Four live Phaser clients displayed the identical server-determined winner, `1번 구슬 · HoleSyncHost 승리!`. The server rejected further shots against the finished match. |
| 01-16 reconnect and stale state | PASS | `verify-room-reconnect.cjs` restored the same player, match, and Phaser coordinates in Edge at revision 1. Focused renderer assertions rejected stale sequence, stale revision, wrong match, and non-finite coordinates. |
| 01-17 rematch | PASS | Host clicked the victory-screen button. Four live pages entered the same new match in the same room with revision and sequence 0, turn 0, the original board, and the victory overlay hidden. A non-host, an old match ID, a duplicate request, and a disconnected roster were rejected. The last rejection was visible on the host's overlay. Reconnecting the player allowed a retry, the old match's shot was rejected, and the new match accepted its first shot. A purposely undersized finished roster was not exercised. |
| 01-18 multiplayer matrix | PASS (bounded) | `verify-room-reconnect.cjs --matrix` used two real Socket.IO rooms of four players. A shot completed after the shooter disconnected, and the shooter rejoined the same match and board after the 120-second grace interval. The other room completed 30 shots over 129 seconds with identical per-shot final states and zero cross-room snapshots. `--departure` verified a browser-confirmed non-host exit closed the active room for the other three sockets. Browser verification and this prolonged socket run were separate. Multi-hour, WAN and device/load coverage was not run. |
| Local play | PASS (focused) | In Edge, a real drag moved marble 1 from (165, 1200) to (201.4416, 1119.6654) and changed the rendered turn to player 2. Shared `System` cushion rebound, stop and bonus tests also passed. Full local UI collision/hole/lion progression was not run. |
| Build and DEV isolation | PASS | Client and server TypeScript, server and edited-script syntax, and a production Vite build in an isolated output directory passed. The production output contained no DEV harness identifiers. PowerShell blocked `npm.ps1`, so npm checks used `npm.cmd`. The Vite default config loader hit a sandbox directory-access error. The dev test used Vite's Node API with inline config and polling, and the production build used `--configLoader native`. No source-level compiler diagnostics remained. |
| Test harness correction | FIXED | The first live progression run could read a prior shot revision from the browser binding after acknowledgement. The harness now waits for all four final snapshots for that revision before issuing the next shot. The successful retests are recorded above. |
| Cleanup | PASS | Playwright closed its test browsers. The owned server and Vite listeners on 3019 and 8094 were stopped and the isolated production output was removed. Port 3001 still belonged to the pre-existing PID 14548. The pre-existing `.tmp-build/` directory was retained. |

Set `SOCKET_URL=http://127.0.0.1:3019` and both `CLIENT_ORIGIN` and `GAME_URL` to `http://127.0.0.1:8094` when using the same isolated ports. Start the server with matching `PORT` and `CLIENT_ORIGINS`, and set `VITE_SOCKET_URL` for Vite. Run `node scripts/verify-online-hole-sync.cjs`, `npm run test:online-bonus-turn`, `node scripts/verify-room-reconnect.cjs --matrix`, `node scripts/verify-room-reconnect.cjs --departure`, `npm run test:client-render`, and `npm run test:physics-cushion`. The historical entries below describe narrower coverage from earlier checkpoints.

## Revised scope

Stage 07 player services are excluded by the updated user request: no accounts, sign-in, persistent records, win rates, rankings, automatic matchmaking, or related database. Existing display-name/color setup, private rooms, reconnect, and rematch stay in scope. Stage 06 is now limited to preserving the default map and delivering/testing 2–3 additional maps. These scope changes do not create test passes or alter the status of the 01-13 acceptance gaps.

## 2026-11-26 headless rendering, physics, and 01-14 checks

| Check | Result | Evidence / limitation |
|---|---|---|
| Existing four-client 25-shot hole/lion/elimination result | RETAINED; NOT REPEATED | Keep the prior room `75ZSC3` evidence above. This test segment did not rerun the resource-intensive server integration. |
| Actual Phaser renderer objects in headless Edge | PASS | `npm run test:client-render` starts one headless Edge page, boots the real Game scene using a development-only fixture, and reads Phaser `Image`/`Text` objects through `window.__lionGameTestHarness.renderer.inspect()`. Lion marble rendered at game position `(360,150)` with `marble_red` texture and visible lion glyph. Eliminated marble alpha was `0`, reported hidden, and its lion glyph was hidden. |
| Stale/malformed snapshot rejection | PASS | The renderer test sent an old sequence, a lower revision with a newer sequence, a wrong-match snapshot, and a non-finite marble coordinate. The stored sequence/revision, position, and visibility remained unchanged. This tests the real Game scene callback, not the live Socket.IO transport. |
| Cushion reflection and exact game-space coordinate | PASS | `npm run test:physics-cushion` runs the shared compiled `System`: a snapshot after the right cushion had `x=682.2475`, `vx=-15.1`; after friction, final position was `(682.1217,600)` with zero velocity. This is physics/game-space precision, not a screenshot pixel-coordinate comparison. |
| Bonus/turn rules and online HUD | PASS (focused components) | The same shared-physics test observed `bonusStatus: earned`, then final `ready`, with turn 0 retained. Headless scene assertions verified earned/ready messages and HUD transition from turn 2/opponent to turn 0/own turn. The test injects authoritative-shaped snapshots directly into the scene; a live four-client Socket.IO bonus broadcast was not run. |
| Production test-hook isolation | PASS | `npm run build -- --outDir .tmp-build` passed; bundle search found no `__lionGameTestHarness` reference. The temporary output directory was removed. |
| TypeScript and test syntax | PASS | `npx tsc --noEmit`, and `node --check` on both new `.cjs` scripts completed without diagnostics. `npm run build:server` also passed after adding the shared-physics test. |
| Live four-page lion/elimination rendering | MANUAL PENDING | Do not count as complete. Existing four-page evidence proves shared movement and intermediate positions, but not a simultaneous final lion/dead-marble view on all four pages. |
| Exact screen-pixel coordinate agreement | MANUAL PENDING | Compare canvas-space positions transformed through each page's canvas bounding rectangle. The shared physics test does not claim screen-pixel validation. |
| Local-play regression | RETAINED | The prior focused local launch/turn test remains the latest local UI evidence; local physics logic was not modified in this work segment. |
| Test process cleanup | PASS | The owned Vite process on 8087 and temporary build output were stopped/removed. Listener inspection showed only the pre-existing port 3001 service (PID 14548); no test-owned 3015/8087 process remains. Playwright closes its own headless browser in a `finally` block. |
| Dependency installation warning | NOTE | Installing the required Playwright dev dependency reported 6 high-severity audit findings. No automatic remediation was run; investigate separately before release. |

### Reusable focused checks

1. Build the shared physics once: `npm run build:server`.
2. Run cushion/bonus physics without starting a server: `npm run test:physics-cushion`.
3. Start an isolated development frontend in PowerShell:
   ```powershell
   $env:VITE_SOCKET_URL = "http://127.0.0.1:3015"
   npm run dev -- --host 127.0.0.1 --port 8087
   ```
4. In another terminal run `npm run test:client-render`. It uses headless Edge (`channel: "msedge"`), closes its browser automatically, and needs the frontend at port 8087. It does not create or alter an online room.
5. For manual four-page acceptance, open the same development URL in four independent sessions, join/start one room, and compare `window.__lionGameTestHarness?.renderer?.inspect()` on each page after the server's final state. Compare `roomCode`, `matchId`, `stateRevision`, `snapshotSequence`, and each marble's `x`, `y`, `imageVisible`, `texture`, and `lionVisible`. After a lion collision, confirm the eliminated marble reports `imageVisible: false` on all four pages.
6. To compare screen pixels in each page, use `document.querySelector("#game-container canvas").getBoundingClientRect()` and transform game-space `(x,y)` using the canvas width/720 and height/1300 ratios. Record actual values and captures before marking the manual checks complete.

## 2026-11-26 resumed 01-13 validation

| Check | Result | Evidence / limitation |
|---|---|---|
| Reusable four-client server hole/lion/elimination progression | PASS | Latest `node scripts/verify-online-hole-sync.cjs` run against isolated port 3015. Room `75ZSC3`, match `dd8e96e1-7063-45d3-b803-204851f381af`; 25 shots, 143 snapshots per client, all four final snapshots byte-for-byte equal in selected fields, revision 25 / sequence 143. Marble 0 reached hole 6 and remained a lion; its subsequent collision set marble 1 to `alive:false` on all four clients; simulation stopped. |
| Four-page UI room/join/readiness/game start | PASS | Room `547MEF`; four independent pages reached the same match and all showed 4/4 players ready before host start. |
| Four-page UI shots and intermediate rendering | PARTIAL | Room `JIEOR4`; real drag input reached the server and produced authoritative physics results through hole progression (at least hole 5). Screenshots from all four pages showed the same intermediate marble arrangement. Final lion conversion on all four pages was not established. |
| Browser console synchronization observation | FAIL (test harness) | The automation snippet timed out waiting for Phaser's `[physics] final state received` console output from all four pages although the server recorded successful shots. This is a browser-tool observation failure; no client or server source defect was identified. The attempt was not counted as a game-feature failure or a lion visual pass. |
| Server dead-marble state | PASS | In the latest automated four-client run, a lion collision eliminated marble 1 and all four clients received the same `alive:false` final state. |
| Dead-marble rendering and stale/malformed snapshot rejection | NOT RUN | The server state passed, but browser visual behavior and client-side stale/malformed rejection still need separate acceptance tests. |
| 01-12 cushion reflection and exact pixel-coordinate check | NOT RUN | Still pending before the stage 01 acceptance gates are closed. |
| Client TypeScript | PASS | `npx tsc --noEmit` completed with no diagnostics. |
| Server TypeScript build | PASS | `npm run build:server` completed. |
| Server/test-script syntax | PASS | `node --check server/server.js` and `node --check scripts/verify-online-hole-sync.cjs` completed. |
| Current client production build | NOT RUN | Client game source was unchanged in this continuation; the previously recorded production build remains the last client bundle verification. |
| Test-process cleanup | PASS | Test-owned ports 3015 and 8087 were stopped; final listener inspection showed only the pre-existing port 3001 service. The browser tool no longer exposed the four page IDs, so tab closure could not be confirmed. |

Reusable test invocation:

1. Build the server once with `npm run build:server`.
2. In one PowerShell terminal, start an isolated server:
   ```powershell
   $env:PORT = "3015"
   $env:CLIENT_ORIGINS = "http://127.0.0.1:8087"
   node server/server.js
   ```
3. In a second terminal, start Vite:
   ```powershell
   $env:VITE_SOCKET_URL = "http://127.0.0.1:3015"
   npm run dev -- --host 127.0.0.1 --port 8087
   ```
4. In a third terminal, run the server-state test:
   ```powershell
   $env:SOCKET_URL = "http://127.0.0.1:3015"
   $env:CLIENT_ORIGIN = "http://127.0.0.1:8087"
   node scripts/verify-online-hole-sync.cjs
   ```
5. Stop only the test-owned server/frontend. Do not stop a user's port 3001/8080 services.

## 2026-11-26 wrap-up attempt

| Check | Result | Evidence / limitation |
|---|---|---|
| Isolated test services started from the current source | PASS (startup only) | A test-only Socket.IO server on port 3015 and Vite frontend on port 8087 were started; the frontend loaded in the integrated browser. |
| Four-player room flow and gameplay | NOT RUN | Browser automation was interrupted before any room was created or any player joined. This attempt adds no gameplay evidence. |
| Current code build/type-check | NOT RUN | No source code was changed today; build and type checks were not rerun. Prior passing checks remain the last recorded build evidence. |
| Temporary server/Vite cleanup | PASS | Both test-owned processes were stopped. Listener inspection showed only the pre-existing Socket.IO listener on port 3001 (PID 14548), which was left running. |
| Integrated browser tab cleanup | UNCONFIRMED | The four test-page IDs became unavailable to browser-control tools after the interrupted automation call; the available tools expose no page-close operation. Their browser process is managed by the integrated environment and was not force-terminated. |

Today was a safe stopping point only; no new feature implementation or acceptance claim was made. Resume with the remaining 01-12/01-13 acceptance checks listed below. No commit, push, or deployment was performed.

## Latest verification run: 01-12 / 01-13

| Check | Result | Evidence / limitation |
|---|---|---|
| Four-page room create/join/ready/start through UI | PASS | Fresh isolated room `UHRNCA`; four independent pages reached the same match. |
| Initial game screen agreement | PASS | The four initial screenshots showed the same board and marble layout. Exact per-pixel initial coordinate extraction was not recorded. |
| Real browser shot and server physics | PASS | Room `UHRNCA`, match `6e7e4319-df49-40d2-9b7c-fc11d82a5c8f`; host mouse drag generated server physics at speed `332.60`; server completed revision 1 / sequence 9, turn 1. |
| Snapshot receipt on each page | PASS | Each page received 9 snapshots; all reported identical room/match/revision/sequence and marble coordinates. |
| Visible movement on all four pages | PASS | Screenshots from all four independent pages showed marble 0 moved from its initial position to the same visible location; final server position `(208.6596,1154.8196)`. |
| Six-hole progression and server lion state | PASS | Room `DIHFKX`, 24 turns; all four pages recorded the same final state at revision 24 / sequence 129, marble 0 `(360,150)`, `hole:6`, `lion:true`, `alive:true`, `inHole:true`. |
| Lion visual on all four pages | PARTIAL | The host screenshot showed the lion at the final hole. The 120-second test heartbeat later timed out background clients, so the remaining screenshots are not accepted as a four-page visual pass. Repeat the six-hole run with the stable 600-second heartbeat. |
| Local-play regression | PASS (focused) | Local mode started, one real drag/release visibly moved the marble, and the turn advanced from player 1 to player 2. Full local collision/hole/lion regression remains untested. |
| Cushion reflection and exact pixel-coordinate comparison | NOT RUN | Still required for exhaustive 01-12 acceptance. |
| Dead-marble rendering and malformed/stale snapshot rejection | NOT RUN | Still required for 01-13 acceptance. |

### Test environment and diagnosis

- Isolated Vite: `http://127.0.0.1:8087`; isolated Socket.IO: port `3015`; headless Edge: PID `25484`, DevTools port `9223`.
- Existing Socket.IO on port `3001` (PID `14548`) was left untouched.
- The first six-hole run used a test-only `pingTimeout` of 120 seconds. Server logs confirmed background-page `ping timeout` disconnects after the long test. This explains why later screenshots from those disconnected tabs did not establish all-four lion rendering; it does not demonstrate a game-state broadcast failure.
- The isolated test server was restarted with a 600-second heartbeat. In the new four-page UI test, all clients stayed connected through the real shot, each received the same nine snapshots, and all four rendered the same movement.
- No source change was needed for this test-only timeout issue.

## Current change: 01-13 hole/lion state presentation

| Check | Result | Evidence / limitation |
|---|---|---|
| Client TypeScript (`npx tsc --noEmit`) | PASS | Previously reported 5 diagnostics (3 unused symbols in `Game.ts`, 2 type errors in `Start.ts`) were fixed; the post-change check is clean. |
| Client production build (`npm run build`) | PASS | Vite production build completed. |
| Server TypeScript build (`npm run build:server`) | PASS | Shared server physics compiled successfully. |
| Server syntax (`node --check server/server.js`) | PASS | No syntax errors. |
| Four-client server hole progression | PASS | Temporary server 3015 drove marble 0 through holes 1–6. Four clients all received final revision 24 / sequence 91 at `(360,150)` with `hole:6`, `lion:true`, `inHole:true`, `alive:true`. |
| Four-page browser hole progression | PASS (state); PARTIAL (visual) | Newer evidence is recorded above: all four pages received the same final lion state, but only the host's final lion graphic is accepted as visually verified. |
| Local-play regression | PASS (focused) | Newer evidence is recorded above; only basic launch, visible movement, and turn advance were exercised. |

## Prior 01-12 multiplayer test evidence

An isolated setup used a separate Socket.IO server/frontend instead of terminating the existing development processes. Four independent player pages created/joined a room, readied, started the same match, and issued repeated shots. All four received server snapshots for the same match and showed the final server state; input locking, turn progression, and local-game entry/shot were also exercised.

**Partial/unverified:** exact pixel-coordinate comparison, cushion reflection, and a complete adversarial/stale-snapshot matrix were not recorded. Therefore this evidence supports the 01-12 core sync flow but is not exhaustive certification.

## Test environment issues

An earlier Vite CLI attempt exited with `EBUSY` while Node attempted to watch `docs/assets/bg.png`; another attempt used the unsupported CLI option `--watch`. Vite's Node API with `server.watch.usePolling` then started successfully on port 8087. The four browser sessions later reported Socket.IO `transport close`, `transport error`, and `ping timeout`; the host disconnect closed the temporary test room. Existing server processes were not stopped. Repeat the browser acceptance test in a stable foreground browser session.

A follow-up browser attempt used an isolated server on port 3015 with a longer test-only Socket.IO heartbeat timeout to reduce background-tab disconnects. The browser tool returned `Page not found` for the newly opened page before the four-player flow could be repeated, so this attempt produced no additional gameplay evidence. The temporary server and Vite process were stopped; the existing listener on port 3001 remained untouched.

## Manual 01-13 acceptance checklist

- On the same match, all four pages display the same active target hole based on the server's `marble.hole`.
- A server snapshot with `inHole: true` places the marble at the authoritative hole position and does not start client physics.
- When a hole-entered marble's turn returns, the server accepts its valid shot and the existing `System` clears `inHole` at launch, allowing the marble to progress to the next hole.
- All four browser clients visibly show the same transition to `lion: true` at hole 6. **NOT RUN to acceptance; host-only screenshot verified.**
- A snapshot with `lion: true` displays the lion treatment on each page; an `alive: false` snapshot hides the marble everywhere. **Lion visual is host-only verified; dead-marble visual NOT RUN.**
- Stale sequence, wrong match/room, invalid turn, or malformed hole/marble lifecycle fields do not change the rendered state.
- The final snapshot places all visible marbles exactly at server coordinates.
- Local mode still uses its existing `System` rendering and rules.

Record each result as PASS, FAIL, or NOT RUN; do not infer a runtime pass from build output.
