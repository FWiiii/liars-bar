import { v4 as uuidv4 } from 'uuid';

import type { Card, CardType, Deck, GameState, Room } from '../types/game';

export class GameManager {
  startGame(room: Room): GameState {
    const deck = this.createAndShuffleDeck();
    const cardsPerPlayer = Math.floor(deck.cards.length / room.players.length);

    room.players.forEach((player) => {
      player.cards = deck.deal(cardsPerPlayer);
    });

    const gameState: GameState = {
      currentRound: 1,
      currentPlayerIndex: 0,
      trueCardType: this.pickTrueCardType(),
      playedCards: [],
      playedCounts: {},
      turnPhase: 'play',
      pendingPunishmentUserId: null,
      bullets: this.generateBulletPositions(),
      currentBulletPosition: 0,
    };

    return gameState;
  }

  playCards(room: Room, userId: string, cardIds: string[]): void {
    const player = room.players.find((p) => p.userId === userId);
    const gameState = room.gameState;

    if (!player || !gameState) {
      return;
    }

    if (gameState.turnPhase !== 'play') {
      throw new Error('当前不能出牌');
    }

    if (room.players[gameState.currentPlayerIndex].userId !== userId) {
      throw new Error('不是你的回合');
    }

    if (cardIds.length === 0) {
      throw new Error('请选择要出的牌');
    }

    if (cardIds.length > 3) {
      throw new Error('每次最多出3张牌');
    }

    const hasAllCards = cardIds.every((id) => player.cards.some((card) => card.id === id));
    if (!hasAllCards) {
      throw new Error('出牌包含无效卡牌');
    }

    const playedCards = player.cards.filter((card) => cardIds.includes(card.id));
    player.cards = player.cards.filter((card) => !cardIds.includes(card.id));
    gameState.playedCards = playedCards;
    gameState.playedCounts[player.userId] = (gameState.playedCounts[player.userId] ?? 0) + playedCards.length;
    gameState.turnPhase = 'challenge';
  }

  acceptCards(room: Room, userId: string): void {
    const gameState = room.gameState;
    if (!gameState) {
      throw new Error('游戏未开始');
    }

    if (gameState.turnPhase !== 'challenge') {
      throw new Error('当前不能接受出牌');
    }

    const currentPlayerId = room.players[gameState.currentPlayerIndex].userId;
    if (currentPlayerId === userId) {
      throw new Error('不能接受自己的出牌');
    }

    const nextPlayerId = room.players[this.getNextAlivePlayerIndex(room, gameState.currentPlayerIndex)]?.userId;
    if (nextPlayerId && nextPlayerId !== userId) {
      throw new Error('只有下家可以操作');
    }

    if (gameState.playedCards.length === 0) {
      throw new Error('没有可接受的出牌');
    }

    gameState.playedCards = [];
    this.advanceTurn(room, { nextPhase: 'play', resetPlayedCounts: false });
  }

  handleChallenge(room: Room, challengerId: string) {
    const gameState = room.gameState;
    if (!gameState) {
      throw new Error('游戏未开始');
    }

    if (gameState.turnPhase !== 'challenge') {
      throw new Error('当前不能质疑');
    }

    const currentPlayer = room.players[gameState.currentPlayerIndex];
    const challenger = room.players.find((p) => p.userId === challengerId);

    if (!challenger) {
      throw new Error('无效的质疑');
    }

    if (currentPlayer.userId === challengerId) {
      throw new Error('不能质疑自己');
    }

    const nextPlayerId = room.players[this.getNextAlivePlayerIndex(room, gameState.currentPlayerIndex)]?.userId;
    if (nextPlayerId && nextPlayerId !== challengerId) {
      throw new Error('只有下家可以质疑');
    }

    if (gameState.playedCards.length === 0) {
      throw new Error('没有可质疑的出牌');
    }

    const playedCards = [...gameState.playedCards];
    const declaredType = gameState.trueCardType;
    const wasLying = playedCards.some((card) => card.type !== declaredType && card.type !== 'Joker');

    const loser = wasLying ? currentPlayer : challenger;

    gameState.playedCards = [];
    gameState.turnPhase = 'punish';
    gameState.pendingPunishmentUserId = loser.userId;

    return {
      winner: wasLying ? challenger : currentPlayer,
      loser,
      wasLying,
      revealedCards: playedCards,
    };
  }

  pullTrigger(room: Room, userId: string) {
    const gameState = room.gameState;
    if (!gameState) {
      throw new Error('游戏未开始');
    }

    if (gameState.turnPhase !== 'punish') {
      throw new Error('当前不能扣动扳机');
    }

    if (gameState.pendingPunishmentUserId !== userId) {
      throw new Error('不是你的惩罚回合');
    }

    const player = room.players.find((p) => p.userId === userId);
    if (!player) {
      throw new Error('玩家不存在');
    }

    const bullets = this.generateBulletPositions();
    const position = Math.floor(Math.random() * 6);
    gameState.bullets = bullets;
    gameState.currentBulletPosition = position;
    const fired = bullets.includes(position);
    if (fired) {
      player.isAlive = false;
      player.cards = [];
    }
    gameState.pendingPunishmentUserId = null;
    gameState.playedCounts = {};

    const alivePlayers = room.players.filter((p) => p.isAlive);
    const gameOver = alivePlayers.length <= 1;
    if (gameOver) {
      room.status = 'finished';
      gameState.turnPhase = 'play';
    } else {
      this.advanceTurn(room, { nextPhase: 'play', resetPlayedCounts: false });
    }

    return {
      fired,
      eliminated: fired,
      playerId: userId,
      gameOver,
      winner: gameOver ? alivePlayers[0] ?? null : null,
    };
  }

  private advanceTurn(room: Room, options: { nextPhase: 'play' | 'challenge'; resetPlayedCounts: boolean }): void {
    const gameState = room.gameState;
    if (!gameState) {
      return;
    }

    const previousIndex = gameState.currentPlayerIndex;
    const nextIndex = this.getNextAlivePlayerIndex(room, previousIndex);

    gameState.currentPlayerIndex = nextIndex;
    gameState.turnPhase = options.nextPhase;
    gameState.pendingPunishmentUserId = null;

    if (nextIndex <= previousIndex) {
      gameState.currentRound += 1;
    }

    this.skipPlayersWithoutCards(room);
    if (options.resetPlayedCounts) {
      gameState.playedCounts = {};
    }
  }

  private getNextAlivePlayerIndex(room: Room, startIndex: number): number {
    const totalPlayers = room.players.length;
    if (totalPlayers === 0) {
      return 0;
    }

    let index = startIndex;
    for (let i = 0; i < totalPlayers; i += 1) {
      index = (index + 1) % totalPlayers;
      if (room.players[index].isAlive) {
        return index;
      }
    }

    return startIndex;
  }

  private skipPlayersWithoutCards(room: Room): void {
    const gameState = room.gameState;
    if (!gameState) {
      return;
    }

    const totalPlayers = room.players.length;
    if (totalPlayers === 0) {
      return;
    }

    let attempts = 0;
    while (attempts < totalPlayers && room.players[gameState.currentPlayerIndex].cards.length === 0) {
      const previousIndex = gameState.currentPlayerIndex;
      const nextIndex = this.getNextAlivePlayerIndex(room, previousIndex);
      if (nextIndex === previousIndex) {
        break;
      }
      gameState.currentPlayerIndex = nextIndex;
      if (nextIndex <= previousIndex) {
        gameState.currentRound += 1;
      }
      attempts += 1;
    }
  }

  private pickTrueCardType(): CardType {
    const types: CardType[] = ['King', 'Queen', 'Ace'];
    return types[Math.floor(Math.random() * types.length)];
  }

  private createAndShuffleDeck(): Deck {
    const cards: Card[] = [];
    const types: CardType[] = ['King', 'Queen', 'Ace'];

    types.forEach((type) => {
      for (let i = 0; i < 6; i += 1) {
        cards.push({
          id: uuidv4(),
          type,
          isFaceUp: false,
        });
      }
    });

    for (let i = 0; i < 2; i += 1) {
      cards.push({
        id: uuidv4(),
        type: 'Joker',
        isFaceUp: false,
      });
    }

    return {
      cards: this.shuffleArray(cards),
      shuffle: () => {
        cards.splice(0, cards.length, ...this.shuffleArray(cards));
      },
      deal: (count: number) => cards.splice(0, count),
    };
  }

  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  private generateBulletPositions(): number[] {
    const positions = [0, 1, 2, 3, 4, 5];
    const bulletCount = Math.random() > 0.5 ? 2 : 1;
    const bullets: number[] = [];

    for (let i = 0; i < bulletCount; i += 1) {
      const index = Math.floor(Math.random() * positions.length);
      bullets.push(positions.splice(index, 1)[0]);
    }

    return bullets.sort((a, b) => a - b);
  }
}
