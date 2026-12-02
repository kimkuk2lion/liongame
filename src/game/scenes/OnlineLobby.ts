import { Scene } from "phaser";
import { addAudioControl, addFullscreenControl } from "../pcControls";
import { playAudioCue } from "../matchAudio";
import { addMapPicker } from "../mapPicker";
import { DEFAULT_MAP_ID, isMapId } from "../maps";
import { preloadTableMaterials } from "../tableTheme";
import { GAME_HEIGHT, GAME_WIDTH } from "../../constants";
import { addButtonBevel, addLoungeBackdrop, addLoungeIcon, addSurface, marbleTexture, preloadLounge, surfaceTexture, loungeAction, loungeDisplayFont, loungeGold, loungeInputStyle, loungeIvory, loungeUiFont } from "../loungeTheme";
import {
  leaveRoom,
  onRoomClosed,
  onRoomGameStarted,
  onRoomUpdated,
  requestRoomStart,
  setRoomMap,
  setRoomReady,
  updateRoomProfile,
  type CreatedRoom,
  type GameStartState,
  type RoomPlayer,
} from "../../network/socket";
import {
  DEFAULT_PLAYER_NAMES,
  PLAYER_COLOR_OPTIONS,
} from "./Start";

type OnlineLobbyData = {
  room: CreatedRoom;
  playerId: string;
};

type PlayerSlot = {
  background: Phaser.GameObjects.Rectangle;
  marble: Phaser.GameObjects.Image;
  face: Phaser.GameObjects.Image;
  crown: Phaser.GameObjects.Image;
  check: Phaser.GameObjects.Image;
  editIcon: Phaser.GameObjects.Image;
  number: Phaser.GameObjects.Text;
  name: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Text;
  readyStatus: Phaser.GameObjects.Text;
  edit: Phaser.GameObjects.Text;
};

type ColorOption = {
  background: Phaser.GameObjects.Rectangle;
  marble: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
};

export class OnlineLobby extends Scene {
  private room!: CreatedRoom;
  private playerId = "";

  constructor() {
    super("OnlineLobby");
  }

  init(data: OnlineLobbyData) {
    this.room = data.room;
    this.playerId = data.playerId;
  }

  preload() {
    preloadLounge(this);
    preloadTableMaterials(this, "map-preview-materials");
  }

  create() {
    let transitioning = false;
    let leaving = false;
    let readyRequestPending = false;
    let startRequestPending = false;
    let actionNotice: { text: string; color: string } | undefined;
    const cleanupCallbacks: (() => void)[] = [];

    addLoungeBackdrop(this, 115, 114);
    addFullscreenControl(this);
    addAudioControl(this);
    const currentMap = () => isMapId(this.room.mapId) ? this.room.mapId : DEFAULT_MAP_ID;
    const mapPicker = addMapPicker(this, 360, 1247, currentMap, setRoomMap,
      () => this.room.host.playerId === this.playerId && this.room.status === "waiting" && !transitioning);
    addSurface(this, 360, 376, 592, 146, 0x141e29).setDepth(-1);

    this.add
      .text(GAME_WIDTH / 2, 216, "LION GAME", {
        color: loungeGold,
        fontSize: "57px",
        fontFamily: loungeDisplayFont,
        fontStyle: "bold",
        letterSpacing: 3,
      })
      .setOrigin(0.5)
      .setShadow(0, 4, "#090c12", 5, false, true);
    this.add
      .text(GAME_WIDTH / 2, 280, "멀티플레이 대기방", {
        color: loungeIvory,
        fontSize: "30px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
        padding: { top: 10, bottom: 10 },
      })
      .setOrigin(0.5);

    this.add
      .text(234, 336, "방 코드", {
        color: loungeGold,
        fontSize: "22px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5);
    const codeText = this.add
      .text(234, 393, this.room.code, {
        color: loungeIvory,
        fontSize: "48px",
        fontFamily: "Consolas, monospace",
        fontStyle: "bold",
        letterSpacing: 7,
      })
      .setOrigin(0.5);

    const copyButton = this.add
      .rectangle(394, 393, 52, 52, 0x2f5550)
      .setStrokeStyle(2, 0xc5a06a)
      .setInteractive({ useHandCursor: true });
    addButtonBevel(this, copyButton);
    addLoungeIcon(this, 394, 393, "copy", 24);
    const copyLabel = this.add
      .text(394, 335, "방 코드 복사", {
        color: loungeIvory,
        fontSize: "15px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5);
    const participantText = this.add
      .text(535, 393, "", {
        color: loungeGold,
        fontSize: "26px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5);
    const statusText = this.add
      .text(GAME_WIDTH / 2, 1060, "", {
        color: loungeIvory,
        fontSize: "17px",
        fontFamily: loungeUiFont,
        align: "center",
        wordWrap: { width: GAME_WIDTH - 100 },
      })
      .setOrigin(0.5)
      .setPosition(GAME_WIDTH / 2, 1020);

    const profileBlocker = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.72)
      .setDepth(20)
      .setInteractive()
      .setVisible(false);
    const profilePanel = addSurface(this, GAME_WIDTH / 2, GAME_HEIGHT / 2, 620, 720, 0x17212d)
      .setDepth(21)
      .setVisible(false);
    const profileTitle = this.add
      .text(GAME_WIDTH / 2, 350, "내 플레이어 정보", {
        color: loungeGold,
        fontSize: "30px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);
    const profileNameLabel = this.add
      .text(GAME_WIDTH / 2, 420, "닉네임 (최대 12자)", {
        color: loungeIvory,
        fontSize: "19px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);
    const profileColorLabel = this.add
      .text(GAME_WIDTH / 2, 530, "구슬 색상", {
        color: loungeIvory,
        fontSize: "19px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);
    const profileStatus = this.add
      .text(GAME_WIDTH / 2, 890, "", {
        color: "#ffb4a9",
        fontSize: "16px",
        fontFamily: loungeUiFont,
        align: "center",
        wordWrap: { width: 520 },
      })
      .setOrigin(0.5)
      .setDepth(22)
      .setVisible(false);
    const profileSaveButton = this.add
      .rectangle(GAME_WIDTH / 2 - 125, 960, 210, 58, 0x2f5550)
      .setStrokeStyle(2, 0xc5a06a)
      .setDepth(22)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);
    const profileSaveLabel = this.add
      .text(GAME_WIDTH / 2 - 125, 960, "저장", {
        color: loungeIvory,
        fontSize: "21px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setDepth(23)
      .setVisible(false);
    const profileCancelButton = this.add
      .rectangle(GAME_WIDTH / 2 + 125, 960, 210, 58, 0x222d39)
      .setStrokeStyle(2, 0x715a43)
      .setDepth(22)
      .setInteractive({ useHandCursor: true })
      .setVisible(false);
    const profileCancelLabel = this.add
      .text(GAME_WIDTH / 2 + 125, 960, "취소", {
        color: loungeIvory,
        fontSize: "21px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5)
      .setDepth(23)
      .setVisible(false);

    const profileNameInput = document.createElement("input");
    profileNameInput.type = "text";
    profileNameInput.maxLength = 24;
    profileNameInput.autocomplete = "off";
    profileNameInput.spellcheck = false;
    profileNameInput.placeholder = DEFAULT_PLAYER_NAMES[0];
    profileNameInput.setAttribute("aria-label", "플레이어 닉네임, 최대 12자");
    Object.assign(profileNameInput.style, {
      position: "fixed",
      zIndex: "11000",
      display: "none",
      boxSizing: "border-box",
      ...loungeInputStyle,
      font: `bold 22px ${loungeUiFont}`,
      textAlign: "center",
      outlineColor: "#e4c388",
    });
    document.body.appendChild(profileNameInput);
    const composing = new WeakSet<HTMLInputElement>();
    const normalizeProfileInput = () => {
      if (!composing.has(profileNameInput)) {
        profileNameInput.value = Array.from(profileNameInput.value).slice(0, 12).join("");
      }
    };
    const profileInputListener: EventListener = normalizeProfileInput;
    const compositionStartListener: EventListener = () => composing.add(profileNameInput);
    const compositionEndListener: EventListener = () => {
      composing.delete(profileNameInput);
      normalizeProfileInput();
    };
    const profileKeyDownListener: EventListener = (event) => event.stopPropagation();
    profileNameInput.addEventListener("input", profileInputListener);
    profileNameInput.addEventListener("compositionstart", compositionStartListener);
    profileNameInput.addEventListener("compositionend", compositionEndListener);
    profileNameInput.addEventListener("keydown", profileKeyDownListener);

    const slotPositions = [
      { x: 207, y: 600 },
      { x: 513, y: 600 },
      { x: 207, y: 864 },
      { x: 513, y: 864 },
    ];
    const slots: PlayerSlot[] = slotPositions.map(({ x, y }) => {
      const background = this.add
        .rectangle(x, y, 286, 240, 0x222d39).setAlpha(0.001);
      const face = addSurface(this, x, y, 286, 240, 0x182431);
      const marble = this.add.image(x, y - 30, marbleTexture(this, 0x535b68)).setDisplaySize(108, 108);
      const crown = addLoungeIcon(this, x + 106, y - 88, "crown", 24).setVisible(false);
      const check = addLoungeIcon(this, x - 57, y + 62, "check", 19, "#a4dbb2").setVisible(false);
      const editIcon = addLoungeIcon(this, x - 68, y + 92, "edit", 15).setVisible(false);
      const number = this.add
        .text(x - 111, y - 88, "", {
          color: loungeGold,
          fontSize: "16px",
          fontStyle: "bold",
          fontFamily: loungeUiFont,
        })
        .setOrigin(0, 0.5);
      const name = this.add
        .text(x, y + 29, "", {
          color: loungeIvory,
          fontSize: "21px",
          fontStyle: "bold",
          fontFamily: loungeUiFont,
        })
        .setOrigin(0.5);
      const badge = this.add
        .text(x + 42, y - 88, "", {
          color: loungeGold,
          fontSize: "15px",
          fontStyle: "bold",
          fontFamily: loungeUiFont,
          align: "center",
        })
        .setOrigin(0.5)
        .setPadding(5, 1);
      const readyStatus = this.add
        .text(x, y + 62, "", {
          color: "#b8bfcb",
          fontSize: "15px",
          fontStyle: "bold",
          fontFamily: loungeUiFont,
          align: "center",
        })
        .setOrigin(0.5)
        .setPadding(5, 1);
      const edit = this.add
        .text(x, y + 92, "이름 / 색상 변경", {
          color: loungeGold,
          fontSize: "13px",
          fontStyle: "bold",
          fontFamily: loungeUiFont,
          align: "center",
        })
        .setOrigin(0.5)
        .setVisible(false);
      return { background, face, marble, crown, check, editIcon, number, name, badge, readyStatus, edit };
    });

    const readyButton = this.add
      .rectangle(190, 1100, 250, 58, 0x2f5550)
      .setStrokeStyle(2, 0xc5a06a)
      .setInteractive({ useHandCursor: true });
    const redrawReady = addButtonBevel(this, readyButton);
    const readyLabel = this.add
      .text(190, 1100, "준비 완료", {
        color: loungeIvory,
        fontSize: "21px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5);
    const gameStartButton = this.add
      .rectangle(510, 1100, 250, 58, 0x2f5550)
      .setStrokeStyle(2, 0xc5a06a)
      .setInteractive({ useHandCursor: true });
    const redrawGameStartBevel = addButtonBevel(this, gameStartButton);
    const gameStartLabel = this.add
      .text(510, 1100, "게임 시작 확인", {
        color: loungeIvory,
        fontSize: "20px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5);

    const leaveButton = this.add
      .rectangle(GAME_WIDTH / 2, 1190, 250, 58, 0x17212b)
      .setStrokeStyle(2, 0xc5a06a)
      .setInteractive({ useHandCursor: true });
    addButtonBevel(this, leaveButton);
    addLoungeIcon(this, 264, 1190, "back", 21);
    const leaveLabel = this.add
      .text(375, 1190, "대기방 나가기", {
        color: loungeIvory,
        fontSize: "22px",
        fontStyle: "bold",
        fontFamily: loungeUiFont,
      })
      .setOrigin(0.5);

    const colorOptions: ColorOption[] = PLAYER_COLOR_OPTIONS.map((option, index) => {
      const column = index % 2;
      const row = Math.floor(index / 2);
      const x = GAME_WIDTH / 2 + (column === 0 ? -130 : 130);
      const y = 590 + row * 60;
      const background = this.add
        .rectangle(x, y, 230, 48, 0x222d39)
        .setStrokeStyle(2, 0x715a43)
        .setDepth(22)
        .setVisible(false);
      const marble = this.add
        .image(x - 82, y, marbleTexture(this, option.value))
        .setDisplaySize(33, 33)
        .setDepth(23)
        .setVisible(false);
      const label = this.add
        .text(x - 62, y, option.name, {
          color: loungeIvory,
          fontSize: "16px",
          fontStyle: "bold",
          fontFamily: loungeUiFont,
        })
        .setOrigin(0, 0.5)
        .setDepth(23)
        .setVisible(false);
      return { background, marble, label };
    });
    let selectedColor = 0;
    let savingProfile = false;

    const setProfileModalVisible = (visible: boolean) => {
      [
        profileBlocker,
        profilePanel,
        profileTitle,
        profileNameLabel,
        profileColorLabel,
        profileStatus,
        profileSaveButton,
        profileSaveLabel,
        profileCancelButton,
        profileCancelLabel,
        ...colorOptions.flatMap(({ background, marble, label }) => [background, marble, label]),
      ].forEach((object) => object.setVisible(visible));
      profileNameInput.style.display = visible ? "block" : "none";
      if (visible) {
        profileStatus.setText("");
        profileNameInput.focus();
      }
    };

    const refreshColorOptions = () => {
      const takenColors = new Set(
        this.room.players
          .filter((player) => player.playerId !== this.playerId)
          .map((player) => player.color)
      );
      colorOptions.forEach((option, index) => {
        const color = PLAYER_COLOR_OPTIONS[index].value;
        const available = !takenColors.has(color);
        const chosen = selectedColor === color;
        option.background
          .setFillStyle(chosen ? 0x35534e : 0x222d39)
          .setStrokeStyle(chosen ? 3 : 2, chosen ? 0xc5a06a : 0x715a43)
          .setAlpha(available ? 1 : 0.45);
        option.marble.setAlpha(available ? 1 : 0.45);
        option.label
          .setText(`${PLAYER_COLOR_OPTIONS[index].name}${available ? "" : " · 사용 중"}`)
          .setAlpha(available ? 1 : 0.45);
        if (available) {
          option.background.setInteractive({ useHandCursor: true });
        } else {
          option.background.disableInteractive();
        }
      });
    };

    const openProfileModal = () => {
      if (transitioning || leaving || savingProfile) {
        return;
      }
      const self = this.room.players.find((player) => player.playerId === this.playerId);
      if (!self) {
        statusText.setText("내 참가 정보를 확인할 수 없습니다.").setColor("#ffb4a9");
        return;
      }
      if (self.ready) {
        statusText
          .setText("플레이어 정보를 바꾸려면 먼저 준비를 취소해 주세요.")
          .setColor("#ffb4a9");
        return;
      }
      profileNameInput.value = self.name;
      selectedColor = self.color;
      refreshColorOptions();
      setProfileModalVisible(true);
    };

    const closeProfileModal = () => {
      if (!savingProfile) {
        setProfileModalVisible(false);
      }
    };

    colorOptions.forEach((option, index) => {
      option.background.on("pointerup", () => {
        if (savingProfile) {
          return;
        }
        selectedColor = PLAYER_COLOR_OPTIONS[index].value;
        playAudioCue("select");
        refreshColorOptions();
        profileStatus.setText("");
      });
    });
    profileCancelButton.on("pointerup", closeProfileModal);
    profileCancelLabel.setInteractive({ useHandCursor: true }).on("pointerup", closeProfileModal);

    const saveProfile = async () => {
      if (savingProfile || transitioning) {
        return;
      }
      savingProfile = true;
      profileSaveButton.disableInteractive();
      profileSaveLabel.setText("저장 중...");
      const self = this.room.players.find((player) => player.playerId === this.playerId);
      if (!self) {
        savingProfile = false;
        profileSaveButton.setInteractive({ useHandCursor: true });
        profileSaveLabel.setText("저장");
        profileStatus.setText("내 참가 정보를 확인할 수 없습니다.").setColor("#ffb4a9");
        return;
      }
      const enteredName = Array.from(profileNameInput.value.trim()).slice(0, 12).join("").trim();
      const name = enteredName || DEFAULT_PLAYER_NAMES[self.marbleId];
      try {
        const updatedRoom = await updateRoomProfile(name, selectedColor);
        renderRoom(updatedRoom);
        setProfileModalVisible(false);
      } catch (error) {
        console.error("[room] failed to update player profile:", error);
        profileStatus
          .setText(error instanceof Error ? error.message : "정보를 변경하지 못했습니다. 다시 시도해 주세요.")
          .setColor("#ffb4a9");
      } finally {
        savingProfile = false;
        profileSaveButton.setInteractive({ useHandCursor: true });
        profileSaveLabel.setText("저장");
        refreshColorOptions();
      }
    };
    profileSaveButton.on("pointerup", saveProfile);
    profileSaveLabel.setInteractive({ useHandCursor: true }).on("pointerup", saveProfile);

    const updateActionControls = () => {
      const self = this.room.players.find((player) => player.playerId === this.playerId);
      const isHost = this.room.host.playerId === this.playerId;
      const hasDisconnectedPlayer = this.room.players.some(
        (player) => player.connected === false
      );
      const allReady =
        this.room.players.length === this.room.maxParticipants &&
        this.room.players.every((player) => player.ready && player.connected !== false);

      readyLabel.setText(self?.ready ? "준비 취소" : "준비 완료");
      readyButton.setFillStyle(self?.ready ? 0x755236 : 0x2f5550);
      if (readyRequestPending || leaving || transitioning || !self) {
        readyButton.disableInteractive();
      } else {
        readyButton.setInteractive({ useHandCursor: true });
      }
      if (readyRequestPending || startRequestPending || leaving || transitioning) {
        leaveButton.disableInteractive();
      } else {
        leaveButton.setInteractive({ useHandCursor: true });
      }

      gameStartButton.setVisible(isHost);
      gameStartLabel.setVisible(isHost);
      const canRequestStart = isHost && allReady && !startRequestPending && !leaving && !transitioning;
      if (canRequestStart) {
        gameStartButton
          .setFillStyle(loungeAction.primary)
          .setStrokeStyle(2, 0xc5a06a)
          .setInteractive({ useHandCursor: true });
        gameStartLabel.setText("게임 시작");
      } else {
        gameStartButton
          .setFillStyle(loungeAction.disabled)
          .setStrokeStyle(2, 0x715a43)
          .disableInteractive();
        gameStartLabel.setText(startRequestPending ? "확인 중..." : "게임 시작");
      }

      redrawReady();
      redrawGameStartBevel();
      if (actionNotice) {
        statusText.setText(actionNotice.text).setColor(actionNotice.color);
      } else if (hasDisconnectedPlayer) {
        statusText
          .setText("연결이 끊긴 플레이어의 재접속을 기다리고 있습니다.")
          .setColor("#ffd27a");
      } else if (self?.ready && !isHost) {
        statusText.setText("준비 완료했습니다. 방장이 게임 시작을 진행할 때까지 기다려 주세요.").setColor("#b8e986");
      } else if (!isHost) {
        statusText.setText("방장이 게임을 시작하기를 기다리고 있습니다.").setColor(loungeIvory);
      } else if (this.room.players.length !== this.room.maxParticipants) {
        statusText.setText("4명의 플레이어가 참가할 때까지 기다려 주세요.").setColor(loungeIvory);
      } else if (!allReady) {
        const readyCount = this.room.players.filter((player) => player.ready).length;
        statusText
          .setText(`${readyCount} / ${this.room.maxParticipants}명 준비 완료 · 모두 준비하면 시작할 수 있습니다.`)
          .setColor(loungeIvory);
      } else {
        statusText
          .setText("모든 플레이어가 준비되었습니다. 방장이 게임을 시작할 수 있습니다.")
          .setColor("#b8e986");
      }
    };

    const renderRoom = (room: CreatedRoom) => {
      this.room = room;
      mapPicker.refresh();
      codeText.setText(room.code);
      participantText.setText(`${room.participantCount} / ${room.maxParticipants}명`);

      const playersBySlot = new Map<number, RoomPlayer>();
      room.players.forEach((player) => playersBySlot.set(player.marbleId, player));
      slots.forEach((slot, marbleId) => {
        const player = playersBySlot.get(marbleId);
        if (!player) {
          slot.background.setFillStyle(0x19222f).setStrokeStyle(2, 0x454c55);
          slot.face.setTexture(surfaceTexture(this, 286, 240, 0x141d29));
          slot.marble.setTexture(marbleTexture(this, 0x535b68)).setDisplaySize(108, 108);
          slot.crown.setVisible(false);
          slot.check.setVisible(false);
          slot.editIcon.setVisible(false);
          slot.number.setText(`${marbleId + 1}번 슬롯`);
          slot.name.setText("참가자 대기 중").setColor("#b8bfcb").setFontSize(18);
          slot.badge.setText("").setBackgroundColor("transparent");
          slot.readyStatus.setText("").setBackgroundColor("transparent");
          slot.edit.setVisible(false);
          return;
        }

        const isHost = player.playerId === room.host.playerId;
        const isSelf = player.playerId === this.playerId;
        slot.background
          .setFillStyle(isSelf ? 0x303039 : 0x222d39)
          .setStrokeStyle(2, isSelf ? 0xc5a06a : 0x715a43);
        const glass = marbleTexture(this, player.color);
        const changed = slot.marble.texture.key !== glass;
        slot.face.setTexture(surfaceTexture(this, 286, 240, isSelf ? 0x303039 : 0x1e2b39, isSelf ? 1 : 0));
        slot.marble.setTexture(glass).setDisplaySize(108, 108);
        if (changed) {
          this.tweens.killTweensOf(slot.marble);
          this.tweens.add({ targets: slot.marble.setAlpha(0.35), alpha: 1, duration: 200 });
        }
        slot.crown.setVisible(isHost);
        slot.check.setVisible(player.connected !== false && player.ready);
        slot.editIcon.setVisible(isSelf && !player.ready);
        slot.number.setText(`${player.marbleId + 1}번 슬롯`);
        slot.name.setText(player.name).setColor(loungeIvory).setFontSize(21);
        if (slot.name.width > 242) {
          slot.name.setFontSize(21 * 242 / slot.name.width);
        }
        slot.badge
          .setText([isHost ? "방장" : "", isSelf ? "나" : ""].filter(Boolean).join(" · "))
          .setBackgroundColor(isHost || isSelf ? "#423328" : "transparent");
        slot.readyStatus
          .setText(
            player.connected === false
              ? "재접속 대기"
              : player.ready
                ? "준비 완료"
                : "준비 대기"
          )
          .setColor(player.connected === false ? "#ffd27a" : player.ready ? "#a4dbb2" : "#b8bfcb")
          .setBackgroundColor(player.connected === false ? "#493426" : player.ready ? "#203d39" : "#151e28");
        slot.edit.setVisible(isSelf && !player.ready);
      });
      refreshColorOptions();
      updateActionControls();
    };

    slots.forEach((slot) => {
      slot.edit.setInteractive({ useHandCursor: true }).on("pointerup", openProfileModal);
    });

    const toggleReady = async () => {
      const self = this.room.players.find((player) => player.playerId === this.playerId);
      if (readyRequestPending || transitioning || leaving || !self) {
        return;
      }
      readyRequestPending = true;
      readyLabel.setText("처리 중...");
      updateActionControls();
      try {
        const room = await setRoomReady(!self.ready, currentMap());
        playAudioCue("ready");
        actionNotice = undefined;
        renderRoom(room);
      } catch (error) {
        console.error("[room] failed to change ready state:", error);
        actionNotice = {
          text: error instanceof Error ? error.message : "준비 상태를 변경하지 못했습니다. 다시 시도해 주세요.",
          color: "#ffb4a9",
        };
      } finally {
        readyRequestPending = false;
        updateActionControls();
      }
    };
    readyButton.on("pointerup", toggleReady);
    readyLabel.setInteractive({ useHandCursor: true }).on("pointerup", toggleReady);

    const checkGameStart = async () => {
      if (startRequestPending || transitioning || leaving) {
        return;
      }
      startRequestPending = true;
      updateActionControls();
      try {
        await requestRoomStart();
      } catch (error) {
        console.error("[room] game start eligibility rejected:", error);
        actionNotice = {
          text: error instanceof Error ? error.message : "게임 시작 조건을 확인하지 못했습니다.",
          color: "#ffb4a9",
        };
      } finally {
        startRequestPending = false;
        if (!transitioning) {
          updateActionControls();
        }
      }
    };
    gameStartButton.on("pointerup", checkGameStart);
    gameStartLabel.setInteractive({ useHandCursor: true }).on("pointerup", checkGameStart);

    const handleRoomUpdated = (room: CreatedRoom) => {
      if (room.code === this.room.code) {
        if (room.players.some((player) =>
          !this.room.players.some((existing) => existing.playerId === player.playerId))) {
          playAudioCue("join");
        }
        actionNotice = undefined;
        renderRoom(room);
      }
    };
    const handleRoomClosed = (code: string) => {
      if (code !== this.room.code || transitioning) {
        return;
      }
      transitioning = true;
      window.alert("방장이 나가 방이 종료되었습니다. 시작 화면으로 이동합니다.");
      this.scene.start("Start");
    };
    const handleGameStarted = (gameState: GameStartState) => {
      if (gameState.roomCode !== this.room.code || transitioning) {
        return;
      }
      transitioning = true;
      console.info("[room] synchronized game start received:", gameState.matchId);
      playAudioCue("start");
      this.scene.start("Game", {
        online: true,
        playerId: this.playerId,
        gameState,
        startImmediately: true,
      });
    };
    const layoutProfileInput = () => {
      const bounds = this.game.canvas.getBoundingClientRect();
      const scaleX = bounds.width / GAME_WIDTH;
      const scaleY = bounds.height / GAME_HEIGHT;
      profileNameInput.style.left = `${bounds.left + 160 * scaleX}px`;
      profileNameInput.style.top = `${bounds.top + 460 * scaleY}px`;
      profileNameInput.style.width = `${400 * scaleX}px`;
      profileNameInput.style.height = `${56 * scaleY}px`;
      profileNameInput.style.fontSize = `${Math.max(14, Math.min(22 * scaleY, 22))}px`;
    };
    const cleanup = () => {
      cleanupCallbacks.splice(0).forEach((unsubscribe) => unsubscribe());
      window.removeEventListener("resize", layoutProfileInput);
      window.removeEventListener("scroll", layoutProfileInput);
      this.scale.off("resize", layoutProfileInput);
      profileNameInput.removeEventListener("input", profileInputListener);
      profileNameInput.removeEventListener("compositionstart", compositionStartListener);
      profileNameInput.removeEventListener("compositionend", compositionEndListener);
      profileNameInput.removeEventListener("keydown", profileKeyDownListener);
      profileNameInput.remove();
    };
    cleanupCallbacks.push(
      onRoomUpdated(handleRoomUpdated),
      onRoomClosed(handleRoomClosed),
      onRoomGameStarted(handleGameStarted)
    );
    this.events.once("shutdown", cleanup);
    this.events.once("destroy", cleanup);
    this.scale.on("resize", layoutProfileInput);
    window.addEventListener("resize", layoutProfileInput);
    window.addEventListener("scroll", layoutProfileInput);
    layoutProfileInput();

    copyButton.on("pointerup", async () => {
      if (transitioning) {
        return;
      }
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(this.room.code);
        } else {
          const copyInput = document.createElement("textarea");
          copyInput.value = this.room.code;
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
        copyLabel.setText("복사 완료");
      } catch (error) {
        console.error("[room] failed to copy room code:", error);
        copyLabel.setText("복사 실패");
        statusText.setText("복사에 실패했습니다. 방 코드를 직접 복사해 주세요.").setColor("#ffb4a9");
      }
    });
    copyButton.on("pointerover", () => copyButton.setFillStyle(0x3f6b62));
    copyButton.on("pointerout", () => copyButton.setFillStyle(0x2f5550));

    const exitRoom = async () => {
      if (leaving || transitioning || readyRequestPending || startRequestPending) {
        return;
      }
      const isHost = this.room.host.playerId === this.playerId;
      if (
        isHost &&
        !window.confirm("방장이 나가면 방이 종료되고 모든 참가자가 시작 화면으로 이동합니다. 나가시겠습니까?")
      ) {
        return;
      }

      leaving = true;
      leaveButton.disableInteractive();
      leaveLabel.setText("나가는 중...");
      statusText.setText("방에서 나가는 중입니다.").setColor(loungeIvory);
      try {
        await leaveRoom();
        transitioning = true;
        this.scene.start("Start");
      } catch (error) {
        console.error("[room] failed to leave room:", error);
        leaving = false;
        leaveButton.setInteractive({ useHandCursor: true });
        leaveLabel.setText("대기방 나가기");
        statusText
          .setText(error instanceof Error ? error.message : "방에서 나가지 못했습니다. 다시 시도해 주세요.")
          .setColor("#ffb4a9");
      }
    };
    leaveButton.on("pointerup", exitRoom);
    leaveLabel.setInteractive({ useHandCursor: true }).on("pointerup", exitRoom);

    renderRoom(this.room);
  }
}
