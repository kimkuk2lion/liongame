import type { Scene } from "phaser";
import { maps, type MapId } from "./maps";
import { addButtonBevel, loungeGold, loungeIvory, loungeUiFont } from "./loungeTheme";
import { drawMapPreview } from "./tableTheme";

export function addMapPicker(scene: Scene, x: number, y: number,
  getMap: () => MapId, selectMap: (map: MapId) => void | Promise<void>, canSelect = () => true,
  size = { width: 248, height: 38, fontSize: 15 }) {
  const opener = scene.add.rectangle(x, y, size.width, size.height, 0x253345)
    .setDepth(4).setInteractive({ useHandCursor: true });
  const bevel = addButtonBevel(scene, opener);
  const label = scene.add.text(x, y, "", { color: loungeIvory, fontFamily: loungeUiFont, fontSize: size.fontSize })
    .setOrigin(0.5).setDepth(6);
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "맵 선택");
  Object.assign(dialog.style, {
    color: loungeIvory, background: "#14202d", border: "2px solid #a0855e",
    borderRadius: "16px", fontFamily: loungeUiFont, padding: "20px",
    width: "min(690px, 86vw)", maxHeight: "85vh", boxShadow: "0 0 0 100vmax #040812b0",
  });
  const title = document.createElement("h2");
  title.textContent = "맵 선택";
  Object.assign(title.style, { color: loungeGold, marginTop: "0" });
  const cards = document.createElement("div");
  Object.assign(cards.style, { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "10px" });
  const status = document.createElement("p");
  status.setAttribute("aria-live", "polite");
  status.style.minHeight = "1.2em";
  const form = document.createElement("form");
  form.method = "dialog";
  const close = document.createElement("button");
  close.textContent = "닫기";
  close.autofocus = true;
  Object.assign(close.style, {
    color: "inherit", background: "#71313b", border: "1px solid #a0855e",
    borderRadius: "6px", padding: "7px 24px", font: "inherit", cursor: "pointer",
  });
  form.append(close);
  dialog.append(title, cards, status, form);
  document.body.append(dialog);
  let pending = false;
  const items = (Object.keys(maps) as MapId[]).map((mapId) => {
    const map = maps[mapId];
    const card = document.createElement("button");
    card.type = "button";
    card.dataset.mapId = mapId;
    Object.assign(card.style, {
      color: "inherit", background: "#1c2938", borderRadius: "9px", padding: "10px",
      font: "inherit", display: "grid", gap: "6px", justifyItems: "center", alignContent: "start",
    });
    const preview = document.createElement("canvas");
    preview.width = 142;
    preview.height = 238;
    preview.style.maxWidth = "100%";
    preview.style.height = "auto";
    const name = document.createElement("strong");
    name.textContent = map.name;
    const korean = document.createElement("span");
    korean.textContent = map.koreanName;
    const description = document.createElement("small");
    description.textContent = map.description;
    const selected = document.createElement("small");
    selected.style.color = loungeGold;
    card.append(preview, name, korean, description, selected);
    cards.append(card);
    card.onclick = async () => {
      if (pending || !canSelect() || getMap() === mapId) return;
      pending = true;
      refresh();
      try {
        await selectMap(mapId);
        if (dialog.open) status.textContent = helpText();
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : "맵을 변경할 수 없습니다.";
      } finally {
        pending = false;
        if (dialog.isConnected) refresh();
      }
    };
    return { mapId, card, selected, preview };
  });
  const refresh = () => {
    label.setText(`맵 · ${maps[getMap()].koreanName}`);
    for (const { mapId, card, selected } of items) {
      const active = getMap() === mapId;
      card.style.border = `2px solid ${active ? "#e8c88e" : "#455262"}`;
      card.disabled = pending || !canSelect();
      card.style.cursor = card.disabled ? "default" : "pointer";
      card.setAttribute("aria-pressed", String(active));
      selected.textContent = active ? "선택됨" : "";
    }
  };
  const helpText = () => !canSelect() ? "방장만 맵을 변경할 수 있습니다."
    : scene.sys.settings.key === "OnlineLobby" ? "맵을 변경하면 모두 다시 준비해야 합니다." : "";
  opener.on("pointerup", () => {
    for (const { mapId, preview } of items) drawMapPreview(scene, mapId, preview);
    refresh();
    status.textContent = helpText();
    if (!dialog.open) dialog.showModal();
  });
  scene.events.once("shutdown", () => dialog.remove());
  refresh();
  return {
    refresh,
    setVisible(visible: boolean) {
      opener.setVisible(visible);
      label.setVisible(visible);
      bevel.face.setVisible(visible);
    },
  };
}
