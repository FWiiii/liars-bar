export type CardType = 'King' | 'Queen' | 'Ace' | 'Joker';

export interface Card {
  id: string;
  type: CardType;
  isFaceUp: boolean;
}

export interface GameState {
  currentRound: number;
  currentPlayerIndex: number;
  trueCardType: CardType;
  playedCards: Card[];
  playedCounts: Record<string, number>;
  turnPhase: 'play' | 'challenge' | 'punish';
  pendingPunishmentUserId: string | null;
  bulletTotal: number;
  bulletsFired: number;
  bullets: number[];
  currentBulletPosition: number;
  rouletteStates?: Record<string, RouletteState>;
}

export interface RouletteState {
  bullets: number[];
  bulletTotal: number;
  shotsFired: number;
  remainingChambers: number[];
}

export interface Deck {
  cards: Card[];
  shuffle: () => void;
  deal: (count: number) => Card[];
}
