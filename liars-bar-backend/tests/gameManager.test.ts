import { describe, expect, it } from 'vitest';

import { GameManager } from '../src/modules/game/gameManager';
import { RoomManager } from '../src/modules/room/roomManager';

const setupRoom = () => {
  const roomManager = new RoomManager();
  const room = roomManager.createRoom('host-id', 'Host', { maxPlayers: 4 });
  roomManager.joinRoom(room.id, 'p2', 'Player2');
  return room;
};

describe('GameManager roulette', () => {
  it('consumes one chamber per punishment', () => {
    const gameManager = new GameManager();
    const room = setupRoom();
    room.gameState = gameManager.startGame(room);
    room.status = 'playing';

    const targetPlayer = room.players[0];
    room.gameState.turnPhase = 'punish';
    room.gameState.pendingPunishmentUserId = targetPlayer.userId;

    const rouletteState = room.gameState.rouletteStates?.[targetPlayer.userId];
    if (!rouletteState) {
      throw new Error('roulette state missing');
    }
    rouletteState.bullets = [];

    const before = rouletteState.remainingChambers.length;
    gameManager.pullTrigger(room, targetPlayer.userId);

    expect(rouletteState.remainingChambers.length).toBe(before - 1);
    expect(room.gameState.bulletsFired).toBe(1);
  });

  it('refills chambers after six punishments', () => {
    const gameManager = new GameManager();
    const room = setupRoom();
    room.gameState = gameManager.startGame(room);
    room.status = 'playing';

    const targetPlayer = room.players[0];
    const rouletteState = room.gameState.rouletteStates?.[targetPlayer.userId];
    if (!rouletteState) {
      throw new Error('roulette state missing');
    }
    rouletteState.bullets = [];

    for (let i = 0; i < 6; i += 1) {
      room.gameState.turnPhase = 'punish';
      room.gameState.pendingPunishmentUserId = targetPlayer.userId;
      gameManager.pullTrigger(room, targetPlayer.userId);
    }

    expect(rouletteState.remainingChambers.length).toBe(0);

    room.gameState.turnPhase = 'punish';
    room.gameState.pendingPunishmentUserId = targetPlayer.userId;
    gameManager.pullTrigger(room, targetPlayer.userId);

    expect(rouletteState.remainingChambers.length).toBe(5);
  });
});
