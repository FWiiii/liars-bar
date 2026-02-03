import { create } from 'zustand';

import type { Card, GameState } from '../features/game/types';
import type { Room, User } from '../features/room/types';

interface GameStore {
  room: Room | null;
  gameState: GameState | null;
  currentUser: User | null;
  hand: Card[];
  rouletteOutcome: 'blank' | 'fired' | null;

  setRoom: (room: Room) => void;
  updateGameState: (state: GameState) => void;
  setCurrentUser: (user: User) => void;
  setHand: (cards: Card[]) => void;
  setRouletteOutcome: (outcome: 'blank' | 'fired' | null) => void;
  addPlayer: (player: Room['players'][number]) => void;
  removePlayer: (playerId: string) => void;
  clearRoom: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  room: null,
  gameState: null,
  currentUser: null,
  hand: [],
  rouletteOutcome: null,

  setRoom: (room) => set({ room }),
  updateGameState: (state) => set({ gameState: state }),
  setCurrentUser: (user) => set({ currentUser: user }),
  setHand: (cards) => set({ hand: cards }),
  setRouletteOutcome: (outcome) => set({ rouletteOutcome: outcome }),
  addPlayer: (player) =>
    set((state) => {
      if (!state.room) {
        return state;
      }

      const exists = state.room.players.some((existing) => existing.userId === player.userId);
      if (exists) {
        return state;
      }

      return {
        ...state,
        room: {
          ...state.room,
          players: [...state.room.players, player],
        },
      };
    }),
  removePlayer: (playerId) =>
    set((state) => {
      if (!state.room) {
        return state;
      }

      return {
        ...state,
        room: {
          ...state.room,
          players: state.room.players.filter((player) => player.userId !== playerId),
        },
      };
    }),
  clearRoom: () => set({ room: null, gameState: null, hand: [], rouletteOutcome: null }),
}));
