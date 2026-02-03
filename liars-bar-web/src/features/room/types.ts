import type { Card, GameState } from '../game/types';

export interface User {
  id: string;
  nickname: string;
  avatar?: string;
  isOnline: boolean;
}

export interface Player {
  userId: string;
  nickname: string;
  isReady: boolean;
  isAlive: boolean;
  cards: Card[];
  position: number;
}

export interface Room {
  id: string;
  hostId: string;
  players: Player[];
  maxPlayers: number;
  status: 'waiting' | 'playing' | 'finished';
  gameState?: GameState;
  createdAt: Date | string;
}
