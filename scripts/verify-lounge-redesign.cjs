const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdir } = require("node:fs/promises");
const { setTimeout: delay } = require("node:timers/promises");
const { chromium } = require("playwright");

const url = "http://127.0.0.1:8097";
const socketUrl = "http://127.0.0.1:3027";
const output = "test-results/lounge-redesign";

async function point(page, x, y) {
  const bounds = await page.locator("canvas").boundingBox();
  assert.ok(bounds);
  return [bounds.x + x * bounds.width / 720, bounds.y + y * bounds.height / 1300];
}

async function click(page, x, y) {
  await page.mouse.click(...await point(page, x, y));
}

async function scene(page, key) {
  await page.waitForFunction((key) => window.__lionLoungeScene?.game.scene.isActive(key), key);
}

async function renderedText(page, text) {
  await page.waitForFunction((text) =>
    window.__lionLoungeScene?.children.list.some((object) => object.visible && object.text?.includes(text)), text);
}

async function capture(page, name) {
  await page.screenshot({ path: `${output}/${name}.png` });
}

async function main() {
  const { createServer } = await import("vite");
  await mkdir(output, { recursive: true });
  process.env.VITE_SOCKET_URL = socketUrl;
  const backend = spawn(process.execPath, ["server/server.js"], {
    env: { ...process.env, PORT: "3027", CLIENT_ORIGINS: url },
    windowsHide: true,
    stdio: ["ignore", "pipe", "inherit"],
  });
  let vite;
  let browser;
  try {
    await Promise.race([
      new Promise((resolve, reject) => {
        backend.stdout.on("data", (data) => {
          if (data.toString().includes("listening")) resolve();
        });
        backend.once("exit", (code) => reject(new Error(`Backend exited with ${code}`)));
      }),
      delay(10000).then(() => { throw new Error("Backend startup timed out"); }),
    ]);
    vite = await createServer({ configFile: false, base: "./", server: {
      host: "127.0.0.1", port: 8097, strictPort: true, watch: { usePolling: true },
    } });
    await vite.listen();
    browser = await chromium.launch({ channel: "msedge", headless: true });
    async function open(viewport = { width: 1000, height: 1100 }) {
      const context = await browser.newContext({ viewport, permissions: ["clipboard-read", "clipboard-write"] });
      const page = await context.newPage();
      page.on("pageerror", (error) => console.error("[browser]", error.message));
      await page.goto(url, { waitUntil: "networkidle" });
      await scene(page, "Start");
      await renderedText(page, "LION GAME");
      return page;
    }
    const host = await open();
    await capture(host, "01-start");
    await host.locator("input:visible").first().fill("사자라운지방장");
    assert.equal(await host.locator("input:visible").first().inputValue(), "사자라운지방장");
    await capture(host, "02-local-setup");
    await click(host, 520, 559);
    await capture(host, "03-color-picker");
    await click(host, 515, 639);
    await renderedText(host, "이미 다른 플레이어");
    await host.mouse.move(...await point(host, 515, 660));
    await host.mouse.wheel(0, 120);
    await delay(100);
    await click(host, 515, 703);
    await renderedText(host, "색상이 선택되었습니다");
    await click(host, 360, 1010);
    await scene(host, "Game");
    await host.reload({ waitUntil: "networkidle" });
    await scene(host, "Start");
    await click(host, 510, 433);
    await renderedText(host, "방 만들기");
    await capture(host, "04-online-start");
    await click(host, 500, 1010);
    const codeInput = host.locator('input[aria-label="6자리 방 코드"]');
    await codeInput.waitFor({ state: "visible" });
    await capture(host, "05-join-dialog");
    await codeInput.fill("ZZZZZZ");
    await click(host, 245, 762);
    await renderedText(host, "찾을 수");
    await click(host, 475, 762);
    await click(host, 245, 1010);
    await scene(host, "OnlineLobby");
    await renderedText(host, "1 / 4");
    await capture(host, "06-lobby-one");
    await click(host, 394, 393);
    await renderedText(host, "복사 완료");
    const code = await host.evaluate(() => navigator.clipboard.readText());
    assert.match(code, /^[A-Z0-9]{6}$/);
    const mobile = await open({ width: 390, height: 844 });
    await capture(mobile, "09-mobile-start");
    await click(mobile, 520, 559);
    await click(mobile, 577, 742);
    await click(mobile, 515, 703);
    await renderedText(mobile, "색상이 선택되었습니다");
    async function join(page) {
      await click(page, 510, 433);
      await click(page, 500, 1010);
      await page.locator('input[aria-label="6자리 방 코드"]').fill(code);
      await click(page, 245, 762);
      await scene(page, "OnlineLobby");
    }
    await join(mobile);
    await capture(mobile, "10-mobile-lobby");
    const guest2 = await open();
    const guest3 = await open();
    await join(guest2);
    await join(guest3);
    await renderedText(host, "4 / 4");
    await capture(host, "07-lobby-four");
    assert.equal(await mobile.evaluate(() =>
      window.__lionLoungeScene.children.list.some((object) => object.visible && object.text === "게임 시작")), false);
    await click(mobile, 360, 1190);
    await scene(mobile, "Start");
    await renderedText(host, "3 / 4");
    await join(mobile);
    await renderedText(host, "4 / 4");
    await click(host, 207, 692);
    const profile = host.locator('input[aria-label*="닉네임"]');
    await profile.fill("가나다라마바사아자차카타");
    await click(host, 230, 710);
    await click(host, 235, 960);
    await renderedText(host, "가나다라마바사아자차카타");
    await host.waitForFunction(() => window.__lionLoungeScene.children.list.some((object) =>
      object.visible && object.x === 207 && object.y === 570 && object.texture?.key === "lounge-glass-16746496"));
    await click(host, 190, 1100);
    await renderedText(host, "준비 취소");
    await click(host, 190, 1100);
    await host.waitForFunction(() =>
      window.__lionLoungeScene.children.list.some((object) => object.visible && object.text === "준비 완료"));
    await guest2.reload({ waitUntil: "networkidle" });
    await scene(guest2, "OnlineLobby");
    await renderedText(guest2, "4 / 4");
    const pages = [host, mobile, guest2, guest3];
    for (const page of pages) {
      await click(page, 190, 1100);
      await renderedText(page, "준비 취소");
    }
    await host.waitForFunction(() => window.__lionLoungeScene.children.list.some((object) =>
      object.visible && object.x === 510 && object.y === 1100 && object.input?.enabled && object.type === "Rectangle"));
    await capture(host, "08-lobby-all-ready");
    await click(host, 510, 1100);
    await Promise.all(pages.map((page) => scene(page, "Game")));
    console.log("PASS: 10 captures, local setup and game entry, rejection of duplicate color and invalid room code, create/copy/join, edit, leave, resume, ready/cancel, host permission and four-player game entry.");
  } finally {
    await browser?.close();
    await vite?.close();
    backend.kill();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
