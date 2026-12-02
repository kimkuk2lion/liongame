import { Scene } from "phaser";
import { playAudioCue, playImpactSound, playShotSound, setGameMusic, stopMatchEffects } from "../matchAudio";
import { DEFAULT_MAP_ID, hasMapHoles, isMapId, type MapId } from "../maps";
import { addAudioControl, addFullscreenControl, addHudIconControl, addMatchResults } from "../pcControls";
import { System, calculateLaunchVelocity, MAX_LAUNCH_SPEED, type PlayerMatchStats } from "../../system";
import { GAME_HEIGHT, GAME_WIDTH, MARBLE_SIZE } from "../../constants";
import {
  getLatestRoomGameState,
  leaveRoom,
  onNetworkStatus,
  onRoomClosed,
  onRoomGameStarted,
  onRoomGameState,
  onRoomImpactSound,
  onRoomResumed,
  onRoomShotSound,
  RoomShotRejectedError,
  requestRoomRematch,
  requestRoomShot,
  type GameStartState,
  type RoomGameSnapshot,
} from "../../network/socket";
import {
  PLAYER_COLOR_OPTIONS,
  normalizePlayerColors,
  normalizePlayerNames,
} from "./Start";
import { addButtonBevel, addSurface, loungeAction, loungeGold, loungeIvory, loungeUiFont } from "../loungeTheme";
import { addClassicTable, classicTable, classicTableFrame, pocketTexture, preloadTableMaterials, shadowTexture, tableBrassInset, tableGlass, tablePocketDiameter } from "../tableTheme";
import type { GameRendererTestApi } from "../devTestHarness";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isRoomGameSnapshot(
  value: unknown,
  expectedHoleCount: number
): value is RoomGameSnapshot {
  if (!isRecord(value)) {
    return false;
  }

  const holes = value.holes;
  const marbles = value.marbles;
  const bonusShot = value.bonusShot;
  return (
    Number.isInteger(value.snapshotSequence) &&
    Number.isInteger(value.stateRevision) &&
    Number.isInteger(value.currentTurn) &&
    Number.isInteger(value.turn) &&
    (value.state === "moving" || value.state === "wait_move") &&
    (value.bonusStatus === "none" ||
      value.bonusStatus === "earned" ||
      value.bonusStatus === "ready") &&
    isRecord(bonusShot) &&
    typeof bonusShot.cushionSinceLastHit === "boolean" &&
    typeof bonusShot.bonusReserved === "boolean" &&
    typeof bonusShot.bonusShotReady === "boolean" &&
    typeof bonusShot.bonusShotUsed === "boolean" &&
    typeof value.simulationInProgress === "boolean" &&
    Number.isFinite(value.serverTime) &&
    typeof value.succeeded === "boolean" &&
    (value.winnerPlayerId === undefined ||
      typeof value.winnerPlayerId === "string") &&
    Array.isArray(holes) &&
    holes.length === expectedHoleCount &&
    holes.every(
      (hole, index) =>
        isRecord(hole) &&
        hole.id === index &&
        Number.isFinite(hole.x) &&
        Number.isFinite(hole.y)
    ) &&
    Array.isArray(marbles) &&
    marbles.length === 4 &&
    marbles.every(
      (marble, index) =>
        isRecord(marble) &&
        marble.id === index &&
        Number.isFinite(marble.x) &&
        Number.isFinite(marble.y) &&
        Number.isFinite(marble.velocityX) &&
        Number.isFinite(marble.velocityY) &&
        typeof marble.alive === "boolean" &&
        typeof marble.lion === "boolean" &&
        typeof marble.inHole === "boolean" &&
        typeof marble.hole === "number" &&
        Number.isInteger(marble.hole) &&
        marble.hole >= 0 &&
        marble.hole <= expectedHoleCount
    )
  );
}

export class Game extends Scene {
  private startImmediately = false;
  private online = false;
  private onlinePlayerId = "";
  private onlineMarbleId = -1;
  private gameStartState?: GameStartState;
  private mapId: MapId = DEFAULT_MAP_ID;
  private invalidOnlineMap = false;
  private playerNames = normalizePlayerNames(undefined);
  private playerColors = normalizePlayerColors(undefined);

  constructor() {
    super("Game");
  }

  init(data: {
    startImmediately?: boolean;
    playerNames?: unknown;
    playerColors?: unknown;
    online?: boolean;
    playerId?: string;
    gameState?: GameStartState;
    mapId?: MapId;
  } = {}) {
    this.startImmediately = data.startImmediately ?? false;
    this.online = data.online ?? false;
    this.onlinePlayerId = data.playerId ?? "";
    this.gameStartState = data.gameState;
    const mapId = (this.online ? data.gameState?.mapId : data.mapId) ?? DEFAULT_MAP_ID;
    this.mapId = isMapId(mapId) ? mapId : DEFAULT_MAP_ID;
    this.invalidOnlineMap = this.online && (!isMapId(mapId) || !data.gameState ||
      !Array.isArray(data.gameState.holes) || !hasMapHoles(mapId, data.gameState.holes));
    if (this.online && this.gameStartState) {
      const players = [...this.gameStartState.players].sort((first, second) => first.marbleId - second.marbleId);
      this.playerNames = normalizePlayerNames(players.map((player) => player.name));
      this.playerColors = normalizePlayerColors(players.map((player) => player.color));
      this.onlineMarbleId =
        players.find((player) => player.playerId === this.onlinePlayerId)?.marbleId ?? -1;
      console.info(
        `[room] online game initialized (match: ${this.gameStartState.matchId}, player: ${this.onlinePlayerId}, marble: ${this.onlineMarbleId})`
      );
    } else {
      this.playerNames = normalizePlayerNames(data.playerNames);
      this.playerColors = normalizePlayerColors(data.playerColors);
    }
  }

  preload() {
    const assets = `${import.meta.env.BASE_URL}assets/`;
    preloadTableMaterials(this);
    if (!this.textures.exists("lounge-lion")) {
      this.load.image("lounge-lion", `${assets}lounge/lion.png`);
    }
    if (!this.textures.exists("cursor")) {
      this.load.image("cursor", `${assets}cursor.png`);
    }
  }

  create() {
    if (this.invalidOnlineMap) {
      this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, "서버의 맵 정보를 확인할 수 없습니다. 페이지를 새로고침해 주세요.", {
        fontFamily: loungeUiFont, color: loungeIvory, fontSize: "20px",
      }).setOrigin(0.5);
      return;
    }
    let bootstrappingFeedback = true;
    let liveShotInProgress = false;
    setGameMusic(true);
    this.events.once("shutdown", () => {
      stopMatchEffects();
      setGameMusic(false);
    });
    let lastAudibleShot = -1;
    if (this.online) {
      const unsubscribe = onRoomShotSound(({ matchId, revision, speed }) => {
        if (matchId !== this.gameStartState?.matchId || !Number.isSafeInteger(revision) ||
            revision < this.gameStartState.stateRevision || revision <= lastAudibleShot) return;
        lastAudibleShot = revision;
        playShotSound(speed);
      });
      this.events.once("shutdown", unsubscribe);
      let impactRevision = -1;
      let impactSequence = 0;
      const unsubscribeImpact = onRoomImpactSound(({ matchId, revision, sequence, kind, speed }) => {
        if (matchId !== this.gameStartState?.matchId || !Number.isSafeInteger(revision) ||
            revision < this.gameStartState.stateRevision || revision < impactRevision ||
            !Number.isSafeInteger(sequence) || (kind !== "glass" && kind !== "cushion")) return;
        if (revision > impactRevision) {
          impactRevision = revision;
          impactSequence = 0;
        }
        if (sequence <= impactSequence) return;
        impactSequence = sequence;
        playImpactSound(kind, speed);
      });
      this.events.once("shutdown", unsubscribeImpact);
    }
    const marbleImages: Phaser.GameObjects.Image[] = [];
    const marbleShadows: Phaser.GameObjects.Image[] = [];
    const holeImages: Phaser.GameObjects.Image[] = [];
    const marbleLabelTexts: Phaser.GameObjects.Text[] = [];
    const lionHalos: Phaser.GameObjects.Arc[] = [];
    const hudTop = 4;
    const hudBottom = 176;
    const hudGap = 21;
    const gameViewOffset = hudBottom + hudGap - classicTableFrame.top;
    this.scale.setGameSize(GAME_WIDTH, GAME_HEIGHT + gameViewOffset);
    this.cameras.main.setSize(GAME_WIDTH, GAME_HEIGHT + gameViewOffset)
      .setScroll(0, -gameViewOffset).setBackgroundColor("#090e17");
    this.events.once("shutdown", () => this.scale.setGameSize(GAME_WIDTH, GAME_HEIGHT));
    addClassicTable(this, this.mapId);
    const firstHudObject = this.children.list.length;
    const textStyle = { fontFamily: loungeUiFont, color: loungeIvory };
    const hud = this.add.graphics().setDepth(4);
    const { left: hudLeft, right: hudRight } = classicTableFrame;
    const hudWidth = hudRight - hudLeft;
    hud.fillStyle(0x111a27).fillRoundedRect(hudLeft, hudTop, hudWidth, hudBottom - hudTop, 8);
    hud.lineStyle(1, 0x716048, 0.9)
      .strokeRoundedRect(hudLeft + tableBrassInset + 0.5, hudTop + 0.5,
        hudWidth - tableBrassInset * 2 - 1, hudBottom - hudTop - 1, 8);
    hud.lineStyle(1, 0x344252).lineBetween(20, 44, 700, 44);
    hud.fillStyle(0x0b131f).fillRoundedRect(18, 120, 684, 46, 5);
    this.add.text(24, 24, "LION GAME", {
      ...textStyle, color: loungeGold, fontSize: "17px", fontStyle: "bold", letterSpacing: 2,
    }).setOrigin(0, 0.5).setDepth(5);
    this.add.text(575, 24, this.online ? "온라인 멀티플레이" : "로컬 플레이", {
      ...textStyle, color: "#c4cfdd", fontSize: "12px",
    }).setOrigin(1, 0.5).setDepth(5);
    const { button: homePlate, icon: homeIcon } = addHudIconControl(this, 642, 24, "⌂", "홈으로");
    homePlate.setVisible(false);
    homeIcon.setVisible(false);
    addFullscreenControl(this, 24, 680, true);
    addAudioControl(this, 604, 24);

    const fit = (label: Phaser.GameObjects.Text, fontSize: number, width: number, text: string) => {
      label.setFontSize(fontSize).setText(text);
      if (label.width > width) label.setFontSize(Math.floor(fontSize * width / label.width));
    };
    const turnGlass = this.add.image(34, 133, tableGlass(this, this.playerColors[0]))
      .setDisplaySize(15, 15).setDepth(6);
    const turnMarbleText = this.add.text(47, 133, "", {
      ...textStyle, fontSize: "14px", fontStyle: "bold",
    }).setOrigin(0, 0.5).setDepth(6);
    const turnOwnershipText = this.add.text(326, 133, "", {
      ...textStyle, fontSize: "11px", fontStyle: "bold",
    }).setOrigin(1, 0.5).setDepth(6);
    const onlineNoticeText = this.add.text(686, 133, "", {
      ...textStyle, color: "#c5d0dd", fontSize: "11px", align: "right",
    }).setOrigin(1, 0.5).setDepth(6).setVisible(this.online);
    const setOnlineNotice = (text: string) => {
      fit(onlineNoticeText, 11, 236, text);
    };
    const bonusStatusText = this.add.text(686, 133, "", {
      ...textStyle, color: loungeGold, backgroundColor: "#3c2e20", fontSize: "12px",
      fontStyle: "bold", padding: { x: 4, y: 0 },
    }).setOrigin(1, 0.5).setDepth(6).setVisible(false);

    const seats = this.playerColors.map((color, index) => {
      const left = 18 + 172 * index;
      const badge = this.add.graphics().setDepth(5);
      const accent = this.add.rectangle(left + 84, 82, 166, 58)
        .setStrokeStyle(2, 0xffdf9f).setDepth(6).setAlpha(0);
      const drawCard = (active: boolean) => {
        badge.clear().fillStyle(0x070a10, 0.45).fillRoundedRect(left, 54, 168, 60, 6);
        badge.fillStyle(active ? 0x28313d : 0x192330).fillRoundedRect(left, 52, 168, 60, 6);
        badge.lineStyle(1, active ? 0xe4c388 : 0x4c5663).strokeRoundedRect(left + 0.5, 52.5, 167, 59, 6);
      };
      const glass = this.add.image(left + 20, 76, tableGlass(this, color)).setDisplaySize(25, 25).setDepth(6);
      const label = this.add.text(left + 156, 85, "", {
        ...textStyle, fontSize: "16px", fontStyle: "bold",
      }).setOrigin(1, 0.5).setDepth(6);
      const name = this.add.text(left + 40, 68, "", {
        ...textStyle, fontSize: "13px", fontStyle: "bold",
      }).setOrigin(0, 0.5).setDepth(6);
      fit(name, 13, 119, this.playerNames[index]);
      const seatLabel = this.online && index === this.onlineMarbleId ? "나" : `${index + 1}번`;
      const status = this.add.text(left + 40, 87, seatLabel, {
        ...textStyle, color: this.online && index === this.onlineMarbleId ? "#a8e0be" : "#a3b0bf", fontSize: "10px",
      }).setOrigin(0, 0.5).setDepth(6);
      const segments = Array.from({ length: 6 }, (_, step) =>
        this.add.rectangle(left + 12 + step * 24, 102, 22, 4, 0x4b5562)
          .setOrigin(0, 0.5).setDepth(6));
      let previousActive: boolean | undefined;
      return { glass, label, name, status, seatLabel, segments, accent, setActive(active: boolean) {
        if (active !== previousActive) drawCard(active);
        previousActive = active;
      } };
    });
    const updateSeats = (marbles: readonly { alive: boolean; lion: boolean; hole: number }[], turn: number) => {
      seats.forEach(({ setActive, glass, label, name, status, seatLabel, segments }, index) => {
        const marble = marbles[index];
        setActive(index === turn);
        name.setColor(marble.alive ? loungeIvory : "#9aa4b1");
        glass.setTexture(tableGlass(this, this.playerColors[index], marble.lion)).setDisplaySize(25, 25)
          .setAlpha(marble.alive ? 1 : 0.38);
        label.setColor(index === turn ? loungeGold : marble.alive ? loungeIvory : "#9aa4b1")
          .setText(`${marble.hole}/${holeImages.length}`);
        status.setText(!marble.alive ? `${seatLabel} · 탈락` : marble.lion ? `${seatLabel} · 사자` : seatLabel);
        segments.forEach((segment, step) => {
          const filled = step < marble.hole;
          segment.setFillStyle(filled && marble.alive ? this.playerColors[index] : 0x4b5562, filled ? 1 : 0.55);
        });
      });
      const active = marbles[turn];
      if (active) turnGlass.setTexture(tableGlass(this, this.playerColors[turn], active.lion)).setDisplaySize(15, 15);
    };

    type FeedbackState = {
      turn: number;
      marbles: readonly { alive: boolean; lion: boolean; hole: number }[];
      bonusStatus: "none" | "earned" | "ready";
    };
    let previousFeedback: FeedbackState | undefined;
    const pulseSeat = (index: number) => {
      const { accent } = seats[index];
      this.tweens.killTweensOf(accent);
      this.tweens.add({ targets: accent, alpha: { from: 0.7, to: 0 }, duration: 450 });
    };
    const updateFeedback = (state: FeedbackState, silent = false) => {
      const previous = previousFeedback;
      if (previous && previous.turn === state.turn && previous.bonusStatus === state.bonusStatus &&
          state.marbles.every(({ alive, lion, hole }, index) =>
            alive === previous.marbles[index].alive && lion === previous.marbles[index].lion &&
            hole === previous.marbles[index].hole)) return;
      previousFeedback = {
        turn: state.turn, bonusStatus: state.bonusStatus,
        marbles: state.marbles.map(({ alive, lion, hole }) => ({ alive, lion, hole })),
      };
      if (!previous || silent) return;
      state.marbles.forEach((marble, index) => {
        const before = previous.marbles[index];
        const cue = before.alive && !marble.alive ? "elimination"
          : !before.lion && marble.lion ? "lion"
          : marble.hole > before.hole ? "hole" : undefined;
        if (!cue) return;
        playAudioCue(cue);
        const { status, label, segments } = seats[index];
        const segment = segments[marble.hole - 1];
        const targets = segment && cue !== "elimination" ? [status, label, segment] : [status, label];
        this.tweens.killTweensOf(targets);
        this.tweens.add({ targets, alpha: { from: 0.55, to: 1 }, duration: 340 });
      });
      if (state.bonusStatus !== "none" && previous.bonusStatus === "none") {
        playAudioCue("bonus");
        pulseSeat(state.turn);
        const notice = this.online ? onlineNoticeText : bonusStatusText;
        this.tweens.killTweensOf(notice);
        this.tweens.add({ targets: notice, alpha: { from: 0.35, to: 1 }, duration: 260 });
      }
      if (state.turn !== previous.turn && state.marbles.filter(({ alive }) => alive).length > 1) {
        playAudioCue(this.online && state.turn === this.onlineMarbleId ? "yourTurn" : "turn");
        pulseSeat(state.turn);
        this.tweens.killTweensOf([turnMarbleText, turnOwnershipText]);
        this.tweens.add({
          targets: [turnMarbleText, turnOwnershipText], alpha: { from: 0.55, to: 1 }, duration: 230,
        });
      }
    };

    const targetLabel = this.add.text(444, 133, "", {
      ...textStyle, color: loungeGold, fontSize: "12px", fontStyle: "bold",
    }).setOrigin(1, 0.5).setDepth(7);
    const pocketProgress = this.add.container(24, 154).setDepth(7);
    const pocketIndicators: { disc: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }[] = [];
    const lionProgressEmblem = this.add.image(303, 0, "lounge-lion").setDisplaySize(15, 15).setVisible(false);
    const lionProgressLabel = this.add.text(319, 0, "사자구슬 · 목표 없음", {
      ...textStyle, color: loungeGold, fontSize: "12px", fontStyle: "bold",
    }).setOrigin(0, 0.5).setVisible(false);
    pocketProgress.add([lionProgressEmblem, lionProgressLabel]);
    const targetMarker = this.add.triangle(0, 0, 0, 0, 12, 0, 6, 8, 0xe4c388)
      .setOrigin(0.5).setStrokeStyle(1, 0x9e743c).setDepth(0.7).setVisible(false);
    const guideLine = this.add.line(0, 0, 0, 0, 0, 0, 0xe0c38a, 0.24)
      .setDepth(0.5).setLineWidth(2, 0.5);
    const dragGuideLine = this.add.graphics().setDepth(200).setVisible(false);
    const dragGuideDirection = this.add.circle(0, 0, 4, 0xffe5ad, 1).setDepth(201).setVisible(false);
    const powerPanel = this.add.container(0, 0).setDepth(202).setVisible(false);
    const powerBase = this.add.rectangle(360, 154, 670, 20, 0x222f3e);
    const powerFill = this.add.rectangle(30, 154, 0, 7, 0xd4a466).setOrigin(0, 0.5);
    const powerLabel = this.add.text(688, 154, "", { ...textStyle, fontSize: "12px" }).setOrigin(1, 0.5);
    powerPanel.add([powerBase, powerFill, powerLabel]);
    const showPower = (visible: boolean) => {
      powerPanel.setVisible(visible);
      pocketProgress.setVisible(!visible);
    };
    // HUD objects stay in canvas space while the camera exposes the board below.
    this.children.list.slice(firstHudObject).forEach((object) => {
      if (object !== targetMarker && object !== guideLine && object !== dragGuideLine && object !== dragGuideDirection) {
        (object as Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.ScrollFactor).setScrollFactor(0);
      }
    });
    let powerRatio = 0;
    const updateDragGuide = (startX: number, startY: number, endX: number, endY: number) => {
      const velocity = calculateLaunchVelocity(startX, startY, startX * 2 - endX, startY * 2 - endY);
      powerRatio = velocity.speed / MAX_LAUNCH_SPEED;
      const length = Math.hypot(velocity.x, velocity.y);
      dragGuideLine.clear();
      dragGuideLine.lineStyle(3, 0xe1bf80, 0.68).lineBetween(endX, endY, startX, startY);
      dragGuideLine.strokeCircle(startX, startY, MARBLE_SIZE / 2 + 4);
      if (length > 0) {
        const cueLength = 34 + 85 * powerRatio;
        const dx = velocity.x / length;
        const dy = velocity.y / length;
        const tipX = startX + dx * cueLength;
        const tipY = startY + dy * cueLength;
        dragGuideLine.lineStyle(4, 0xffe8b7, 0.96).lineBetween(startX, startY, tipX, tipY);
        dragGuideLine.lineBetween(tipX, tipY, tipX - dx * 14 - dy * 7, tipY - dy * 14 + dx * 7);
        dragGuideLine.lineBetween(tipX, tipY, tipX - dx * 14 + dy * 7, tipY - dy * 14 - dx * 7);
      }
      dragGuideDirection.setPosition(endX, endY);
      powerFill.setSize(538 * powerRatio, 7).setFillStyle(powerRatio < 0.34 ? 0xa4dbb2 : powerRatio < 0.67 ? 0xe4b96e : 0xe69178);
      powerLabel.setText(`발사 세기 ${Math.round(powerRatio * 100)}%`);
      showPower(true);
    };

    let init = false;
    let started = false;
    let currentTurn = 0;
    let movementInProgress = false;
    let gameEnded = false;
    let pendingWinnerId: number | undefined;
    let marblePositions: { x: number; y: number; alive: boolean; lion: boolean }[] = [];
    let draggedMarble: { x: number; y: number } | undefined;
    let onlineShotSubmitted = false;
    let onlineSimulationInProgress = false;
    let onlineConnectionLost = false;
    let onlineGameFinished = false;
    let rematchRequestPending = false;
    let matchStats: readonly PlayerMatchStats[] | undefined = this.gameStartState?.stats;
    let leavingOnlineGame = false;
    let lastOnlineSnapshotSequence =
      this.gameStartState?.serverTime === undefined
        ? this.gameStartState?.snapshotSequence ?? -1
        : (this.gameStartState.snapshotSequence ?? 0) - 1;
    const onlineInterpolationDelay = 100;
    const onlineSnapshots: {
      receivedAt: number;
      state: RoomGameSnapshot;
    }[] = [];
    const startOverlay = this.add.container(0, 0).setDepth(1000);
    const startButton = this.add.rectangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2 + 100,
      260,
      80,
      0x4d8c50
    );
    const startLabel = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 100, "게임 시작", {
        color: "#ffffff",
        fontSize: "32px",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    startOverlay.add([
      this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55),
      this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, 500, 330, 0xffffff).setStrokeStyle(4, 0x365b38),
      this.add
        .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 95, "사자 구슬 게임", {
          color: "#24452a",
          fontSize: "48px",
          fontStyle: "bold",
        })
        .setOrigin(0.5),
      this.add
        .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 15, "구슬을 움직여 구멍에 넣고\n사자 구슬로 변신시켜 보세요!", {
          color: "#333333",
          fontSize: "25px",
          align: "center",
          lineSpacing: 12,
        })
        .setOrigin(0.5),
      startButton,
      startLabel,
    ]);

    const victoryShadow = this.add.graphics().fillStyle(0x02050a, 0.7)
      .fillRoundedRect(-278, -228, 556, 458, 22);
    const victoryFrame = addSurface(this, 0, -8, 568, 464, 0x39271f);
    const victoryPanel = addSurface(this, 0, -8, 550, 446, 0x15212d);
    const victoryEmblem = this.add.image(0, -165, "lounge-lion").setDisplaySize(82, 82);
    const victoryTitle = this.add.text(0, -96, "승리", {
      ...textStyle, color: loungeGold, fontSize: "46px", fontStyle: "bold",
    }).setOrigin(0.5);
    const victoryWinnerShadow = this.add.image(3, -3, shadowTexture(this)).setDisplaySize(100, 30);
    const victoryWinnerColor = this.add.image(0, -25, tableGlass(this, this.playerColors[0]))
      .setDisplaySize(73, 73);
    const victoryWinnerText = this.add.text(0, 34, "", {
      ...textStyle, fontSize: "30px", fontStyle: "bold", align: "center",
    }).setOrigin(0.5);
    const victoryContext = this.add.text(0, 76, "", {
      ...textStyle, color: "#c4cfdd", fontSize: "19px", align: "center",
    }).setOrigin(0.5);
    const canRestart = !this.online || this.onlinePlayerId === this.gameStartState?.hostPlayerId;
    const victoryHomeButton = this.add.rectangle(-125, 132, 226, 58, loungeAction.secondary)
      .setInteractive({ useHandCursor: true });
    const redrawVictoryHome = addButtonBevel(this, victoryHomeButton);
    const victoryHomeLabel = this.add.text(-125, 132, "홈으로", {
      ...textStyle, fontSize: "23px", fontStyle: "bold",
    }).setOrigin(0.5);
    const restartButton = this.add.rectangle(125, 132, 226, 58,
      canRestart ? loungeAction.primary : loungeAction.disabled);
    if (canRestart) restartButton.setInteractive({ useHandCursor: true });
    const redrawRestart = addButtonBevel(this, restartButton);
    const restartLabel = this.add.text(125, 132,
      this.online ? (canRestart ? "새 경기 시작" : "방장 재경기 대기") : "다시 시작", {
        ...textStyle, color: canRestart ? loungeIvory : "#c4cfdd", fontSize: "23px", fontStyle: "bold",
      }).setOrigin(0.5);
    const rematchError = this.add.text(0, 210, "", {
      ...textStyle, color: "#ffb4a9", fontSize: "17px", align: "center",
      wordWrap: { width: 482 },
    }).setOrigin(0.5, 0);

    const showMatchResults = addMatchResults(this);
    const resultsButton = this.add.rectangle(0, 182, 162, 32, loungeAction.secondary)
      .setInteractive({ useHandCursor: true });
    const resultsFace = addButtonBevel(this, resultsButton).face;
    const resultsLabel = this.add.text(0, 182, "경기 통계", { ...textStyle, fontSize: "16px" })
      .setOrigin(0.5);
    resultsButton.on("pointerup", () => {
      if (!gameEnded) return;
      playAudioCue("click");
      showMatchResults(this.playerNames, this.playerColors, this.playerColors.map((color) =>
        PLAYER_COLOR_OPTIONS.find((option) => option.value === color)?.name ?? ""),
      pendingWinnerId, marblePositions.map(({ alive }) => alive), matchStats);
    });
    const victoryOverlay = this.add
      .container(0, 0, [
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.58),
      ])
      .setDepth(2000)
      .setVisible(false);
    const victoryContent = this.add
      .container(GAME_WIDTH / 2, GAME_HEIGHT / 2, [
        victoryShadow,
        victoryFrame,
        victoryPanel,
        victoryEmblem,
        victoryTitle,
        victoryWinnerShadow,
        victoryWinnerColor,
        victoryWinnerText,
        victoryContext,
        victoryHomeButton,
        redrawVictoryHome.face,
        victoryHomeLabel,
        restartButton,
        redrawRestart.face,
        restartLabel,
        rematchError,
        resultsButton,
        resultsFace,
        resultsLabel,
      ])
      .setDepth(2001)
      .setScale(0.8)
      .setVisible(false);

    const startGame = () => {
      started = true;
      startOverlay.setVisible(false);
      homePlate.setVisible(true);
      homeIcon.setVisible(true);
    };
    const eatingMarbles = new Set<number>();
    const showVictoryIfReady = () => {
      if (pendingWinnerId === undefined || eatingMarbles.size > 0 || gameEnded) {
        return;
      }
      gameEnded = true;
      movementInProgress = true;
      draggedMarble = undefined;
      dragGuideLine.setVisible(false);
      dragGuideDirection.setVisible(false);
      showPower(false);
      victoryWinnerColor.setTexture(tableGlass(this, this.playerColors[pendingWinnerId])).setDisplaySize(73, 73);
      victoryContext.setText(this.online
        ? (pendingWinnerId === this.onlineMarbleId ? "내가 이겼습니다" : "상대 플레이어가 이겼습니다")
        : "로컬 경기 결과");
      victoryWinnerText.setText(`${pendingWinnerId + 1}번 구슬 · ${this.playerNames[pendingWinnerId]} 승리!`);
      let winnerFontSize = 30;
      while (
        (victoryWinnerText.width > 474 || victoryWinnerText.height > 82) &&
        winnerFontSize > 14
      ) {
        winnerFontSize -= 1;
        victoryWinnerText.setFontSize(winnerFontSize);
      }
      victoryOverlay.setVisible(true);
      victoryContent.setVisible(true);
      if (!this.online) playAudioCue("victory");
      this.tweens.add({
        targets: [victoryEmblem, victoryWinnerText], alpha: { from: 0.3, to: 1 }, duration: 420,
      });
      for (let i = 0; i < 7; i++) {
        const spark = this.add.circle(0, -165, 1.5 + i % 2, 0xffda93, 0.77);
        victoryContent.add(spark);
        const angle = i * Math.PI * 2 / 7;
        this.tweens.add({
          targets: spark, x: 58 * Math.cos(angle), y: -165 + 58 * Math.sin(angle),
          alpha: 0, duration: 500, ease: "Quad.Out", onComplete: () => spark.destroy(),
        });
      }
      this.tweens.add({
        targets: victoryContent,
        scale: 1,
        duration: 300,
        ease: "Back.Out",
      });
    };
    const lastVisualState: { lion: boolean; alive: boolean; hole: number }[] = [];
    const flash = (x: number, y: number, radius: number, particleCount = 5) => {
      const ring = this.add.circle(x, y, radius, 0xe7b979, 0.1)
        .setStrokeStyle(2, 0xffda93, 0.76).setDepth(2.5);
      this.tweens.add({
        targets: ring, scale: 1.65, alpha: 0, duration: 330, ease: "Quad.Out",
        onComplete: () => ring.destroy(),
      });
      for (let i = 0; i < particleCount; i++) {
        const angle = i * Math.PI * 2 / particleCount + 0.3;
        const spark = this.add.circle(x + radius * Math.cos(angle) * 0.55,
          y + radius * Math.sin(angle) * 0.55, 1.5, 0xffda93, 0.8).setDepth(2.6);
        this.tweens.add({
          targets: spark, x: x + radius * Math.cos(angle) * 1.65,
          y: y + radius * Math.sin(angle) * 1.65, alpha: 0, duration: 340,
          ease: "Quad.Out", onComplete: () => spark.destroy(),
        });
      }
    };
    const playEatingAnimation = (
      eaterId: number,
      eatenId: number,
      eaterX: number,
      eaterY: number,
      eatenX: number,
      eatenY: number
    ) => {
      const eater = marbleImages[eaterId];
      const image = marbleImages[eatenId];
      if (!eater || !image || eatingMarbles.has(eatenId)) return;
      eatingMarbles.add(eatenId);
      if (lastVisualState[eatenId]) lastVisualState[eatenId].alive = false;
      const shadow = marbleShadows[eatenId];
      marbleLabelTexts[eatenId].setVisible(false);
      lionHalos[eatenId].setVisible(false);
      flash(eaterX, eaterY, 19);
      flash(eatenX, eatenY, 14, 4);
      const fade = { progress: 0 };
      image.setPosition(eatenX, eatenY);
      this.tweens.add({
        targets: fade, progress: 1, duration: 260, ease: "Cubic.In",
        onUpdate: () => {
          const { progress } = fade;
          image.setPosition(eatenX + (eater.x - eatenX) * progress, eatenY + (eater.y - eatenY) * progress)
            .setAlpha(1 - progress).setDisplaySize(MARBLE_SIZE * (1 - 0.88 * progress), MARBLE_SIZE * (1 - 0.88 * progress));
          shadow.setPosition(image.x + 2, image.y + 9).setAlpha(0.75 * (1 - progress));
        },
        onComplete: () => {
          image.setVisible(false).setAlpha(0).setDisplaySize(MARBLE_SIZE, MARBLE_SIZE);
          shadow.setVisible(false).setAlpha(0);
          eatingMarbles.delete(eatenId);
          showVictoryIfReady();
        },
      });
    };
    const drawMarble = (marble: { id: number; lion: boolean; alive: boolean; hole: number },
      x: number, y: number, turn: number, silent = false) => {
      const id = marble.id;
      if (eatingMarbles.has(id)) return;
      const previous = lastVisualState[id];
      if (previous?.alive && !silent) {
        if (!marble.alive) {
          flash(x, y, 18);
        } else if (!previous.lion && marble.lion) {
          flash(x, y, 25, 8);
          const emblem = this.add.image(x, y, "lounge-lion").setDisplaySize(22, 22).setDepth(2.7);
          this.tweens.add({
            targets: emblem, y: y - 34, alpha: 0, duration: 430,
            ease: "Quad.Out", onComplete: () => emblem.destroy(),
          });
        } else if (marble.hole > previous.hole) {
          flash(x, y, 17);
        }
      }
      lastVisualState[id] = { lion: marble.lion, alive: marble.alive, hole: marble.hole };
      marbleImages[id].setPosition(x, y)
        .setTexture(tableGlass(this, this.playerColors[id], marble.lion))
        .setDisplaySize(MARBLE_SIZE, MARBLE_SIZE).setVisible(marble.alive).setAlpha(marble.alive ? 1 : 0);
      marbleShadows[id].setPosition(x + 2, y + 9).setVisible(marble.alive).setAlpha(marble.alive ? 0.75 : 0);
      lionHalos[id].setPosition(x, y).setVisible(marble.alive && marble.lion);
      marbleLabelTexts[id].setPosition(x, y + 11).setVisible(marble.alive && !marble.lion)
        .setAlpha(marble.alive && !marble.lion ? (id === turn ? 1 : 0.75) : 0);
    };
    let targetPocket = -1;
    const drawPockets = (holes: readonly { x: number; y: number }[], target: number, isLion: boolean) => {
      targetPocket = target >= 0 && target < holes.length ? target : -1;
      const activeHole = holes[targetPocket];
      targetLabel.setText(activeHole ? `목표 ${targetPocket + 1}번` : "");
      targetMarker.setVisible(Boolean(activeHole));
      if (activeHole) targetMarker.setPosition(activeHole.x, activeHole.y - 26);
      lionProgressEmblem.setVisible(isLion);
      lionProgressLabel.setVisible(isLion);
      holes.forEach((hole, index) => {
        const active = index === targetPocket;
        const passed = index < targetPocket;
        holeImages[index].setPosition(hole.x, hole.y).setTexture(pocketTexture(this, active))
          .setDisplaySize(tablePocketDiameter * 128 / 60, tablePocketDiameter * 128 / 60);
        const { disc, label } = pocketIndicators[index];
        disc.setVisible(!isLion).setFillStyle(active ? 0xe4c388 : passed ? 0x183e32 : 0x28323e)
          .setStrokeStyle(1, active ? 0xffe5a9 : passed ? 0x73a68d : 0x536170);
        label.setVisible(!isLion).setText(passed ? "✓" : String(index + 1))
          .setColor(active ? "#251b12" : passed ? "#a8e0be" : "#acb8c5");
      });
    };

    if (this.startImmediately) {
      startGame();
    }

    const system = new System(4, (args) => {
      currentTurn = args.turn;
      if (!this.online) {
        matchStats = args.stats;
        updateFeedback(args);
      }
      movementInProgress = args.state !== "wait_move";
      marblePositions = args.marbles.map(({ x, y, alive, lion }) => ({ x, y, alive, lion }));
      const bonusStatusMessages = {
        none: "",
        earned: "쿠션 성공! 보너스샷 획득",
        ready: "보너스샷 — 한 번 더 발사하세요",
      };
      bonusStatusText.setText(bonusStatusMessages[args.bonusStatus]);
      bonusStatusText.setVisible(args.bonusStatus !== "none");

      if (!init) {
        init = true;
        args.marbles.forEach((marble) => {
          marbleShadows.push(this.add.image(0, 0, shadowTexture(this)).setDisplaySize(41, 22).setDepth(0.8));
          marbleImages.push(this.add.image(0, 0, tableGlass(this, this.playerColors[marble.id])).setDepth(1));
          lionHalos.push(this.add.circle(0, 0, 20, 0xe8a755, 0.085)
            .setStrokeStyle(1, 0xffd082, 0.48).setDepth(0.9).setVisible(false));
          marbleLabelTexts.push(this.add.text(0, 0, String(marble.id + 1), {
            ...textStyle, fontSize: "11px", fontStyle: "bold", stroke: "#07101a", strokeThickness: 3,
          }).setOrigin(0.5).setDepth(2));
        });
        args.holes.forEach((hole, index) => {
          holeImages.push(this.add.image(hole.x, hole.y, pocketTexture(this, false)));
          const x = 55 + index * 112;
          const disc = this.add.rectangle(x, 0, 108, 15);
          const label = this.add.text(x, 0, "", {
            ...textStyle, fontSize: "11px", fontStyle: "bold",
          }).setOrigin(0.5);
          pocketIndicators.push({ disc, label });
          pocketProgress.add([disc, label]);
        });
      }

      args.eatenMarbles.forEach(({ eaterId, eatenId, eaterX, eaterY, eatenX, eatenY }) => {
        playEatingAnimation(eaterId, eatenId, eaterX, eaterY, eatenX, eatenY);
      });
      const activeTurn = this.online
        ? this.gameStartState?.currentTurn ?? -1
        : args.turn;
      fit(turnMarbleText, 14, 205,
        activeTurn >= 0
          ? `${activeTurn + 1}번  ·  ${this.playerNames[activeTurn]}`
          : "차례 확인 중"
      );
      if (this.online) {
        const isMyTurn = activeTurn >= 0 && activeTurn === this.onlineMarbleId;
        turnOwnershipText
          .setText(isMyTurn ? "내 차례입니다" : "상대방 차례입니다")
          .setColor(isMyTurn ? "#a8e0be" : loungeGold);
      }

      args.marbles.forEach((marble) => drawMarble(marble, marble.x, marble.y, activeTurn));
      const activeMarble = args.marbles[activeTurn];
      const target = activeMarble?.alive && !activeMarble.lion ? activeMarble.hole : -1;
      drawPockets(args.holes, target, Boolean(activeMarble?.alive && activeMarble.lion));
      const hole = args.holes[target];
      if (hole && activeMarble) {
        guideLine.setTo(activeMarble.x, activeMarble.y, hole.x, hole.y);
      }
      guideLine.setVisible(Boolean(hole) && !draggedMarble && !movementInProgress);
      updateSeats(args.marbles, activeTurn);
      if (!this.online) turnOwnershipText.setText("현재 차례").setColor(loungeGold);

      if (!gameEnded && args.state === "wait_move") {
        const survivors = args.marbles.filter((marble) => marble.alive);
        if (survivors.length === 1) {
          pendingWinnerId = survivors[0].id;
          showVictoryIfReady();
        }
      }
    }, classicTable, this.online ? this.gameStartState : undefined, this.mapId);
    this.events.once("shutdown", () => system.cancelSimulation());
    system.render();

    let silentThroughSequence = -1;
    const applyOnlineMarblePositions = (
      state: RoomGameSnapshot,
      positions: { x: number; y: number }[],
      snapExactly: boolean
    ) => {
      state.marbles.forEach((marble, index) => {
        const position = snapExactly ? marble : positions[index];
        if (position) drawMarble(marble, position.x, position.y, state.currentTurn,
          state.snapshotSequence <= silentThroughSequence);
      });
      updateSeats(state.marbles, state.currentTurn);

      const activeMarble = state.marbles[state.currentTurn];
      const activeHole = activeMarble && state.holes[activeMarble.hole];
      const activeTargetHoleIndex =
        activeMarble && activeMarble.alive && !activeMarble.lion
          ? activeMarble.hole
          : -1;
      drawPockets(state.holes, activeTargetHoleIndex, Boolean(activeMarble?.alive && activeMarble.lion));
      if (activeMarble && activeHole && activeMarble.alive && !activeMarble.lion) {
        guideLine.setTo(activeMarble.x, activeMarble.y, activeHole.x, activeHole.y);
        guideLine.setVisible(!draggedMarble && !state.simulationInProgress);
      } else {
        guideLine.setVisible(false);
      }
      fit(turnMarbleText, 14, 205,
        `${state.currentTurn + 1}번  ·  ${this.playerNames[state.currentTurn]}`
      );
      const isMyTurn = state.currentTurn === this.onlineMarbleId;
      turnOwnershipText
        .setText(isMyTurn ? "내 차례입니다" : "상대방 차례입니다")
        .setColor(isMyTurn ? "#a8e0be" : loungeGold);
      const bonusMessages = {
        none: "",
        earned: "쿠션 성공! 보너스샷을 확보했습니다.",
        ready: "보너스샷 — 한 번 더 발사할 수 있습니다.",
      };
      onlineNoticeText.setColor(state.bonusStatus === "none" ? "#c5d0dd" : loungeGold)
        .setBackgroundColor(state.bonusStatus === "none" ? "transparent" : "#3c2e20");
      setOnlineNotice(
        bonusMessages[state.bonusStatus] ||
          (state.simulationInProgress
            ? "서버에서 구슬 움직임을 계산하고 있습니다."
            : state.succeeded
              ? "서버 계산 결과가 동기화되었습니다."
              : "서버 계산이 중단되었습니다. 서버 상태를 기준으로 다시 시도할 수 있습니다.")
      );
    };

    const onOnlineGameState = (snapshot: unknown) => {
      if (
        !this.online ||
        leavingOnlineGame ||
        !isRoomGameSnapshot(snapshot, holeImages.length)
      ) {
        return;
      }

      const state = snapshot;
      if ((state.mapId ?? DEFAULT_MAP_ID) !== this.mapId || !hasMapHoles(this.mapId, state.holes)) return;
      if (
        state.roomCode !== this.gameStartState?.roomCode ||
        state.matchId !== this.gameStartState?.matchId ||
        state.snapshotSequence <= lastOnlineSnapshotSequence ||
        state.stateRevision < (this.gameStartState?.stateRevision ?? 0) ||
        state.currentTurn < 0 ||
        state.currentTurn >= 4 ||
        state.currentTurn !== state.turn
      ) {
        return;
      }
      if (
        state.winnerPlayerId !== undefined &&
        (!this.gameStartState?.players.some(
          (player) => player.playerId === state.winnerPlayerId
        ) ||
          state.marbles.filter((marble) => marble.alive).length !== 1)
      ) {
        return;
      }

      if (bootstrappingFeedback || onlineConnectionLost) silentThroughSequence = state.snapshotSequence;
      const liveFeedback = !bootstrappingFeedback && !onlineConnectionLost && liveShotInProgress;
      updateFeedback(state, !liveFeedback);
      if (liveFeedback && state.winnerPlayerId && !gameEnded && pendingWinnerId === undefined) {
        playAudioCue(state.winnerPlayerId === this.onlinePlayerId ? "victory" : "defeat");
      }
      if (!state.simulationInProgress) liveShotInProgress = false;
      else if (!bootstrappingFeedback && !onlineConnectionLost) liveShotInProgress = true;
      lastOnlineSnapshotSequence = state.snapshotSequence;
      matchStats = state.stats;
      if (this.gameStartState) {
        this.gameStartState.stateRevision = state.stateRevision;
        this.gameStartState.snapshotSequence = state.snapshotSequence;
        this.gameStartState.currentTurn = state.currentTurn;
        this.gameStartState.turn = state.turn;
      }
      currentTurn = state.currentTurn;
      marblePositions = state.marbles.map(({ x, y, alive, lion }) => ({
        x,
        y,
        alive,
        lion,
      }));
      onlineSimulationInProgress = state.simulationInProgress;
      onlineShotSubmitted = state.simulationInProgress;
      onlineConnectionLost = false;

      if (state.simulationInProgress) {
        onlineSnapshots.push({ receivedAt: performance.now(), state });
        if (onlineSnapshots.length > 6) {
          onlineSnapshots.shift();
        }
      } else {
        onlineSnapshots.length = 0;
        onlineSnapshots.push({ receivedAt: performance.now(), state });
        applyOnlineMarblePositions(
          state,
          state.marbles.map(({ x, y }) => ({ x, y })),
          true
        );
        onlineGameFinished = state.marbles.filter((marble) => marble.alive).length <= 1;
        if (state.winnerPlayerId) {
          const winner = this.gameStartState?.players.find(
            (player) => player.playerId === state.winnerPlayerId
          );
          if (winner) {
            pendingWinnerId = winner.marbleId;
            showVictoryIfReady();
          }
        }
        console.info(
          `[physics] final state received (room: ${state.roomCode}, match: ${state.matchId}, revision: ${state.stateRevision}, sequence: ${state.snapshotSequence})`
        );
      }
    };
    if (import.meta.env.DEV) {
      const harness = window.__lionGameTestHarness;
      const renderer: GameRendererTestApi = {
        applySnapshot: onOnlineGameState,
        inspect: () => ({
          roomCode: this.gameStartState?.roomCode ?? "",
          mapId: this.mapId,
          pockets: holeImages.map(({ x, y, texture }) => ({ x, y, texture: texture.key })),
          matchId: this.gameStartState?.matchId ?? "",
          stateRevision: this.gameStartState?.stateRevision ?? -1,
          snapshotSequence: lastOnlineSnapshotSequence,
          currentTurn,
          simulationInProgress: onlineSimulationInProgress,
          onlineMarbleId: this.onlineMarbleId,
          turnText: turnMarbleText.text,
          turnOwnershipText: turnOwnershipText.text,
          onlineNotice: onlineNoticeText.text,
          victoryVisible: victoryContent.visible,
          victoryText: victoryWinnerText.text,
          victoryContext: victoryContext.text,
          victoryColor: victoryWinnerColor.texture.key,
          victoryRestartEnabled: Boolean(restartButton.input?.enabled),
          rematchError: rematchError.text,
          powerVisible: powerPanel.visible,
          powerRatio,
          targetHole: targetPocket,
          seatTexts: seats.map(({ label, status }) => `${label.text} · ${status.text}`),
          seatNames: seats.map(({ name }) => name.text),
          pocketProgress: pocketIndicators.filter(({ label }) => label.visible).map(({ label }) => label.text),
          pocketProgressVisible: pocketProgress.visible,
          layout: {
            hud: { left: hudLeft, right: hudRight, bottom: hudBottom },
            board: { ...classicTableFrame, top: classicTableFrame.top + gameViewOffset,
              bottom: classicTableFrame.bottom + gameViewOffset },
            gameViewOffset,
          },
          lionProgressVisible: lionProgressEmblem.visible,
          targetMarker: targetMarker.visible ? { x: targetMarker.x, y: targetMarker.y } : undefined,
          matchStats,
          marbles: marbleImages.map((image, index) => ({
            x: image.x,
            y: image.y,
            imageAlpha: image.alpha,
            imageVisible: image.visible && image.alpha > 0,
            texture: image.texture.key,
            lionVisible: lionHalos[index]?.visible ?? false,
            labelAlpha: marbleLabelTexts[index]?.alpha ?? 0,
            shadowVisible: marbleShadows[index].visible && marbleShadows[index].alpha > 0,
            shadowX: marbleShadows[index].x,
            shadowY: marbleShadows[index].y,
            diameter: image.displayWidth,
          })),
        }),
      };
      harness?.attachRenderer(renderer);
      const clearDevRenderer = () => {
        if (harness?.renderer === renderer) {
          harness.attachRenderer(undefined);
        }
      };
      this.events.once("shutdown", clearDevRenderer);
      this.events.once("destroy", clearDevRenderer);
    }
    const onSceneUpdate = () => {
      if (!this.online || onlineSnapshots.length === 0 || !onlineSimulationInProgress) {
        return;
      }
      const renderTime = performance.now() - onlineInterpolationDelay;
      while (
        onlineSnapshots.length > 2 &&
        onlineSnapshots[1].receivedAt <= renderTime
      ) {
        onlineSnapshots.shift();
      }
      const first = onlineSnapshots[0];
      const second = onlineSnapshots[1];
      let positions = first.state.marbles.map(({ x, y }) => ({ x, y }));
      if (second && second.receivedAt > first.receivedAt) {
        const progress = Phaser.Math.Clamp(
          (renderTime - first.receivedAt) / (second.receivedAt - first.receivedAt),
          0,
          1
        );
        positions = first.state.marbles.map((marble, index) => {
          const next = second.state.marbles[index];
          return {
            x: marble.x + (next.x - marble.x) * progress,
            y: marble.y + (next.y - marble.y) * progress,
          };
        });
      }
      applyOnlineMarblePositions(first.state, positions, false);
    };
    const unregisterRoomGameState = this.online
      ? onRoomGameState(onOnlineGameState)
      : () => undefined;
    const unregisterNetworkStatus = this.online
      ? onNetworkStatus((connected) => {
          if (!connected) {
            liveShotInProgress = false;
            onlineConnectionLost = true;
            onlineShotSubmitted = true;
            setOnlineNotice(
              "서버 연결이 끊겼습니다. 동기화 전까지 조작할 수 없습니다."
            );
          }
        })
      : () => undefined;
    if (this.online) {
      const initialState = this.gameStartState;
      if (initialState) {
        if (typeof initialState.serverTime === "number") {
          onOnlineGameState({
            ...initialState,
            state: initialState.simulationInProgress ? "moving" : "wait_move",
            roomCode: initialState.roomCode,
            mapId: initialState.mapId,
            matchId: initialState.matchId,
            stateRevision: initialState.stateRevision,
            snapshotSequence: initialState.snapshotSequence,
            serverTime: initialState.serverTime,
            currentTurn: initialState.currentTurn,
            simulationInProgress: Boolean(initialState.simulationInProgress),
            succeeded: true,
          });
        } else {
          onlineSnapshots.push({
            receivedAt: performance.now() - onlineInterpolationDelay,
            state: {
              ...initialState,
              state: "wait_move",
              serverTime: Date.now(),
              simulationInProgress: false,
              succeeded: true,
            },
          });
        }
        const latest = getLatestRoomGameState(initialState.roomCode, initialState.matchId);
        if (latest) {
          onOnlineGameState(latest);
        }
      }
      this.events.on("update", onSceneUpdate);
    }
    bootstrappingFeedback = false;

    const unregisterRoomClosed = this.online
      ? onRoomClosed((code) => {
          if (code !== this.gameStartState?.roomCode || leavingOnlineGame) {
            return;
          }
          leavingOnlineGame = true;
          window.alert("방이 종료되어 시작 화면으로 이동합니다.");
          this.scene.start("Start");
        })
      : () => undefined;
    this.events.once("shutdown", unregisterRoomClosed);
    this.events.once("destroy", unregisterRoomClosed);
    const restartOnlineMatch = (gameState: GameStartState) => {
      if (
        leavingOnlineGame ||
        !this.gameStartState ||
        gameState.roomCode !== this.gameStartState.roomCode ||
        gameState.matchId === this.gameStartState.matchId
      ) {
        return;
      }
      console.info(`[room] synchronized rematch received: ${gameState.matchId}`);
      this.scene.restart({
        online: true,
        playerId: this.onlinePlayerId,
        gameState,
        startImmediately: true,
      });
    };
    const unregisterRoomGameStarted = this.online
      ? onRoomGameStarted(restartOnlineMatch)
      : () => undefined;
    const unregisterRoomResumed = this.online
      ? onRoomResumed(({ gameState }) => {
          if (gameState) {
            restartOnlineMatch(gameState);
          }
        }, false)
      : () => undefined;
    const cleanupOnlineSync = () => {
      unregisterRoomGameState();
      unregisterNetworkStatus();
      unregisterRoomGameStarted();
      unregisterRoomResumed();
      this.events.off("update", onSceneUpdate);
      onlineSnapshots.length = 0;
      onlineShotSubmitted = true;
      onlineSimulationInProgress = false;
      draggedMarble = undefined;
    };
    this.events.once("shutdown", cleanupOnlineSync);
    this.events.once("destroy", cleanupOnlineSync);

    const boardY = (pointer: Phaser.Input.Pointer) => pointer.y - gameViewOffset;
    const onPointerDown = (pointer: Phaser.Input.Pointer) => {
      if (pointer.button === 2) {
        cancelAim();
        return;
      }
      if (pointer.button !== 0) return;
      if (
        (gameEnded && victoryHomeButton.getBounds().contains(pointer.x, boardY(pointer))) ||
        homePlate.getBounds().contains(pointer.x, pointer.y)
      ) {
        if (this.online) {
          if (leavingOnlineGame) {
            return;
          }
          const closesRoom =
            this.onlinePlayerId === this.gameStartState?.hostPlayerId || !onlineGameFinished;
          if (closesRoom && !window.confirm(
            "지금 나가면 방이 종료되고 모든 참가자가 시작 화면으로 이동합니다. 나가시겠습니까?"
          )) {
            return;
          }

          leavingOnlineGame = true;
          void leaveRoom()
            .then(() => {
              this.scene.start("Start");
            })
            .catch((error: unknown) => {
              console.error("[room] failed to leave online game:", error);
              leavingOnlineGame = false;
              window.alert(
                error instanceof Error ? error.message : "방에서 나가지 못했습니다. 다시 시도해 주세요."
              );
            });
          return;
        }
        this.scene.start("Start", {
          playerNames: this.playerNames,
          playerColors: this.playerColors,
        });
        return;
      }
      if (gameEnded) {
        if (restartButton.getBounds().contains(pointer.x, boardY(pointer))) {
          if (this.online) {
            const finishedMatch = this.gameStartState;
            if (!finishedMatch || this.onlinePlayerId !== finishedMatch.hostPlayerId) {
              setOnlineNotice("방장이 재경기를 시작하기를 기다리고 있습니다.");
              return;
            }
            if (rematchRequestPending) {
              return;
            }
            rematchRequestPending = true;
            rematchError.setText("");
            restartLabel.setText("재경기 요청 중...");
            restartButton.setFillStyle(loungeAction.disabled).disableInteractive();
            redrawRestart();
            setOnlineNotice("서버에 새 경기 시작을 요청하고 있습니다...");
            void requestRoomRematch(finishedMatch.matchId).catch((error: unknown) => {
              rematchRequestPending = false;
              restartLabel.setText("새 경기 시작");
              restartButton.setFillStyle(loungeAction.primary).setInteractive({ useHandCursor: true });
              redrawRestart();
              rematchError.setText(
                error instanceof Error ? error.message : "재경기를 시작하지 못했습니다."
              );
              console.error("[room] failed to request rematch:", error);
            });
            return;
          }
          this.scene.restart({
            startImmediately: true,
            playerNames: this.playerNames,
            playerColors: this.playerColors,
            mapId: this.mapId,
          });
        }
        return;
      }
      if (!started) {
        if (startButton.getBounds().contains(pointer.x, boardY(pointer))) {
          startGame();
        }
        return;
      }
      if (movementInProgress) {
        return;
      }
      if (
        this.online &&
        (onlineSimulationInProgress ||
          onlineConnectionLost ||
          onlineGameFinished ||
          onlineShotSubmitted)
      ) {
        return;
      }

      const activeTurn = this.online
        ? this.gameStartState?.currentTurn ?? -1
        : currentTurn;
      if (this.online && (activeTurn !== this.onlineMarbleId || this.onlineMarbleId < 0)) {
        return;
      }
      if (this.online && onlineShotSubmitted) {
        return;
      }
      const marble = marblePositions[activeTurn];
      if (
        !marble ||
        !marble.alive ||
        Math.hypot(pointer.x - marble.x, boardY(pointer) - marble.y) > MARBLE_SIZE / 2 + 8
      ) {
        return;
      }
      draggedMarble = { x: marble.x, y: marble.y };
      guideLine.setVisible(false);
      updateDragGuide(marble.x, marble.y, pointer.x, boardY(pointer));
      dragGuideLine.setVisible(true);
      dragGuideDirection.setVisible(true);
    };
    const onPointerMove = (pointer: Phaser.Input.Pointer) => {
      if (started && draggedMarble) {
        updateDragGuide(draggedMarble.x, draggedMarble.y, pointer.x, boardY(pointer));
      }
    };
    const onPointerUp = (pointer: Phaser.Input.Pointer) => {
      if (pointer.button !== 0 || !draggedMarble) {
        return;
      }

      const marble = draggedMarble;
      cancelAim();

      if (gameEnded) {
        return;
      }
      const dragX = pointer.x - marble.x;
      const dragY = boardY(pointer) - marble.y;
      if (Math.hypot(dragX, dragY) < 4) {
        return;
      }
      if (this.online) {
        const gameState = this.gameStartState;
        if (!gameState || onlineShotSubmitted) {
          return;
        }
        onlineShotSubmitted = true;
        setOnlineNotice("서버에서 구슬 움직임을 계산하고 있습니다...");
        void requestRoomShot({
          roomCode: gameState.roomCode,
          matchId: gameState.matchId,
          playerId: this.onlinePlayerId,
          marbleId: this.onlineMarbleId,
          currentTurn: gameState.currentTurn,
          stateRevision: gameState.stateRevision,
          targetX: marble.x - dragX,
          targetY: marble.y - dragY,
        })
          .then((response) => {
            console.info(
              `[physics] server simulation completed (match: ${gameState.matchId}, revision: ${response.stateRevision}, turn: ${response.currentTurn})`
            );
          })
          .catch((error: unknown) => {
            console.error("[physics] server shot request failed:", error);
            if (
              error instanceof RoomShotRejectedError &&
              !onlineSimulationInProgress &&
              !onlineConnectionLost
            ) {
              onlineShotSubmitted = false;
            }
            setOnlineNotice(
              onlineShotSubmitted
                ? "서버 상태 확인 전까지 조작이 잠겨 있습니다."
                : "서버가 요청을 거부했습니다. 현재 상태를 확인해 주세요."
            );
            window.alert(
              error instanceof Error ? error.message : "서버가 발사 요청을 처리하지 못했습니다."
            );
          });
        return;
      }
      system.moveMarble(marble.x - dragX, marble.y - dragY, {
        onLaunch: playShotSound,
        onImpact: playImpactSound,
      });
    };
    const cancelAim = () => {
      if (!draggedMarble) return;
      draggedMarble = undefined;
      dragGuideLine.clear().setVisible(false);
      dragGuideDirection.setVisible(false);
      showPower(false);
      powerRatio = 0;
      powerFill.setSize(0, 7);
      guideLine.setVisible(targetPocket !== -1);
    };
    const suppressContextMenu = (event: MouseEvent) => event.preventDefault();
    this.game.canvas.addEventListener("contextmenu", suppressContextMenu);
    document.addEventListener("fullscreenchange", cancelAim);
    this.input.keyboard?.on("keydown-ESC", cancelAim);
    this.input.on("pointerdown", onPointerDown);
    this.input.on("pointermove", onPointerMove);
    this.input.on("pointerup", onPointerUp);
    this.input.on("pointerupoutside", cancelAim);
    const clearDragState = () => {
      draggedMarble = undefined;
      dragGuideLine.setVisible(false);
      dragGuideDirection.setVisible(false);
      powerPanel.setVisible(false);
      guideLine.setVisible(false);
      this.input.keyboard?.off("keydown-ESC", cancelAim);
      document.removeEventListener("fullscreenchange", cancelAim);
      this.game.canvas.removeEventListener("contextmenu", suppressContextMenu);
      this.input.off("pointerdown", onPointerDown);
      this.input.off("pointermove", onPointerMove);
      this.input.off("pointerup", onPointerUp);
      this.input.off("pointerupoutside", cancelAim);
    };
    this.events.once("shutdown", clearDragState);
    this.events.once("destroy", clearDragState);
    this.input.keyboard?.once("keydown-ENTER", startGame);
    this.input.keyboard?.once("keydown-SPACE", startGame);
  }
}
