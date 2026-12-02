import type { Scene } from "phaser";
import { addButtonBevel, loungeAction, loungeGold, loungeIvory, loungeUiFont } from "./loungeTheme";
import { audioSettings, playAudioCue, saveAudioSettings } from "./matchAudio";

export function addAudioControl(scene: Scene, x = 600, y = 48) {
  const { button } = addHudIconControl(scene, x, y, "♫", "사운드 설정");
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "사운드 설정");
  Object.assign(dialog.style, {
    color: loungeIvory, background: "#14202d", border: "2px solid #a0855e",
    borderRadius: "16px", padding: "22px 28px", fontFamily: loungeUiFont,
    boxShadow: "0 0 0 100vmax #040812b0", accentColor: "#d9ad73",
  });
  dialog.innerHTML = `
    <h2 style="margin-top:0;color:${loungeGold}">사운드 설정</h2>
    <p><label><input name="mute" type="checkbox"> 전체 음소거</label></p>
    <p><label><input name="music" type="checkbox"> 배경음악</label></p>
    <p><label>배경음악 음량 <input name="musicVolume" type="range" min="0" max="100"> <output></output></label></p>
    <p><label><input name="effects" type="checkbox"> 효과음</label></p>
    <p><label>효과음 음량 <input name="effectsVolume" type="range" min="0" max="100"> <output></output></label></p>
    <form method="dialog"><button autofocus style="background:#71313b;color:inherit;padding:7px 24px;border:1px solid #a0855e;border-radius:6px;font:inherit">닫기</button></form>`;
  for (const key of ["mute", "music", "effects"] as const) {
    const input = dialog.querySelector<HTMLInputElement>(`input[name="${key}"]`)!;
    input.checked = audioSettings[key];
    input.addEventListener("change", () => {
      audioSettings[key] = input.checked;
      saveAudioSettings();
      playAudioCue("click");
    });
  }
  for (const key of ["musicVolume", "effectsVolume"] as const) {
    const input = dialog.querySelector<HTMLInputElement>(`input[name="${key}"]`)!;
    const output = input.parentElement!.querySelector("output")!;
    input.value = String(audioSettings[key]);
    output.value = `${input.value}%`;
    input.addEventListener("input", () => {
      audioSettings[key] = input.valueAsNumber;
      output.value = `${input.value}%`;
      saveAudioSettings();
    });
  }
  document.body.appendChild(dialog);
  button.on("pointerup", () => {
    playAudioCue("click");
    if (!dialog.open) dialog.showModal();
  });
  scene.events.once("shutdown", () => dialog.remove());
}

export function addHudIconControl(scene: Scene, x: number, y: number, glyph: string, hint: string) {
  const button = scene.add.rectangle(x, y, 30, 21, 0x263140)
    .setStrokeStyle(1, 0x7b694e).setInteractive({ useHandCursor: true }).setDepth(90);
  const icon = scene.add.text(x, y, glyph, {
    color: loungeIvory, fontFamily: loungeUiFont, fontSize: "15px",
  }).setOrigin(0.5).setDepth(91);
  const tooltip = scene.add.text(x + 12, y + 15, hint, {
    color: loungeIvory, backgroundColor: "#101822", padding: { x: 6, y: 4 },
    fontFamily: loungeUiFont, fontSize: "14px",
  }).setOrigin(1, 0).setDepth(300).setVisible(false);
  button.on("pointerover", () => {
    button.setFillStyle(0x344255);
    tooltip.setVisible(true);
  });
  button.on("pointerout", () => {
    button.setFillStyle(0x263140);
    tooltip.setVisible(false);
  });
  return { button, icon, tooltip };
}

export function addFullscreenControl(scene: Scene, y = 48, x = 666, iconOnly = false) {
  const compact = iconOnly ? addHudIconControl(scene, x, y, "⛶", "전체 화면") : undefined;
  const width = 84;
  const fontSize = 12;
  const button = compact?.button ?? scene.add.rectangle(x, y, width, 25, loungeAction.secondary)
    .setInteractive({ useHandCursor: true }).setDepth(90);
  if (!compact) addButtonBevel(scene, button);
  const label = compact?.icon ?? scene.add.text(x, y, "", {
    color: loungeIvory, fontFamily: loungeUiFont, fontSize, fontStyle: "bold",
  }).setOrigin(0.5).setDepth(91);
  const fitLabel = (text: string) => {
    if (compact) {
      compact.tooltip.setText(text);
      label.setText(document.fullscreenElement ? "↙" : "⛶");
      return;
    }
    label.setFontSize(fontSize).setText(text);
    const innerWidth = width - 22;
    if (label.width > innerWidth) {
      label.setFontSize(Math.floor(fontSize * innerWidth / label.width));
    }
  };
  const refresh = () => {
    fitLabel(document.fullscreenElement ? "↙ 복귀" : "⛶ 전체 화면");
    scene.scale.refresh();
  };
  button.on("pointerup", async () => {
    playAudioCue("click");
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      fitLabel("지원 안 됨");
      compact?.tooltip.setVisible(true);
    }
  });
  document.addEventListener("fullscreenchange", refresh);
  scene.events.once("shutdown", () => document.removeEventListener("fullscreenchange", refresh));
  refresh();
}

export function addInstructions(scene: Scene) {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby", "lion-instructions-title");
  Object.assign(dialog.style, {
    color: loungeIvory, background: "#14202d", border: "2px solid #a0855e",
    borderRadius: "18px", padding: "24px 30px", width: "min(580px, 84vw)",
    maxHeight: "78vh", fontFamily: loungeUiFont, boxShadow: "0 0 0 100vmax #040812b0",
  });
  dialog.innerHTML = `
    <h2 id="lion-instructions-title" style="color:${loungeGold};margin-top:0">게임 방법</h2>
    <p><strong>◉ 목표</strong> · 지정된 구멍 여섯 개를 통과해 사자가 되고, 마지막까지 살아남으세요.</p>
    <p><strong>▣ 로컬</strong> · 이름과 구슬 색을 정하고 한 PC에서 네 명이 번갈아 플레이합니다.</p>
    <p><strong>◎ 온라인</strong> · 한 명이 방을 만들고 코드를 공유합니다. 나머지 세 명은 방 참가에서 코드를 입력합니다. 네 명이 준비하면 방장이 시작합니다.</p>
    <p><strong>↗ 조준과 발사</strong> · 내 구슬을 마우스 왼쪽으로 누르고 보낼 방향의 반대로 당겼다가 놓으세요. 예를 들어 왼쪽 아래로 당기면 오른쪽 위로 발사합니다. 더 멀리 당길수록 세집니다. ESC 또는 우클릭으로 취소할 수 있습니다.</p>
    <p><strong>① → ⑥ 구멍</strong> · 현재 목표 번호의 구멍을 순서대로 통과하세요. 여섯 번째 구멍을 통과한 구슬은 사자가 됩니다.</p>
    <p><strong>✦ 보너스샷</strong> · 현재 구슬이 쿠션을 맞힌 뒤 다른 구슬과 충돌하면, 살아남은 경우 같은 턴에 한 번 더 발사할 수 있습니다. 보너스샷으로는 다시 보너스를 얻을 수 없습니다.</p>
    <p><strong>♛ 사자</strong> · 움직이는 사자구슬과 부딪힌 상대는 탈락합니다. 움직이는 일반 구슬이 사자와 부딪혀도 일반 구슬이 탈락합니다. 마지막 생존자가 승리합니다.</p>
    <form method="dialog"><button autofocus style="background:#71313b;color:${loungeIvory};padding:8px 26px;border:1px solid #a0855e;border-radius:8px;font:inherit">닫기</button></form>`;
  document.body.appendChild(dialog);
  const button = scene.add.rectangle(360, 1120, 218, 52, loungeAction.secondary)
    .setInteractive({ useHandCursor: true }).setDepth(3);
  const redraw = addButtonBevel(scene, button);
  const emblem = scene.add.image(286, 1120, "lounge-lion").setDisplaySize(27, 27).setDepth(4);
  const label = scene.add.text(375, 1120, "게임 방법", {
    color: loungeIvory, fontFamily: loungeUiFont, fontSize: "23px",
  }).setOrigin(0.5).setDepth(4);
  button.on("pointerup", () => {
    playAudioCue("click");
    if (!dialog.open) dialog.showModal();
  });
  scene.events.once("shutdown", () => dialog.remove());
  return (local: boolean) => {
    const y = local ? 1204 : 1120;
    button.setY(y).setSize(local ? 270 : 218, local ? 64 : 52);
    label.setPosition(375, y).setFontSize(local ? 25 : 23);
    emblem.setPosition(local ? label.getBounds().left - 30 : 286, y)
      .setDisplaySize(local ? 32 : 27, local ? 32 : 27);
    redraw();
  };
}

export function addMatchResults(scene: Scene) {
  const dialog = document.createElement("dialog");
  Object.assign(dialog.style, {
    color: loungeIvory, background: "#14202d", border: "2px solid #a0855e",
    borderRadius: "18px", padding: "22px", maxWidth: "92vw", fontFamily: loungeUiFont,
    boxShadow: "0 0 0 100vmax #040812b0",
  });
  const heading = document.createElement("h2");
  heading.id = "lion-match-results-title";
  heading.textContent = "경기 결과 통계";
  heading.style.color = loungeGold;
  dialog.setAttribute("aria-labelledby", heading.id);
  const body = document.createElement("div");
  body.style.overflowX = "auto";
  const close = document.createElement("button");
  close.textContent = "닫기";
  Object.assign(close.style, { marginTop: "16px", padding: "7px 24px", font: "inherit" });
  close.onclick = () => dialog.close();
  dialog.append(heading, body, close);
  document.body.append(dialog);
  scene.events.once("shutdown", () => dialog.remove());
  return (names: readonly string[], colors: readonly number[], colorNames: readonly string[],
    winner: number | undefined, alive: readonly boolean[], stats?: readonly import("../system").PlayerMatchStats[]) => {
    body.replaceChildren();
    if (!stats) {
      body.textContent = "이 서버에서 경기 통계를 보내지 않았습니다.";
    } else {
      const table = document.createElement("table");
      Object.assign(table.style, { borderCollapse: "collapse", whiteSpace: "nowrap" });
      const header = table.createTHead().insertRow();
      for (const label of ["플레이어", "구슬", "결과", "발사", "통과", "보너스", "제거", "사자 변환"]) {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = label;
        th.style.padding = "8px";
        header.append(th);
      }
      const rows = table.createTBody();
      stats.forEach((stat, index) => {
        const row = rows.insertRow();
        for (const entry of [names[index], colorNames[index], index === winner ? "승리" : alive[index] ? "경기 종료" : "탈락",
          stat.shots, stat.holes, stat.bonuses, stat.eliminations, stat.becameLion ? "예" : "아니요"]) {
          const cell = row.insertCell();
          cell.textContent = String(entry);
          Object.assign(cell.style, { padding: "8px", borderTop: "1px solid #45505c" });
        }
        const glass = document.createElement("span");
        const color = `#${colors[index].toString(16).padStart(6, "0")}`;
        Object.assign(glass.style, {
          display: "inline-block", width: "14px", height: "14px", marginRight: "8px",
          borderRadius: "50%", background: `radial-gradient(at 30% 24%, #fff, ${color} 40%, #0a1321)`,
        });
        row.cells[1].prepend(glass);
      });
      body.append(table);
    }
    if (!dialog.open) {
      dialog.showModal();
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        body.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 240 });
      }
    }
  };
}
