const assert = require("node:assert/strict");

async function canvasView(page) {
  return page.locator("#game-container canvas").evaluate((canvas) => {
    const bounds = canvas.getBoundingClientRect();
    const layout = window.__lionGameTestHarness?.renderer?.inspect().layout;
    return {
      x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height,
      logicalWidth: canvas.width, logicalHeight: canvas.height, layout,
    };
  });
}

async function gamePoint(page, x, y, space = "board") {
  const view = await canvasView(page);
  assert.ok(view.width && view.height);
  const offset = space === "board" ? view.layout?.gameViewOffset ?? 0 : 0;
  return [view.x + x * view.width / view.logicalWidth,
    view.y + (y + offset) * view.height / view.logicalHeight];
}

module.exports = { canvasView, gamePoint };
