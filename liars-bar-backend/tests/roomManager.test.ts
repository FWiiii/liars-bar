import { describe, expect, it } from 'vitest';

import { RoomManager } from '../src/modules/room/roomManager';

const createRoomManager = () => new RoomManager();

describe('RoomManager', () => {
  it('creates a room and assigns host as first player', () => {
    const roomManager = createRoomManager();
    const room = roomManager.createRoom('host-id', 'Host', { maxPlayers: 4 });

    expect(room.hostId).toBe('host-id');
    expect(room.players).toHaveLength(1);
    expect(room.players[0].nickname).toBe('Host');
  });

  it('reassigns host when the host leaves', () => {
    const roomManager = createRoomManager();
    const room = roomManager.createRoom('host-id', 'Host', { maxPlayers: 4 });
    roomManager.joinRoom(room.id, 'p2', 'Player2');

    const result = roomManager.removePlayer('host-id');

    expect(result.roomDeleted).toBe(false);
    expect(result.room?.hostId).toBe('p2');
    expect(result.room?.players).toHaveLength(1);
  });
});
