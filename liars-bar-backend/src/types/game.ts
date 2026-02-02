export type CardType = 'King' | 'Queen' | 'Ace' | 'Joker';

export interface Card {
  id: string;
  type: CardType;
  isFaceUp: boolean;
}

export interface Player {
  userId: string;
  nickname: string;
  isReady: boolean;
  isAlive: boolean;
  cards: Card[];
  position: number;
}

export interface GameState {
  currentRound: number;
  currentPlayerIndex: number;
  trueCardType: CardType;
  playedCards: Card[];
  playedCounts: Record<string, number>;
  turnPhase: 'play' | 'challenge' | 'punish';
  pendingPunishmentUserId: string | null;
  bullets: number[];
  currentBulletPosition: number;
}

export interface Room {
  id: string;
  hostId: string;
  players: Player[];
  maxPlayers: number;
  status: 'waiting' | 'playing' | 'finished';
  gameState?: GameState;
  createdAt: Date;
}

export interface Deck {
  cards: Card[];
  shuffle: () => void;
  deal: (count: number) => Card[];
}
