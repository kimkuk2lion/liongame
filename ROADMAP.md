# Lion Marble Game Roadmap

This roadmap defines 60 in-scope items for a four-PC university presentation on the same Wi-Fi. Stage 00 is tracked separately. Stages 03 and 07 are excluded. Public deployment, external hosting, domains, accounts, databases, and mobile-only optimization are outside scope. An item is complete only when its acceptance criteria are met. Progress and test evidence are recorded in PROGRESS.md and TEST_REPORT.md.

## 00. Existing project analysis and safe baseline
- [x] Inventory project structure and existing gameplay/network implementation.
- [x] Inspect current Git branch and worktree changes; preserve all pre-existing changes.
- [x] Identify the shared physics implementation and relevant regression surfaces.
- [x] Preserve a pre-change archive of the working tree, including untracked project files.
- [ ] Run and record a baseline local-play regression pass.

## 01. Online multiplayer (18 items)
1. [x] Define a browser-to-server real-time communication structure.
2. [x] Create the Socket.IO server and client connection module.
3. [x] Create rooms and issue unique room codes.
4. [x] Join a room by code.
5. [x] Implement the multiplayer lobby.
6. [x] Synchronize player names and colors.
7. [x] Synchronize ready state and host permissions.
8. [x] Start the same match and initial state for all room members.
9. [x] Restrict control to the active player's marble.
10. [x] Send and validate shot requests on the server.
11. [x] Run the shared physics implementation on the server.
12. [x] Broadcast snapshots and interpolate client rendering, including recovery from delayed scene loading.
13. [x] Synchronize hole progression, lion conversion, and resulting marble status.
14. [x] Synchronize bonus shots and turn transitions, including UI feedback.
15. [x] Synchronize authoritative win decisions and victory screens.
16. [x] Handle disconnects, stale clients, and safe reconnection.
17. [x] Implement and verify rematches.
18. [x] Complete the multiplayer matrix across four players, concurrent rooms, interruptions, and long sessions.

## 02. Visual redesign (12 items)
- [x] Establish a consistent visual theme and typography.
- [x] Refine the board, frame, and table materials.
- [x] Improve marble depth, shading, and texture.
- [x] Improve hole depth and active-target emphasis.
- [x] Design a distinct lion marble treatment.
- [x] Refine aiming and shot feedback.
- [x] Redesign the start screen.
- [x] Refine the multiplayer lobby.
- [x] Refine the in-game HUD.
- [x] Refine victory and end-of-game screens.
- [x] Unify buttons, colors, spacing, and responsive layout.
- [x] Verify all screens remain legible and uncluttered without changing game rules.

## 03. Mobile and accessibility — excluded
Retain existing compatibility code. Focus delivery on desktop PC and notebook browsers.

## 04. Gameplay clarity and convenience (8 items)
- [x] Add in-game instructions that match the implementation.
- [x] Verify and isolate default and customized local and online names.
- [x] Add a readable four-player HUD.
- [x] Label pockets in their actual order and identify the current target.
- [x] Cancel aiming with Escape or right click without a shot.
- [x] Show authoritative per-match results in local and online play.
- [x] Add PC fullscreen controls to Start, Lobby and Game.
- [x] Improve aiming and the launch-speed indicator.

## 05. Sound and animation (9 items)
- [x] Add licensed or original shot audio.
- [x] Add collision and cushion audio.
- [x] Add hole, lion, and elimination audio.
- [x] Add victory/defeat audio.
- [x] Add optional background music.
- [x] Provide volume and mute controls.
- [x] Add restrained interaction and transition animation.
- [x] Add rule-driven lion and victory visual effects.
- [ ] Verify performance and synchronized presentation on lower-end devices.

## 06. Content expansion (5 items)
- [x] Preserve the existing Royal Navy default map.
- [x] Design and verify exactly two additional six-pocket layouts and the reference-based brass rails and stone blocks across all three maps. Preserve the existing pocket layouts and rules.
- [x] Add map selection.
- [x] Synchronize the selected map authoritatively without changing default-map rules.
- [ ] Verify balance and compatibility for each additional map.

## 07. Retention and player services — excluded
User scope explicitly excludes accounts, sign-in, persistent match records, win rates, rankings, automatic matchmaking, and their databases. Existing player name/color settings, private room creation/join, reconnect, and rematch remain in scope under their existing online gameplay items.

## 08. Same-Wi-Fi QA and presentation readiness (8 items)
- [ ] Test four independent PCs or notebooks on the presentation Wi-Fi.
- [ ] Rehearse room creation, joining, readiness, and four-player gameplay.
- [ ] Verify reconnect and rematch on the presentation network.
- [ ] Run the local-play fallback regression and rehearsal.
- [ ] Check PC browser display, fullscreen, and audio on presentation hardware.
- [ ] Run an uninterrupted session for the projected presentation duration.
- [ ] Verify reproducible local client/server builds and LAN host configuration.
- [ ] Record team roles, demo steps, and a recovery plan.

## Completion gates
- Do not mark an item verified based only on compilation.
- Multiplayer synchronization requires independent clients and visible final-state agreement.
- Hole/lion, bonus/turn, victory, reconnect, and rematch each require state and UI assertions.
- Release/deployment work that changes external services requires the user's approval.
