import type { GameState } from '../game/types';
import type { Room } from '../room/types';

export const toPublicGameState = (room: Room): GameState | undefined => {
  if (!room.gameState) {
    return undefined;
  }

  return {
    ...room.gameState,
    playedCards: [],
    bullets: [],
    rouletteStates: undefined,
  };
};

export const toPublicRoom = (room: Room): Room => ({
  ...room,
  players: room.players.map((player) => ({ ...player, cards: [] })),
  gameState: toPublicGameState(room),
});
