import { Scene } from "phaser";
import { addAudioControl, addFullscreenControl, addInstructions } from "../pcControls";
import { playAudioCue } from "../matchAudio";
import { addMapPicker } from "../mapPicker";
import { DEFAULT_MAP_ID, type MapId } from "../maps";
import { preloadTableMaterials } from "../tableTheme";
import { GAME_HEIGHT, GAME_WIDTH } from "../../constants";
import { addButtonBevel, addLoungeBackdrop, addLoungeIcon, addSurface, marbleTexture, preloadLounge, loungeAction, loungeDisplayFont, loungeGold, loungeInputStyle, loungeIvory, loungeUiFont } from "../loungeTheme";
import {
  createRoom,
  joinRoom,
  onRoomClosed,
  onRoomResumed,
  onRoomUpdated,
  type CreatedRoom,
  type RoomResumeEvent,
} from "../../network/socket";

export const DEFAULT_PLAYER_NAMES = ["플레이어 1", "플레이어 2", "플레이어 3", "플레이어 4"];
export const PLAYER_COLOR_OPTIONS = [
  { name: "보라색", value: 0x8000ff },
  { name: "파란색", value: 0x0000ff },
  { name: "초록색", value: 0x00ff00 },
  { name: "노란색", value: 0xffff00 },
  { name: "주황색", value: 0xff8800 },
  { name: "분홍색", value: 0xff69b4 },
  { name: "하늘색", value: 0x00bfff },
  { name: "민트색", value: 0x00d6a0 },
  { name: "청록색", value: 0x008b8b },
  { name: "자주색", value: 0xc000c0 },
] as const;
export const DEFAULT_PLAYER_COLORS = [
  PLAYER_COLOR_OPTIONS[0].value,
  PLAYER_COLOR_OPTIONS[1].value,
  PLAYER_COLOR_OPTIONS[2].value,
  PLAYER_COLOR_OPTIONS[3].value,
];

export function normalizePlayerNames(value: unknown): string[] {
  return DEFAULT_PLAYER_NAMES.map((defaultName, index) => {
    const candidate = Array.isArray(value) ? value[index] : undefined;
    if (typeof candidate !== "string") {
      return defaultName;
    }

    const name = Array.from(candidate.trim()).slice(0, 12).join("").trim();
    return name || defaultName;
  });
}

export function normalizePlayerColors(value: unknown): number[] {
  const validColors: number[] = PLAYER_COLOR_OPTIONS.map(({ value: color }) => color);
  const assigned = new Set<number>();
  return DEFAULT_PLAYER_COLORS.map((defaultColor, index) => {
    const candidate = Array.isArray(value) ? value[index] : undefined;
    const preferred =
      typeof candidate === "number" && validColors.includes(candidate) && !assigned.has(candidate)
        ? candidate
        : defaultColor;
    const selected = !assigned.has(preferred) ? preferred : validColors.find((color) => !assigned.has(color));
    const color = selected ?? defaultColor;
    assigned.add(color);
    return color;
  });
}

export class Start extends Scene {
  private playerNames = normalizePlayerNames(undefined);
  private playerColors = normalizePlayerColors(undefined);

  constructor() {
    super("Start");
  }

  init(data: { playerNames?: unknown; playerColors?: unknown } = {}) {
    this.playerNames = normalizePlayerNames(data.playerNames ?? this.registry.get("localPlayerNames"));
    this.playerColors = normalizePlayerColors(data.playerColors);
  }

  preload() {
    preloadLounge(this);
    preloadTableMaterials(this, "map-preview-materials");
  }

  create() {
    const localStart = { x: GAME_WIDTH / 2, y: 1010, width: 400, height: 100, fontSize: 40 };
    const startButton = this.add
      .rectangle(localStart.x, localStart.y, localStart.width, localStart.height, loungeAction.primary)
      .setStrokeStyle(3, 0x8a6138)
      .setInteractive({ useHandCursor: true })
      .setDepth(2);
    startButton
      .on("pointerover", () => startButton.setFillStyle(0x78323d).setStrokeStyle(3, 0xc5a06a))
      .on("pointerout", () => startButton.setFillStyle(loungeAction.primary).setStrokeStyle(3, 0x8a6138));
    const redrawStartBevel = addButtonBevel(this, startButton);
    const startGlow = this.add.graphics().setDepth(2);
    for (const [spread, opacity] of [[8, 0.07], [4, 0.14], [0, 0.78]]) {
      startGlow.lineStyle(2, 0xd6af72, opacity)
        .strokeRoundedRect(
          localStart.x - localStart.width / 2 + 1 - spread,
          localStart.y - localStart.height / 2 + 1 - spread,
          localStart.width - 2 + spread * 2,
          localStart.height - 2 + spread * 2,
          14
        );
    }
    const startLabel = this.add
      .text(GAME_WIDTH / 2, 1010, "게임 시작", {
        color: loungeIvory,
        fontSize: localStart.fontSize,
        fontStyle: "bold",
        fontFamily: loungeUiFont,
        padding: { top: 12, bottom: 12 },
      })
      .setOrigin(0.5)
      .setDepth(3);

    addLoungeBackdrop(this, 192, 168);
    const layoutInstructions = addInstructions(this);
    layoutInstructions(true);
    addFullscreenControl(this);
    addAudioControl(this);
    this.add.rectangle(360, 706, 610, 394, 0x101923, 0.38).setDepth(-1);
    this.add
      .text(GAME_WIDTH / 2, 312, "LION GAME", {
        color: loungeGold,
        fontSize: "68px",
        fontFamily: loungeDisplayFont,
        fontStyle: "bold",
        letterSpacing: 3,
      })
      .setOrigin(0.5)
      .setShadow(0, 5, "#090c12", 6, false, true);
    this.add
      .text(GAME_WIDTH / 2, 365, "사자 구슬 게임", {
        color: loungeIvory,
        fontSize: "30px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
        padding: { top: 12, bottom: 12 },
      })
      .setOrigin(0.5);

    let selectedMode: "local" | "online" = "local";
    let localMap: MapId = DEFAULT_MAP_ID;
    const mapPicker = addMapPicker(this, 360, 1111, () => localMap, (mapId) => { localMap = mapId; },
      undefined, { width: 320, height: 54, fontSize: 23 });
    let localFirstName = this.playerNames[0];
    let onlineName = String(this.registry.get("onlinePlayerName") ?? "");
    let creatingRoom = false;
    let joiningRoom = false;
    let createdRoomCode: string | undefined;
    let roomParticipantCount: number | undefined;
    let roomSuccessMessage = "방이 생성되었습니다. 코드를 공유해 주세요.";
    const localModeButton = this.add
      .rectangle(210, 433, 260, 62, 0x2f5550)
      .setStrokeStyle(3, 0xc5a06a)
      .setInteractive({ useHandCursor: true });
    const redrawLocalMode = addButtonBevel(this, localModeButton);
    addLoungeIcon(this, 120, 433, "local", 27);
    const localModeLabel = this.add
      .text(225, 433, "로컬 플레이", {
        color: loungeIvory,
        fontSize: "22px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5);
    const onlineModeButton = this.add
      .rectangle(510, 433, 260, 62, 0x222d39)
      .setStrokeStyle(2, 0x715a43)
      .setInteractive({ useHandCursor: true });
    const redrawOnlineMode = addButtonBevel(this, onlineModeButton);
    addLoungeIcon(this, 420, 433, "online", 27);
    const onlineModeLabel = this.add
      .text(531, 433, "온라인 멀티플레이", {
        color: loungeIvory,
        fontSize: "20px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5);
    const joinRoomButton = this.add
      .rectangle(500, 1010, 200, 86, 0x222d39)
      .setStrokeStyle(3, 0xc5a06a)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);
    const redrawJoinBevel = addButtonBevel(this, joinRoomButton);
    const joinRoomLabel = this.add
      .text(500, 1010, "방 참가", {
        color: loungeGold,
        fontSize: "28px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setVisible(false);
    const roomParticipantText = this.add
      .text(GAME_WIDTH / 2, 990, "", {
        color: loungeIvory,
        fontSize: "20px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setVisible(false);
    const joinModalBlocker = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.62)
      .setDepth(100)
      .setInteractive()
      .setVisible(false);
    const joinModalPanel = addSurface(this, GAME_WIDTH / 2, GAME_HEIGHT / 2, 520, 360, 0x17212d)
      .setDepth(101)
      .setVisible(false);
    const joinModalTitle = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 112, "온라인 방 참가", {
        color: loungeGold,
        fontSize: "34px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setDepth(102)
      .setVisible(false);
    const joinModalHint = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 50, "6자리 방 코드를 입력하세요.", {
        color: loungeIvory,
        fontSize: "21px",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setDepth(102)
      .setVisible(false);
    const joinModalStatus = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 38, "", {
        color: "#ffb4a9",
        fontSize: "17px",
        fontFamily: loungeUiFont,
        align: "center",
        wordWrap: { width: 450 },
      })
      .setOrigin(0.5)
      .setDepth(102)
      .setVisible(false);
    const joinSubmitButton = this.add
      .rectangle(GAME_WIDTH / 2 - 115, GAME_HEIGHT / 2 + 112, 200, 64, 0x2f5550)
      .setStrokeStyle(2, 0xc5a06a)
      .setInteractive({ useHandCursor: true })
      .setDepth(102)
      .setVisible(false);
    const redrawJoinSubmit = addButtonBevel(this, joinSubmitButton);
    const joinSubmitLabel = this.add
      .text(joinSubmitButton.x, joinSubmitButton.y, "참가하기", {
        color: loungeIvory,
        fontSize: "24px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setDepth(103)
      .setVisible(false);
    const joinCancelButton = this.add
      .rectangle(GAME_WIDTH / 2 + 115, GAME_HEIGHT / 2 + 112, 160, 64, 0x222d39)
      .setStrokeStyle(2, 0x715a43)
      .setInteractive({ useHandCursor: true })
      .setDepth(102)
      .setVisible(false);
    const redrawJoinCancel = addButtonBevel(this, joinCancelButton);
    const joinCancelLabel = this.add
      .text(joinCancelButton.x, joinCancelButton.y, "취소", {
        color: loungeIvory,
        fontSize: "24px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setDepth(103)
      .setVisible(false);
    let joinCodeInput: HTMLInputElement | undefined;

    const roomCodeText = this.add
      .text(GAME_WIDTH / 2, 950, "", {
        color: loungeGold,
        fontSize: "42px",
        fontStyle: "bold",
        letterSpacing: 8,
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.add
      .text(236, 502, "플레이어 이름", {
        color: loungeGold,
        fontSize: "24px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.add
      .text(520, 502, "색상 선택", {
        color: loungeGold,
        fontSize: "24px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const updateModeSelection = () => {
      const localSelected = selectedMode === "local";
      mapPicker.setVisible(localSelected);
      startGlow.setVisible(localSelected && !createdRoomCode);
      layoutInstructions(localSelected);
      localModeButton
        .setFillStyle(localSelected ? 0x2f5550 : 0x222d39)
        .setStrokeStyle(localSelected ? 3 : 2, localSelected ? 0xc5a06a : 0x715a43);
      onlineModeButton
        .setFillStyle(localSelected ? 0x222d39 : 0x2f5550)
        .setStrokeStyle(localSelected ? 2 : 3, localSelected ? 0x715a43 : 0xc5a06a);
      colorSelectionMessage.setText(
        createdRoomCode
          ? roomSuccessMessage
          : localSelected
            ? "구슬 색상을 눌러 목록에서 선택하세요."
            : "방 만들기 또는 방 참가를 선택하세요."
      );
      colorSelectionMessage
        .setY(createdRoomCode ? 900 : 930)
        .setColor(loungeIvory);
      startLabel.setText(createdRoomCode ? "방 코드 복사" : localSelected ? "게임 시작" : "방 만들기");
      roomCodeText.setVisible(Boolean(createdRoomCode));
      roomCodeText.setText(createdRoomCode ?? "");
      roomParticipantText
        .setText(
          roomParticipantCount === undefined
            ? ""
            : `현재 참가 인원 ${roomParticipantCount} / 4명`
        )
        .setVisible(roomParticipantCount !== undefined);
      joinRoomButton.setVisible(!localSelected && !createdRoomCode);
      joinRoomLabel.setVisible(!localSelected && !createdRoomCode);
      if (createdRoomCode) {
        startButton.setPosition(GAME_WIDTH / 2, 1052).setSize(300, 64);
        startLabel.setPosition(GAME_WIDTH / 2, 1052).setFontSize(28);
      } else if (localSelected) {
        startButton.setPosition(localStart.x, localStart.y).setSize(localStart.width, localStart.height);
        startLabel.setPosition(localStart.x, localStart.y).setFontSize(localStart.fontSize);
      } else {
        startButton.setPosition(245, 1010).setSize(200, 86);
        startLabel.setPosition(245, 1010).setFontSize(25);
        joinRoomButton.setPosition(500, 1010);
        joinRoomLabel.setPosition(500, 1010);
      }
      redrawLocalMode();
      redrawOnlineMode();
      redrawStartBevel();
      redrawJoinBevel();
    };
    const selectMode = (mode: "local" | "online") => {
      if (creatingRoom || createdRoomCode || selectedMode === mode) return;
      playAudioCue("select");
      if (selectedMode === "local") localFirstName = inputs[0].value;
      else onlineName = inputs[0].value;
      selectedMode = mode;
      inputs[0].value = mode === "local" ? localFirstName : onlineName;
      inputs[0].placeholder = mode === "online" ? "자동 배정" : "";
      layoutInputs();
      updateModeSelection();
    };
    localModeButton.on("pointerup", () => {
      if (creatingRoom || createdRoomCode) {
        return;
      }
      selectMode("local");
    });
    localModeLabel.setInteractive({ useHandCursor: true }).on("pointerup", () => {
      if (creatingRoom || createdRoomCode) {
        return;
      }
      selectMode("local");
    });
    onlineModeButton.on("pointerup", () => {
      if (creatingRoom || createdRoomCode) {
        return;
      }
      selectMode("online");
    });
    onlineModeLabel.setInteractive({ useHandCursor: true }).on("pointerup", () => {
      if (creatingRoom || createdRoomCode) {
        return;
      }
      selectMode("online");
    });

    const canvas = this.game.canvas;
    const inputMeasureContext = document.createElement("canvas").getContext("2d");
    if (inputMeasureContext) {
      inputMeasureContext.font = "bold 20px sans-serif";
    }
    const inputs: HTMLInputElement[] = [];
    const listeners: { input: HTMLInputElement; type: string; listener: EventListener }[] = [];
    const composing = new WeakSet<HTMLInputElement>();
    joinCodeInput = document.createElement("input");
    joinCodeInput.type = "text";
    joinCodeInput.maxLength = 24;
    joinCodeInput.autocomplete = "off";
    joinCodeInput.autocapitalize = "characters";
    joinCodeInput.spellcheck = false;
    joinCodeInput.inputMode = "text";
    joinCodeInput.placeholder = "예: A1B2C3";
    joinCodeInput.setAttribute("aria-label", "6자리 방 코드");
    Object.assign(joinCodeInput.style, {
      position: "fixed",
      zIndex: "11000",
      display: "none",
      boxSizing: "border-box",
      ...loungeInputStyle,
      font: "bold 28px Consolas, monospace",
      textAlign: "center",
      letterSpacing: "8px",
      outlineColor: "#e4c388",
      textTransform: "uppercase",
    });
    document.body.appendChild(joinCodeInput);
    const normalizeRoomCodeInput: EventListener = () => {
      if (!joinCodeInput) {
        return;
      }
      const start = joinCodeInput.selectionStart;
      joinCodeInput.value = joinCodeInput.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      if (start !== null) {
        joinCodeInput.setSelectionRange(joinCodeInput.value.length, joinCodeInput.value.length);
      }
    };
    joinCodeInput.addEventListener("input", normalizeRoomCodeInput);
    listeners.push({ input: joinCodeInput, type: "input", listener: normalizeRoomCodeInput });
    const setJoinModalVisible = (visible: boolean) => {
      [
        joinModalBlocker,
        joinModalPanel,
        joinModalTitle,
        joinModalHint,
        joinModalStatus,
        joinSubmitButton,
        joinSubmitLabel,
        joinCancelButton,
        joinCancelLabel,
      ].forEach((object) => object.setVisible(visible));
      redrawJoinSubmit();
      redrawJoinCancel();
      if (joinCodeInput) {
        joinCodeInput.style.display = visible ? "block" : "none";
      }
      inputs.forEach((input) => {
        input.style.visibility = visible ? "hidden" : "visible";
      });
      if (visible) {
        joinModalStatus.setText("").setColor("#ffb4a9");
        joinCodeInput?.focus();
      }
    };
    joinRoomButton.on("pointerup", () => {
      if (!joiningRoom && !createdRoomCode) {
        joinCodeInput!.value = "";
        setJoinModalVisible(true);
      }
    });
    joinRoomLabel.setInteractive({ useHandCursor: true }).on("pointerup", () => {
      if (!joiningRoom && !createdRoomCode) {
        joinCodeInput!.value = "";
        setJoinModalVisible(true);
      }
    });
    joinCancelButton.on("pointerup", () => {
      if (!joiningRoom) {
        setJoinModalVisible(false);
      }
    });
    const submitJoinRoom = async () => {
      if (joiningRoom || createdRoomCode || !joinCodeInput) {
        return;
      }
      const code = joinCodeInput.value.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        joinModalStatus
          .setText("방 코드는 영문 대문자와 숫자로 된 6자리여야 합니다.")
          .setColor("#ffb4a9");
        return;
      }

      joiningRoom = true;
      joinCodeInput.disabled = true;
      joinSubmitButton.disableInteractive();
      joinSubmitLabel.setText("참가 중...");
      joinModalStatus.setText("방 정보를 확인하고 있습니다.").setColor(loungeIvory);
      try {
        const playerName = inputs[0].value.trim();
        const result = await joinRoom(code, playerName, playerColors[0]);
        playAudioCue("join");
        createdRoomCode = result.room.code;
        roomParticipantCount = result.room.participantCount;
        roomSuccessMessage = "방 참가에 성공했습니다.";
        inputs.forEach((input) => {
          input.disabled = true;
        });
        selectedColorButtons.forEach((button) => button.disableInteractive());
        closePalette();
        console.info("[room] joined room:", result);
        cleanup();
        this.scene.start("OnlineLobby", {
          room: result.room,
          playerId: result.player.playerId,
        });
      } catch (error) {
        console.error("[room] failed to join room:", error);
        joinModalStatus
          .setText(error instanceof Error ? error.message : "방 참가에 실패했습니다. 다시 시도해 주세요.")
          .setColor("#ffb4a9");
        joiningRoom = false;
        joinCodeInput.disabled = false;
        joinSubmitButton.setInteractive({ useHandCursor: true });
        joinSubmitLabel.setText("참가하기");
      }
    };
    joinSubmitButton.on("pointerup", submitJoinRoom);
    const joinInputKeyDown: EventListener = (event) => {
      const keyboardEvent = event as KeyboardEvent;
      if (keyboardEvent.key === "Enter") {
        void submitJoinRoom();
      }
    };
    joinCodeInput.addEventListener("keydown", joinInputKeyDown);
    listeners.push({ input: joinCodeInput, type: "keydown", listener: joinInputKeyDown });
    const handleRoomUpdate = (room: CreatedRoom) => {
      if (room.code !== createdRoomCode) {
        return;
      }
      roomParticipantCount = room.participantCount;
      updateModeSelection();
    };
    const handleRoomClosed = (code: string) => {
      if (code !== createdRoomCode) {
        return;
      }
      createdRoomCode = undefined;
      roomParticipantCount = undefined;
      roomSuccessMessage = "방장이 연결을 종료해 방이 닫혔습니다.";
      inputs.forEach((input) => {
        input.disabled = false;
      });
      selectedColorButtons.forEach((button) => button.setInteractive({ useHandCursor: true }));
      updateModeSelection();
      colorSelectionMessage.setText(roomSuccessMessage).setColor("#ffb4a9");
    };
    const handleRoomResumed = (event: RoomResumeEvent) => {
      createdRoomCode = event.room.code;
      roomParticipantCount = event.room.participantCount;
      if (event.gameState) {
        this.scene.start("Game", {
          online: true,
          playerId: event.player.playerId,
          gameState: event.gameState,
          startImmediately: true,
        });
        return;
      }
      this.scene.start("OnlineLobby", {
        room: event.room,
        playerId: event.player.playerId,
      });
    };
    const unsubscribeRoomUpdates = onRoomUpdated(handleRoomUpdate);
    const unsubscribeRoomClosed = onRoomClosed(handleRoomClosed);
    const unsubscribeRoomResumed = onRoomResumed(handleRoomResumed);

    const inputPositions = [535, 635, 735, 835];
    const playerColors = [...this.playerColors];
    const selectedColorMarbles: Phaser.GameObjects.Image[] = [];
    const colorMarbleSize = 40;
    const selectedColorButtons: Phaser.GameObjects.Rectangle[] = [];
    const selectedColorLabels: Phaser.GameObjects.Text[] = [];
    const colorSelectionMessage = this.add
      .text(GAME_WIDTH / 2, 930, "색상 버튼을 누르고 마우스 휠로 색상을 선택하세요.", {
        color: loungeIvory,
        fontSize: "16px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
        padding: { top: 8, bottom: 8 },
      })
      .setOrigin(0.5);
    const palette = this.add.container(0, 0).setDepth(20).setVisible(false);
    const paletteHeight = 180;
    const palettePanel = this.add.graphics();
    palettePanel
      .fillStyle(0x222d39, 0.98)
      .fillRoundedRect(0, 0, 244, paletteHeight, 14)
      .lineStyle(2, 0xc5a06a, 1)
      .strokeRoundedRect(0, 0, 244, paletteHeight, 14);
    const paletteRows = PLAYER_COLOR_OPTIONS.slice(0, 4).map(() => {
      const background = this.add
        .rectangle(122, 22, 228, 28, 0x222d39)
        .setStrokeStyle(1, 0x715a43)
        .setInteractive({ useHandCursor: true });
      const swatch = this.add.image(22, 22, marbleTexture(this, 0x535b68)).setDisplaySize(27, 27);
      const label = this.add
        .text(42, 22, "", {
          color: loungeIvory,
          fontSize: "16px",
          fontStyle: "bold",
        })
        .setOrigin(0, 0.5);
      return { background, swatch, label };
    });
    palette.add([
      palettePanel,
      ...paletteRows.flatMap(({ background, swatch, label }, index) => {
        const rowY = 22 + index * 32;
        background.setY(rowY);
        swatch.setY(rowY);
        label.setY(rowY);
        return [background, swatch, label];
      }),
    ]);
    let activePlayerIndex: number | undefined;
    let paletteStartIndex = 0;
    const paletteVisibleCount = paletteRows.length;
    const closePalette = () => {
      activePlayerIndex = undefined;
      palette.setVisible(false);
    };
    const updatePaletteRows = () => {
      if (activePlayerIndex === undefined) {
        return;
      }
      const selectedPlayerIndex = activePlayerIndex;
      paletteRows.forEach(({ background, swatch, label }, rowIndex) => {
        const colorIndex = paletteStartIndex + rowIndex;
        const option = PLAYER_COLOR_OPTIONS[colorIndex];
        if (!option) {
          background.setVisible(false);
          swatch.setVisible(false);
          label.setVisible(false);
          return;
        }
        const selected = playerColors[selectedPlayerIndex] === option.value;
        const unavailable = playerColors.some(
          (color, playerIndex) => playerIndex !== selectedPlayerIndex && color === option.value
        );
        background
          .setVisible(true)
          .setFillStyle(selected ? 0x2f5550 : 0x222d39, 1)
          .setStrokeStyle(selected ? 2 : 1, selected ? 0xc5a06a : 0x715a43)
          .setAlpha(unavailable && !selected ? 0.35 : 1);
        swatch
          .setVisible(true)
          .setTexture(marbleTexture(this, option.value))
          .setDisplaySize(27, 27)
          .setAlpha(unavailable && !selected ? 0.35 : 1);
        label
          .setVisible(true)
          .setText(option.name)
          .setAlpha(unavailable && !selected ? 0.35 : 1);
      });
    };
    const scrollPalette = (direction: number) => {
      paletteStartIndex = Phaser.Math.Clamp(
        paletteStartIndex + direction, 0, PLAYER_COLOR_OPTIONS.length - paletteVisibleCount
      );
      updatePaletteRows();
    };
    const palettePages = [
      { x: 65, label: "↑ 이전", direction: -1 },
      { x: 179, label: "↓ 다음", direction: 1 },
    ];
    for (const page of palettePages) {
      const control = this.add.rectangle(page.x, 157, 100, 29, 0x142330)
        .setStrokeStyle(1, 0x947348).setInteractive({ useHandCursor: true })
        .on("pointerup", () => scrollPalette(page.direction));
      const label = this.add.text(page.x, 157, page.label, {
        color: loungeIvory, fontSize: "15px", fontFamily: loungeUiFont,
      }).setOrigin(0.5);
      palette.add([control, label]);
    }

    paletteRows.forEach(({ background }, rowIndex) => {
      background.on("pointerup", () => {
        if (activePlayerIndex === undefined) {
          return;
        }
        const option = PLAYER_COLOR_OPTIONS[paletteStartIndex + rowIndex];
        if (!option) {
          return;
        }
        const playerIndex = activePlayerIndex;
        if (playerColors.some((color, assignedIndex) => assignedIndex !== playerIndex && color === option.value)) {
          colorSelectionMessage.setText("이미 다른 플레이어가 선택한 색상입니다.").setColor("#ffb4a9");
          return;
        }
        playerColors[playerIndex] = option.value;
        playAudioCue("select");
        selectedColorMarbles[playerIndex].setTexture(marbleTexture(this, option.value))
          .setDisplaySize(colorMarbleSize, colorMarbleSize);
        selectedColorLabels[playerIndex]
          .setText(option.name)
          .setColor(loungeIvory);
        colorSelectionMessage.setText("색상이 선택되었습니다.").setColor(loungeIvory);
        closePalette();
      });
    });
    const onPaletteWheel = (
      pointer: Phaser.Input.Pointer,
      _gameObjects: Phaser.GameObjects.GameObject[],
      _deltaX: number,
      deltaY: number
    ) => {
      if (
        activePlayerIndex === undefined ||
        pointer.x < palette.x ||
        pointer.x > palette.x + 244 ||
        pointer.y < palette.y ||
        pointer.y > palette.y + paletteHeight
      ) {
        return;
      }
      scrollPalette(Math.sign(deltaY));
    };
    this.input.on("wheel", onPaletteWheel);

    DEFAULT_PLAYER_NAMES.forEach((defaultName, index) => {
      addSurface(this, GAME_WIDTH / 2, inputPositions[index] + 24, 584, 76, 0x182431).setDepth(-1);
      this.add
        .text(78, inputPositions[index] + 24, `${index + 1}번`, {
          color: loungeIvory,
          fontSize: "24px",
          fontStyle: "bold",
        })
        .setOrigin(0, 0.5);

      const input = document.createElement("input");
      input.type = "text";
      input.value = this.playerNames[index] ?? defaultName;
      input.autocomplete = "off";
      input.setAttribute("aria-label", `${index + 1}번 플레이어 이름`);
      input.style.position = "fixed";
      input.style.zIndex = "10000";
      input.style.boxSizing = "border-box";
      input.style.padding = "0 16px";
      Object.assign(input.style, loungeInputStyle);
      input.style.font = `bold 20px ${loungeUiFont}`;
      input.style.textAlign = "center";
      input.style.outlineColor = "#e4c388";
      input.style.pointerEvents = "auto";
      document.body.appendChild(input);
      inputs.push(input);

      const initialColor = playerColors[index];
      const selectedColorButton = this.add
        .rectangle(520, inputPositions[index] + 24, 220, 48, 0x182431)
        .setStrokeStyle(2, 0x8c704a)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", () => {
          if (activePlayerIndex === index) {
            closePalette();
            return;
          }
          activePlayerIndex = index;
          paletteStartIndex = Math.max(
            0,
            PLAYER_COLOR_OPTIONS.findIndex(({ value }) => value === playerColors[index]) - 1
          );
          const paletteY = inputPositions[index] + 50;
          const buttonTop = inputPositions[index];
          const paletteTop =
            paletteY + paletteHeight <= 930 ? paletteY : buttonTop - paletteHeight - 6;
          palette.setPosition(398, paletteTop).setVisible(true);
          colorSelectionMessage.setText("목록에서 구슬 색상을 선택하세요.").setColor(loungeIvory);
          updatePaletteRows();
        });
      selectedColorButtons.push(selectedColorButton);
      addButtonBevel(this, selectedColorButton);
      selectedColorMarbles.push(this.add.image(474, inputPositions[index] + 25, marbleTexture(this, initialColor))
        .setDisplaySize(colorMarbleSize, colorMarbleSize));
      selectedColorLabels.push(
        this.add
          .text(535, inputPositions[index] + 24, PLAYER_COLOR_OPTIONS.find(({ value }) => value === initialColor)?.name ?? "", {
            color: loungeIvory,
            fontSize: "20px",
            fontStyle: "bold",
          })
          .setOrigin(0.5)
      );

      const inputListener: EventListener = () => {
        if (!composing.has(input)) {
          input.value = Array.from(input.value).slice(0, 12).join("");
        }
        layoutInputs();
      };
      const compositionStartListener: EventListener = () => composing.add(input);
      const compositionEndListener: EventListener = () => {
        composing.delete(input);
        input.value = Array.from(input.value).slice(0, 12).join("");
        layoutInputs();
      };
      const keyDownListener: EventListener = (event) => event.stopPropagation();
      for (const [type, listener] of [
        ["input", inputListener],
        ["compositionstart", compositionStartListener],
        ["compositionend", compositionEndListener],
        ["keydown", keyDownListener],
      ] as [string, EventListener][]) {
        input.addEventListener(type, listener);
        listeners.push({ input, type, listener });
      }
    });

    const layoutInputs = () => {
      const bounds = canvas.getBoundingClientRect();
      const scaleX = bounds.width / GAME_WIDTH;
      const scaleY = bounds.height / GAME_HEIGHT;
      inputs.forEach((input, index) => {
        input.style.left = `${bounds.left + 126 * scaleX}px`;
        input.style.top = `${bounds.top + inputPositions[index] * scaleY}px`;
        input.style.width = `${220 * scaleX}px`;
        input.style.height = `${48 * scaleY}px`;
        input.style.padding = `0 ${16 * scaleX}px`;
        const textWidth =
          inputMeasureContext?.measureText(input.value).width ?? Array.from(input.value).length * 20;
        const availableWidth = 220 * scaleX - 32 * scaleX - 4;
        const fontSize = Math.min(20 * scaleY, (20 * availableWidth) / textWidth);
        input.style.fontSize = `${fontSize}px`;
      });
      if (joinCodeInput) {
        joinCodeInput.style.left = `${bounds.left + 160 * scaleX}px`;
        joinCodeInput.style.top = `${bounds.top + (GAME_HEIGHT / 2 - 18) * scaleY}px`;
        joinCodeInput.style.width = `${400 * scaleX}px`;
        joinCodeInput.style.height = `${60 * scaleY}px`;
        joinCodeInput.style.fontSize = `${Math.min(28 * scaleY, 28)}px`;
      }
    };
    const cleanup = () => {
      if (!inputs[0]?.isConnected) return;
      this.registry.set("localPlayerNames", normalizePlayerNames(inputs.map((input, index) =>
        index === 0 && selectedMode === "online" ? localFirstName : input.value)));
      if (selectedMode === "online") this.registry.set("onlinePlayerName", inputs[0].value.trim());
      this.scale.off("resize", layoutInputs);
      window.removeEventListener("resize", layoutInputs);
      window.removeEventListener("scroll", layoutInputs);
      this.input.off("wheel", onPaletteWheel);
      unsubscribeRoomUpdates();
      unsubscribeRoomClosed();
      unsubscribeRoomResumed();
      listeners.forEach(({ input, type, listener }) => input.removeEventListener(type, listener));
      inputs.forEach((input) => input.remove());
      joinCodeInput?.remove();
    };
    this.scale.on("resize", layoutInputs);
    window.addEventListener("resize", layoutInputs);
    window.addEventListener("scroll", layoutInputs);
    this.events.once("shutdown", cleanup);
    this.events.once("destroy", cleanup);
    layoutInputs();

    let starting = false;
    startButton.on("pointerup", async () => {
      if (selectedMode === "online") {
        if (createdRoomCode) {
          try {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(createdRoomCode);
            } else {
              const copyInput = document.createElement("textarea");
              copyInput.value = createdRoomCode;
              copyInput.style.position = "fixed";
              copyInput.style.opacity = "0";
              document.body.appendChild(copyInput);
              copyInput.select();
              const copied = document.execCommand("copy");
              copyInput.remove();
              if (!copied) {
                throw new Error("이 브라우저에서는 클립보드 복사를 지원하지 않습니다.");
              }
            }
            colorSelectionMessage.setText("방 코드가 클립보드에 복사되었습니다.").setColor(loungeIvory);
          } catch (error) {
            console.error("[room] failed to copy room code:", error);
            colorSelectionMessage
              .setText("코드 복사에 실패했습니다. 방 코드를 직접 복사해 주세요.")
              .setColor("#ffb4a9");
          }
          return;
        }
        if (creatingRoom) {
          return;
        }

        creatingRoom = true;
        startButton.disableInteractive();
        startButton.setFillStyle(loungeAction.disabled);
        redrawStartBevel();
        startLabel.setText("방 만드는 중...");
        colorSelectionMessage.setText("온라인 방을 만들고 있습니다...").setColor(loungeIvory);
        try {
          const hostName = inputs[0].value.trim();
          const room = await createRoom(hostName, playerColors[0]);
          playAudioCue("join");
          createdRoomCode = room.code;
          roomParticipantCount = room.participantCount;
          inputs.forEach((input) => {
            input.disabled = true;
          });
          selectedColorButtons.forEach((button) => button.disableInteractive());
          closePalette();
          console.info("[room] created room:", room);
          cleanup();
          this.scene.start("OnlineLobby", {
            room,
            playerId: room.host.playerId,
          });
        } catch (error) {
          console.error("[room] failed to create room:", error);
          creatingRoom = false;
          startButton.setInteractive({ useHandCursor: true });
          startButton.setFillStyle(loungeAction.primary);
          redrawStartBevel();
          updateModeSelection();
          colorSelectionMessage
            .setText(error instanceof Error ? error.message : "방 생성에 실패했습니다. 다시 시도해 주세요.")
            .setColor("#ffb4a9");
        }
        return;
      }

      if (starting) {
        return;
      }
      starting = true;
      playAudioCue("start");
      const playerNames = normalizePlayerNames(inputs.map((input) => input.value));
      const selectedColors = normalizePlayerColors(playerColors);
      cleanup();
      this.scene.start("Game", { playerNames, playerColors: selectedColors, startImmediately: true, mapId: localMap });
    });
  }
}
