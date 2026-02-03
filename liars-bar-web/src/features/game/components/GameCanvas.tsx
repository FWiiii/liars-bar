import Phaser from 'phaser';
import { useEffect, useMemo, useRef } from 'react';

import type { Card, GameState } from '../types';
import type { Player, Room } from '../../room/types';

interface GameCanvasProps {
  room: Room | null;
  gameState: GameState | null;
  hand: Card[];
  selectedCardIds: string[];
  canSelect: boolean;
  onToggleCard: (cardId: string) => void;
  canPunish: boolean;
  onGunClick: () => void;
  rouletteOutcome: 'blank' | 'fired' | null;
  currentUserId?: string;
}

interface RenderState {
  room: Room | null;
  gameState: GameState | null;
  hand: Card[];
  selectedCardIds: string[];
  canSelect: boolean;
  canPunish: boolean;
  rouletteOutcome: 'blank' | 'fired' | null;
  currentUserId?: string;
  onToggleCard: (cardId: string) => void;
  onGunClick: () => void;
}

interface PlayerNode {
  avatar: Phaser.GameObjects.Arc;
  inner: Phaser.GameObjects.Arc;
  ring: Phaser.GameObjects.Arc;
  ringTween?: Phaser.Tweens.Tween;
  plate: Phaser.GameObjects.Rectangle;
  nameText: Phaser.GameObjects.Text;
  countText: Phaser.GameObjects.Text;
  badgeRect?: Phaser.GameObjects.Rectangle;
  badgeText?: Phaser.GameObjects.Text;
}

const BASE_WIDTH = 1120;
const BASE_HEIGHT = 520;
const MIN_WIDTH = 360;
const MIN_HEIGHT = 300;
const HAND_ZONE_RATIO = 0.22;
const MIN_HAND_ZONE = 110;
const MAX_HAND_ZONE = 150;
const TABLE_TOP = 12;
const TABLE_BOTTOM_MARGIN = 14;
const CHAMBER_COUNT = 6;
const AVATAR_SIZE = 52;
const PLATE_GAP = 10;
const DEVICE_PIXEL_RATIO = typeof window !== 'undefined' ? Math.min(3, window.devicePixelRatio || 1) : 1;
const TEXT_RESOLUTION = typeof window !== 'undefined' ? Math.min(3, Math.max(2, window.devicePixelRatio || 1)) : 1;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const hashCode = (value: string) => {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
};

const colorFromId = (value: string) => {
  const hue = hashCode(value) % 360;
  return Phaser.Display.Color.HSLToColor(hue / 360, 0.6, 0.55).color;
};

const getOrderedPlayers = (players: Player[], currentUserId?: string) => {
  if (!players.length) {
    return [];
  }
  const sorted = [...players].sort((a, b) => a.position - b.position);
  if (!currentUserId) {
    return sorted;
  }
  const selfIndex = sorted.findIndex((player) => player.userId === currentUserId);
  if (selfIndex <= 0) {
    return sorted;
  }
  return [...sorted.slice(selfIndex), ...sorted.slice(0, selfIndex)];
};

const getSeatPositions = (count: number, width: number, height: number, handZoneHeight: number) => {
  const midX = width / 2;
  const midY = (height - handZoneHeight) / 2 - 6;
  const bottomY = height - handZoneHeight - 12;
  const topY = TABLE_TOP + 30;
  const leftX = 96;
  const rightX = width - 96;

  if (count === 2) {
    return [
      { x: midX, y: bottomY, angle: Math.PI / 2, side: 'bottom' as const },
      { x: midX, y: topY, angle: -Math.PI / 2, side: 'top' as const },
    ];
  }
  if (count === 3) {
    return [
      { x: midX, y: bottomY, angle: Math.PI / 2, side: 'bottom' as const },
      { x: leftX, y: midY, angle: Math.PI, side: 'left' as const },
      { x: rightX, y: midY, angle: 0, side: 'right' as const },
    ];
  }
  if (count === 4) {
    return [
      { x: midX, y: bottomY, angle: Math.PI / 2, side: 'bottom' as const },
      { x: leftX, y: midY, angle: Math.PI, side: 'left' as const },
      { x: midX, y: topY, angle: -Math.PI / 2, side: 'top' as const },
      { x: rightX, y: midY, angle: 0, side: 'right' as const },
    ];
  }

  const positions: { x: number; y: number; angle: number; side: 'bottom' | 'left' | 'right' | 'top' }[] = [];
  const radiusX = width * 0.3;
  const radiusY = height * 0.22;
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + Math.PI / 2;
    positions.push({
      x: midX + Math.cos(angle) * radiusX,
      y: midY + Math.sin(angle) * radiusY,
      angle,
      side: angle > 0 ? (Math.abs(Math.cos(angle)) > Math.abs(Math.sin(angle)) ? 'right' : 'bottom') : 'top',
    });
  }
  return positions;
};

class TableScene extends Phaser.Scene {
  private state: RenderState | null = null;
  private root?: Phaser.GameObjects.Container;
  private staticLayer?: Phaser.GameObjects.Container;
  private dynamicLayer?: Phaser.GameObjects.Container;
  private tableGraphics?: Phaser.GameObjects.Graphics;
  private glowGraphics?: Phaser.GameObjects.Graphics;
  private pileCards: Phaser.GameObjects.Rectangle[] = [];
  private dial?: Phaser.GameObjects.Container;
  private dialGraphics?: Phaser.GameObjects.Graphics;
  private dialPulseTween?: Phaser.Tweens.Tween;
  private outcomeText?: Phaser.GameObjects.Text;
  private bulletText?: Phaser.GameObjects.Text;
  private emptyText?: Phaser.GameObjects.Text;
  private waitingText?: Phaser.GameObjects.Text;
  private handLabel?: Phaser.GameObjects.Text;
  private handBg?: Phaser.GameObjects.Rectangle;
  private handCards = new Map<string, { rect: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }>();
  private playerNodes = new Map<string, PlayerNode>();
  private activeFlyingCards = new Set<Phaser.GameObjects.Rectangle>();
  private lastLayoutKey?: string;
  private lastPlayedCounts: Record<string, number> = {};
  private textResolution = TEXT_RESOLUTION;

  constructor() {
    super('table-scene');
  }

  setState(state: RenderState) {
    this.state = state;
    this.renderFrame();
  }

  create() {
    this.root = this.add.container(0, 0);
    this.staticLayer = this.add.container(0, 0);
    this.dynamicLayer = this.add.container(0, 0);
    this.root.add([this.staticLayer, this.dynamicLayer]);
    this.cameras.main.setRoundPixels(true);
    this.cameras.main.setZoom(1);
    this.scale.on('resize', () => this.renderFrame());
    this.renderFrame();
  }

  private createText(x: number, y: number, text: string, style: Phaser.Types.GameObjects.Text.TextStyle) {
    const textObject = this.add.text(x, y, text, style);
    textObject.setResolution(this.textResolution);
    textObject.setPadding(2, 2, 2, 2);
    return textObject;
  }

  private renderFrame() {
    if (!this.root || !this.state || !this.staticLayer || !this.dynamicLayer) {
      return;
    }

    const width = Math.max(MIN_WIDTH, Math.round(this.scale.width || BASE_WIDTH));
    const height = Math.max(MIN_HEIGHT, Math.round(this.scale.height || BASE_HEIGHT));
    const handZoneHeight = clamp(height * HAND_ZONE_RATIO, MIN_HAND_ZONE, MAX_HAND_ZONE);

    const { room, gameState, hand, selectedCardIds, canSelect, canPunish, rouletteOutcome, currentUserId } = this.state;

    const layoutKey = `${width}x${height}:${handZoneHeight}`;
    if (layoutKey !== this.lastLayoutKey) {
      if (!this.tableGraphics) {
        this.tableGraphics = this.add.graphics();
        this.staticLayer.add(this.tableGraphics);
      }
      this.tableGraphics.clear();
      this.tableGraphics.fillGradientStyle(0x0a1220, 0x0d1b2b, 0x0a1220, 0x09131f, 1);
      this.tableGraphics.fillRoundedRect(12, TABLE_TOP, width - 24, height - handZoneHeight - TABLE_BOTTOM_MARGIN, 32);
      this.tableGraphics.lineStyle(2, 0xf59e0b, 0.35);
      this.tableGraphics.strokeRoundedRect(12, TABLE_TOP, width - 24, height - handZoneHeight - TABLE_BOTTOM_MARGIN, 32);
      this.tableGraphics.lineStyle(1, 0x38bdf8, 0.2);
      this.tableGraphics.strokeRoundedRect(
        30,
        TABLE_TOP + 18,
        width - 60,
        height - handZoneHeight - TABLE_BOTTOM_MARGIN - 36,
        30,
      );

      if (!this.glowGraphics) {
        this.glowGraphics = this.add.graphics();
        this.staticLayer.add(this.glowGraphics);
      }
      this.glowGraphics.clear();
      this.glowGraphics.fillStyle(0x1f2a44, 0.75);
      this.glowGraphics.fillEllipse(
        width / 2,
        (height - handZoneHeight) / 2 + 8,
        Math.min(320, width * 0.34),
        Math.min(180, height * 0.35),
      );
      this.lastLayoutKey = layoutKey;
    }

    if (!room) {
      if (!this.emptyText) {
        this.emptyText = this.createText(width / 2, height / 2, '等待房间数据...', {
          fontFamily: 'Space Grotesk',
          fontSize: '16px',
          color: '#94a3b8',
        });
        this.emptyText.setOrigin(0.5, 0.5);
        this.dynamicLayer.add(this.emptyText);
      }
      this.emptyText.setPosition(width / 2, height / 2);
      this.emptyText.setVisible(true);
      if (this.waitingText) {
        this.waitingText.setVisible(false);
      }
      if (this.dial) {
        this.dial.setVisible(false);
      }
      if (this.dialPulseTween) {
        this.dialPulseTween.stop();
        this.dialPulseTween = undefined;
      }
      if (this.outcomeText) {
        this.outcomeText.setVisible(false);
      }
      if (this.bulletText) {
        this.bulletText.setVisible(false);
      }
      if (this.handBg) {
        this.handBg.setVisible(false);
      }
      if (this.handLabel) {
        this.handLabel.setVisible(false);
      }
      this.pileCards.forEach((card) => card.setVisible(false));
      this.handCards.forEach(({ rect, label }) => {
        rect.setVisible(false);
        label.setVisible(false);
      });
      this.playerNodes.forEach((node) => {
        node.avatar.setVisible(false);
        node.inner.setVisible(false);
        node.ring.setVisible(false);
        node.plate.setVisible(false);
        node.nameText.setVisible(false);
        node.countText.setVisible(false);
        node.badgeRect?.setVisible(false);
        node.badgeText?.setVisible(false);
      });
      return;
    }

    if (this.emptyText) {
      this.emptyText.setVisible(false);
    }

    const players = room.players ?? [];
    const orderedPlayers = getOrderedPlayers(players, currentUserId);
    const seatPositions = getSeatPositions(Math.max(orderedPlayers.length, 1), width, height, handZoneHeight);

    const seatMap = new Map<string, { x: number; y: number }>();
    orderedPlayers.forEach((player, index) => {
      const seat = seatPositions[index];
      if (seat) {
        seatMap.set(player.userId, { x: seat.x, y: seat.y });
      }
    });

    const playedTotal = Object.values(gameState?.playedCounts ?? {}).reduce((sum, count) => sum + count, 0);
    while (this.pileCards.length < 3) {
      const card = this.add.rectangle(0, 0, 76, 104, 0x0b1220, 0.8);
      card.setStrokeStyle(1, 0xf59e0b, 0.4);
      this.dynamicLayer.add(card);
      this.pileCards.push(card);
    }
    this.pileCards.forEach((card, index) => {
      const isVisible = index < Math.min(3, playedTotal);
      card.setVisible(isVisible);
      if (isVisible) {
        card.setPosition(width / 2 - 40 + index * 8, (height - handZoneHeight) / 2 + 8 - index * 6);
      }
    });

    const nextCounts = gameState?.playedCounts ?? {};
    Object.entries(nextCounts).forEach(([playerId, count]) => {
      const prevCount = this.lastPlayedCounts[playerId] ?? 0;
      const delta = count - prevCount;
      if (delta > 0) {
        const from = seatMap.get(playerId);
        if (from) {
          for (let i = 0; i < delta; i += 1) {
            const flyCard = this.add.rectangle(from.x, from.y, 40, 60, 0x0f172a, 0.9);
            flyCard.setStrokeStyle(1, 0xf59e0b, 0.6);
            this.dynamicLayer.add(flyCard);
            this.activeFlyingCards.add(flyCard);
            this.tweens.add({
              targets: flyCard,
              x: width / 2,
              y: (height - handZoneHeight) / 2 - 30,
              duration: 420,
              delay: i * 80,
              ease: 'Cubic.Out',
              onComplete: () => {
                this.activeFlyingCards.delete(flyCard);
                flyCard.destroy();
              },
            });
          }
        }
      }
    });
    this.lastPlayedCounts = { ...nextCounts };

    const rouletteX = width - 150;
    const rouletteY = (height - handZoneHeight) / 2 - 18;
    if (!this.dial) {
      this.dial = this.add.container(rouletteX, rouletteY);
      this.dialGraphics = this.add.graphics();
      this.dial.add(this.dialGraphics);
      this.dial.setSize(96, 96);
      this.dial.setInteractive(new Phaser.Geom.Circle(0, 0, 46), Phaser.Geom.Circle.Contains);
      this.dial.on('pointerdown', () => {
        if (this.state?.canPunish) {
          this.state.onGunClick();
        }
      });
      this.dynamicLayer.add(this.dial);
    }
    this.dial.setPosition(rouletteX, rouletteY);
    this.dial.setVisible(true);
    if (this.dialGraphics) {
      this.dialGraphics.clear();
      this.dialGraphics.fillStyle(0x0b1220, 0.9);
      this.dialGraphics.fillCircle(0, 0, 42);
      this.dialGraphics.lineStyle(2, canPunish ? 0xfbbf24 : 0x475569, canPunish ? 0.8 : 0.5);
      this.dialGraphics.strokeCircle(0, 0, 46);
      for (let i = 0; i < CHAMBER_COUNT; i += 1) {
        const angle = (Math.PI * 2 * i) / CHAMBER_COUNT - Math.PI / 2;
        const dx = Math.cos(angle) * 18;
        const dy = Math.sin(angle) * 18;
        const isBullet = i < (gameState?.bulletTotal ?? 0);
        const color = isBullet ? 0xdc2626 : 0x1f2937;
        this.dialGraphics.fillStyle(color, 0.9);
        this.dialGraphics.fillCircle(dx, dy, 5);
      }
    }
    if (this.dial.input) {
      this.dial.input.cursor = canPunish ? 'pointer' : 'default';
    }
    if (canPunish) {
      this.dial.setAlpha(1);
      this.dial.setScale(1.02);
      if (!this.dialPulseTween) {
        this.dialPulseTween = this.tweens.add({
          targets: this.dial,
          scale: 1.06,
          duration: 900,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.InOut',
        });
      }
    } else {
      this.dial.setAlpha(0.6);
      this.dial.setScale(1);
      if (this.dialPulseTween) {
        this.dialPulseTween.stop();
        this.dialPulseTween = undefined;
      }
    }

    if (rouletteOutcome) {
      if (!this.outcomeText) {
        this.outcomeText = this.createText(rouletteX + 60, rouletteY - 6, '', {
          fontFamily: 'Space Grotesk',
          fontSize: '14px',
          color: '#34d399',
          fontStyle: 'bold',
        });
        this.outcomeText.setOrigin(0, 0.5);
        this.dynamicLayer.add(this.outcomeText);
      }
      this.outcomeText.setText(rouletteOutcome === 'blank' ? '空包弹' : '实弹');
      this.outcomeText.setColor(rouletteOutcome === 'blank' ? '#34d399' : '#fb7185');
      this.outcomeText.setPosition(rouletteX + 60, rouletteY - 6);
      this.outcomeText.setVisible(true);
    } else if (this.outcomeText) {
      this.outcomeText.setVisible(false);
    }

    const bulletsFired = gameState?.bulletsFired ?? 0;
    const bulletsRemaining = Math.max(0, CHAMBER_COUNT - bulletsFired);
    const bulletInfo = `弹仓 ${CHAMBER_COUNT} / 实弹 ${gameState?.bulletTotal ?? 0} / 剩余 ${bulletsRemaining}`;
    if (!this.bulletText) {
      this.bulletText = this.createText(rouletteX - 80, rouletteY + 56, bulletInfo, {
        fontFamily: 'Space Grotesk',
        fontSize: '11px',
        color: '#cbd5f5',
      });
      this.bulletText.setOrigin(0, 0.5);
      this.dynamicLayer.add(this.bulletText);
    }
    this.bulletText.setText(bulletInfo);
    this.bulletText.setPosition(rouletteX - 80, rouletteY + 56);
    this.bulletText.setVisible(true);

    const currentPlayerId = gameState ? players[gameState.currentPlayerIndex]?.userId : null;
    const activePlayerIds = new Set(orderedPlayers.map((player) => player.userId));
    this.playerNodes.forEach((node, playerId) => {
      if (!activePlayerIds.has(playerId)) {
        node.avatar.destroy();
        node.inner.destroy();
        node.ring.destroy();
        node.ringTween?.stop();
        node.plate.destroy();
        node.nameText.destroy();
        node.countText.destroy();
        node.badgeRect?.destroy();
        node.badgeText?.destroy();
        this.playerNodes.delete(playerId);
      }
    });

    orderedPlayers.forEach((player, index) => {
      const position = seatPositions[index];
      if (!position) {
        return;
      }
      let node = this.playerNodes.get(player.userId);
      if (!node) {
        const avatar = this.add.circle(0, 0, AVATAR_SIZE / 2, 0xffffff, 1);
        avatar.setStrokeStyle(2, 0x0b1220, 0.8);
        const inner = this.add.circle(0, 0, AVATAR_SIZE / 2 - 8, 0x0b1220, 0.85);
        const ring = this.add.circle(0, 0, AVATAR_SIZE / 2 + 8, 0xfbbf24, 0.2);
        ring.setStrokeStyle(2, 0xfbbf24, 0.8);
        const plate = this.add.rectangle(0, 0, 120, 30, 0x0b1220, 0.85);
        plate.setStrokeStyle(1, 0xf59e0b, 0.35);
        const nameText = this.createText(0, 0, player.nickname, {
          fontFamily: 'Space Grotesk',
          fontSize: '13px',
          color: '#f8fafc',
          fontStyle: 'bold',
        });
        const countText = this.createText(0, 0, '', {
          fontFamily: 'Space Grotesk',
          fontSize: '11px',
          color: '#fbbf24',
        });
        nameText.setOrigin(0.5, 0.5);
        countText.setOrigin(0.5, 0.5);
        ring.setVisible(false);
        this.dynamicLayer.add([avatar, inner, ring, plate, nameText, countText]);
        node = { avatar, inner, ring, plate, nameText, countText };
        this.playerNodes.set(player.userId, node);
      }

      const isCurrent = player.userId === currentPlayerId;
      const color = colorFromId(player.userId);
      node.avatar.setPosition(position.x, position.y);
      node.avatar.setFillStyle(color, player.isAlive ? 1 : 0.35);
      node.avatar.setVisible(true);
      node.inner.setPosition(position.x, position.y);
      node.inner.setVisible(true);
      node.plate.setVisible(true);
      node.nameText.setVisible(true);
      node.countText.setVisible(true);

      if (isCurrent) {
        node.ring.setVisible(true);
        node.ring.setPosition(position.x, position.y);
        if (!node.ringTween) {
          node.ring.setScale(1);
          node.ring.setAlpha(0.2);
          node.ringTween = this.tweens.add({
            targets: node.ring,
            scale: 1.12,
            alpha: 0,
            duration: 1400,
            repeat: -1,
            ease: 'Sine.Out',
          });
        }
      } else {
        if (node.ringTween) {
          node.ringTween.stop();
          node.ringTween = undefined;
        }
        node.ring.setVisible(false);
      }

      const plateWidth = Math.max(108, player.nickname.length * 8 + 42);
      const plateHeight = 30;
      const minX = plateWidth / 2 + 12;
      const maxX = width - plateWidth / 2 - 12;
      const minY = TABLE_TOP + plateHeight / 2 + 12;
      const maxY = height - handZoneHeight - plateHeight / 2 - 12;
      const rawPlateX = position.x - (AVATAR_SIZE / 2 + plateWidth / 2 + PLATE_GAP);
      const rawPlateY = position.y;
      const plateX = clamp(rawPlateX, minX, maxX);
      const plateY = clamp(rawPlateY, minY, maxY);
      node.plate.setPosition(plateX, plateY);
      node.plate.setSize(plateWidth, plateHeight);
      node.nameText.setText(player.nickname);
      node.nameText.setPosition(plateX, plateY - 6);
      const count = gameState?.playedCounts[player.userId] ?? 0;
      node.countText.setText(`出牌 ${count}`);
      node.countText.setPosition(plateX, plateY + 7);

      const isHost = room.hostId === player.userId;
      const isSelf = currentUserId === player.userId;
      const badge = isHost ? 'HOST' : isSelf ? 'YOU' : null;
      if (badge) {
        if (!node.badgeRect) {
          node.badgeRect = this.add.rectangle(0, 0, 30, 14, 0xf59e0b, 0.9);
          node.badgeText = this.createText(0, 0, badge, {
            fontFamily: 'Space Grotesk',
            fontSize: '8px',
            color: '#0f172a',
            fontStyle: 'bold',
          });
          node.badgeText.setOrigin(0.5, 0.5);
          this.dynamicLayer.add([node.badgeRect, node.badgeText]);
        }
        node.badgeRect.setPosition(plateX + plateWidth / 2 - 22, plateY - 11);
        node.badgeText?.setText(badge);
        node.badgeText?.setPosition(plateX + plateWidth / 2 - 22, plateY - 11);
        node.badgeRect.setVisible(true);
        node.badgeText?.setVisible(true);
      } else if (node.badgeRect || node.badgeText) {
        node.badgeRect?.setVisible(false);
        node.badgeText?.setVisible(false);
      }
    });

    if (!this.handBg) {
      this.handBg = this.add.rectangle(0, 0, width - 40, handZoneHeight - 10, 0x0b1220, 0.85);
      this.handBg.setStrokeStyle(1, 0x334155, 0.5);
      this.dynamicLayer.add(this.handBg);
    }
    this.handBg.setPosition(width / 2, height - handZoneHeight / 2);
    this.handBg.setSize(width - 40, handZoneHeight - 10);
    this.handBg.setVisible(true);

    if (!this.handLabel) {
      this.handLabel = this.createText(40, height - handZoneHeight + 18, '你的手牌', {
        fontFamily: 'Space Grotesk',
        fontSize: '12px',
        color: '#94a3b8',
      });
      this.handLabel.setOrigin(0, 0);
      this.dynamicLayer.add(this.handLabel);
    }
    this.handLabel.setPosition(40, height - handZoneHeight + 18);
    this.handLabel.setVisible(true);

    const cardWidth = 70;
    const cardHeight = 98;
    const maxWidth = width - 100;
    const rawGap = 10;
    const totalWidth = hand.length * cardWidth + Math.max(hand.length - 1, 0) * rawGap;
    const gap =
      hand.length > 1
        ? Math.max(4, (Math.min(maxWidth, totalWidth) - hand.length * cardWidth) / (hand.length - 1))
        : 0;
    const finalWidth = hand.length * cardWidth + Math.max(hand.length - 1, 0) * gap;
    const startX = (width - finalWidth) / 2;

    const activeCardIds = new Set(hand.map((card) => card.id));
    this.handCards.forEach((node, cardId) => {
      if (!activeCardIds.has(cardId)) {
        node.rect.destroy();
        node.label.destroy();
        this.handCards.delete(cardId);
      }
    });

    hand.forEach((card, index) => {
      const isSelected = selectedCardIds.includes(card.id);
      const x = startX + index * (cardWidth + gap) + cardWidth / 2;
      const y = height - handZoneHeight + 26 + (isSelected ? -10 : 0);
      let node = this.handCards.get(card.id);
      if (!node) {
        const rect = this.add.rectangle(x, y + cardHeight / 2, cardWidth, cardHeight, 0x1f2937, 0.35);
        rect.setStrokeStyle(1, 0x475569, 0.7);
        const label = this.createText(x, y + cardHeight / 2 + 8, card.type, {
          fontFamily: 'Space Grotesk',
          fontSize: '11px',
          color: '#cbd5f5',
        });
        label.setOrigin(0.5, 0);
        rect.setInteractive({ useHandCursor: canSelect });
        rect.on('pointerdown', () => {
          if (this.state?.canSelect) {
            this.state.onToggleCard(card.id);
          }
        });
        this.dynamicLayer.add([rect, label]);
        node = { rect, label };
        this.handCards.set(card.id, node);
      }
      node.rect.setPosition(x, y + cardHeight / 2);
      node.rect.setSize(cardWidth, cardHeight);
      node.rect.setFillStyle(isSelected ? 0xf59e0b : 0x1f2937, isSelected ? 0.4 : 0.35);
      node.rect.setStrokeStyle(1, isSelected ? 0xfbbf24 : 0x475569, 0.7);
      node.rect.setAlpha(canSelect ? 1 : 0.6);
      node.rect.setInteractive({ useHandCursor: canSelect });
      node.label.setText(card.type);
      node.label.setPosition(x, y + cardHeight / 2 + 8);
      node.label.setColor(isSelected ? '#0f172a' : '#cbd5f5');
      node.rect.setVisible(true);
      node.label.setVisible(true);
    });

    if (!gameState) {
      if (!this.waitingText) {
        this.waitingText = this.createText(width / 2, (height - handZoneHeight) / 2 - 6, '等待房主开始游戏', {
          fontFamily: 'Fraunces',
          fontSize: '18px',
          color: '#e2e8f0',
        });
        this.waitingText.setOrigin(0.5, 0.5);
        this.dynamicLayer.add(this.waitingText);
      }
      this.waitingText.setPosition(width / 2, (height - handZoneHeight) / 2 - 6);
      this.waitingText.setVisible(true);
    } else if (this.waitingText) {
      this.waitingText.setVisible(false);
    }
  }

}

const GameCanvas = ({
  room,
  gameState,
  hand,
  selectedCardIds,
  canSelect,
  onToggleCard,
  canPunish,
  onGunClick,
  rouletteOutcome,
  currentUserId,
}: GameCanvasProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const sceneRef = useRef<TableScene | null>(null);

  const renderState = useMemo<RenderState>(
    () => ({
      room,
      gameState,
      hand,
      selectedCardIds,
      canSelect,
      canPunish,
      rouletteOutcome,
      currentUserId,
      onToggleCard,
      onGunClick,
    }),
    [
      room,
      gameState,
      hand,
      selectedCardIds,
      canSelect,
      canPunish,
      rouletteOutcome,
      currentUserId,
      onToggleCard,
      onGunClick,
    ],
  );

  useEffect(() => {
    const element = containerRef.current;
    if (!element || gameRef.current) {
      return undefined;
    }

    const scene = new TableScene();
    sceneRef.current = scene;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      backgroundColor: 'transparent',
      parent: element,
      width: Math.max(MIN_WIDTH, element.clientWidth || BASE_WIDTH),
      height: Math.max(MIN_HEIGHT, element.clientHeight || BASE_HEIGHT),
      resolution: DEVICE_PIXEL_RATIO,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        zoom: 1,
      },
      render: {
        antialias: true,
        antialiasGL: true,
        transparent: true,
        roundPixels: true,
        pixelArt: false,
        premultipliedAlpha: false,
        batchSize: 4096,
      },
      scene,
    });

    gameRef.current = game;

    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current || !gameRef.current) {
        return;
      }
      const nextWidth = Math.max(MIN_WIDTH, Math.round(containerRef.current.clientWidth));
      const nextHeight = Math.max(MIN_HEIGHT, Math.round(containerRef.current.clientHeight));
      gameRef.current.scale.resize(nextWidth, nextHeight);
    });

    resizeObserver.observe(element);

    return () => {
      resizeObserver.disconnect();
      game.destroy(true);
      gameRef.current = null;
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setState(renderState);
  }, [renderState]);

  return <div ref={containerRef} className="h-full w-full" />;
};

export default GameCanvas;
