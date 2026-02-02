import type { Room } from '../types/game';

export class RoomManager {
  private rooms: Map<string, Room> = new Map();

  createRoom(hostId: string, nickname: string, settings: { maxPlayers?: number }): Room {
    const roomId = this.generateRoomCode();
    const room: Room = {
      id: roomId,
      hostId,
      players: [
        {
          userId: hostId,
          nickname,
          isReady: false,
          isAlive: true,
          cards: [],
          position: 0,
        },
      ],
      maxPlayers: settings.maxPlayers ?? 4,
      status: 'waiting',
      createdAt: new Date(),
    };

    this.rooms.set(roomId, room);
    return room;
  }

  joinRoom(roomId: string, userId: string, nickname: string): Room {
    const room = this.rooms.get(roomId);

    if (!room) {
      throw new Error('房间不存在');
    }

    if (room.status !== 'waiting') {
      throw new Error('游戏已开始');
    }

    if (room.players.length >= room.maxPlayers) {
      throw new Error('房间已满');
    }

    room.players.push({
      userId,
      nickname,
      isReady: false,
      isAlive: true,
      cards: [],
      position: room.players.length,
    });

    return room;
  }

  getRoomByPlayerId(userId: string): Room | undefined {
    for (const room of this.rooms.values()) {
      if (room.players.some((player) => player.userId === userId)) {
        return room;
      }
    }
    return undefined;
  }

  removePlayer(userId: string): { room?: Room; roomDeleted: boolean } {
    const room = this.getRoomByPlayerId(userId);
    if (!room) {
      return { room: undefined, roomDeleted: false };
    }

    room.players = room.players.filter((player) => player.userId !== userId);

    if (room.players.length === 0) {
      this.rooms.delete(room.id);
      return { room, roomDeleted: true };
    }

    if (room.hostId === userId) {
      room.hostId = room.players[0].userId;
    }

    return { room, roomDeleted: false };
  }

  handleDisconnect(userId: string, io: { to: (roomId: string) => { emit: (event: string, payload: unknown) => void } }) {
    const { room, roomDeleted } = this.removePlayer(userId);
    if (!room || roomDeleted) {
      return;
    }

    io.to(room.id).emit('player-left', { playerId: userId });
  }

  private generateRoomCode(): string {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }
}
