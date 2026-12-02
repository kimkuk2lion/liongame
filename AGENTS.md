# Project Development Rules

## Scope and preservation
- Read `ROADMAP.md`, `PROGRESS.md`, and `TEST_REPORT.md` before continuing work.
- Deliver a four-PC university presentation game on the same Wi-Fi. Exclude stages 03 and 07. Limit stage 04 to its eight roadmap items, stage 06 to two new pocket-layout maps and the reference-based fixed obstacles across all three maps, and stage 08 to LAN QA and presentation preparation. Preserve existing compatibility code. Special items, moving obstacles, public deployment, outside hosting, domains, accounts, databases, and mobile-only work are out of scope.
- Implement one roadmap item at a time. Do not start a later item while a blocking test failure remains.
- Keep local play working and keep online game state server-authoritative.
- Preserve unrelated and pre-existing worktree changes. Never reset, revert, or overwrite them.
- Do not commit, push, publish, spend money, or change remote services without explicit approval.
- Do not stop or restart processes that were already running before the task. Use distinct test ports and stop only processes created for testing.

## Engineering
- Inspect the relevant implementation and call sites before editing; reuse shared rules and existing helpers.
- Prefer small, typed changes that follow the current Phaser, TypeScript, Socket.IO, and Node.js patterns.
- Keep the client and server event names and payload types aligned.
- Do not duplicate the `System` physics implementation or change established rules without approval.
- Keep map geometry in the shared catalog. Bind the room's selected map at match start and clear every ready flag on a lobby map change.
- Avoid adding dependencies unless the existing toolchain cannot meet a requirement.
- Report existing diagnostics separately from diagnostics introduced by a change.

## Verification and records
- Run the smallest relevant build, type-check, or test command after each change.
- For online work, test independent clients and distinguish implemented behavior from behavior actually exercised.
- Browser UI automation should inspect rendered Phaser objects (game-space coordinates, texture, alpha/visibility, turn and status text) rather than relying only on console output. Keep any test injection or inspection hooks behind `import.meta.env.DEV` and verify they are absent from production bundles.
- Never describe an unrun test as passing. Record errors, partial coverage, and manual follow-up in `TEST_REPORT.md`.
- Update `PROGRESS.md` and `CHANGELOG.md` when a roadmap item changes.
- Keep `ROADMAP.md` as the acceptance-criteria source of truth; update it only when scope is explicitly changed.
