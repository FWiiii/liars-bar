import type { Server, Socket } from 'socket.io';

import { GameManager } from '../game/gameManager';
import type { Room } from '../room/types';
import { RoomManager } from '../room/roomManager';
import { toPublicGameState, toPublicRoom } from '../shared/mappers';
import { ClientToServerEvent, ServerToClientEvent } from './events';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  CreateRoomPayload,
  JoinRoomPayload,
  PlayCardsPayload,
} from './types';

export const registerSocketHandlers = (
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  roomManager: RoomManager,
  gameManager: GameManager,
) => {
  const emitTurnChanged = (room: Room) => {
    const currentPlayer = room.players[room.gameState?.currentPlayerIndex ?? 0];
    io.to(room.id).emit(ServerToClientEvent.GAME_TURN, { currentPlayer });
  };

  const emitError = (socket: Socket<ClientToServerEvents, ServerToClientEvents>, message: string) => {
    socket.emit(ServerToClientEvent.SYSTEM_ERROR, { message });
  };

  io.on('connection', (socket) => {
    socket.on(ClientToServerEvent.ROOM_CREATE, ({ nickname, settings }: CreateRoomPayload) => {
      const room = roomManager.createRoom(socket.id, nickname, settings ?? {});
      socket.join(room.id);
      socket.emit(ServerToClientEvent.ROOM_CREATED, { roomId: room.id, room: toPublicRoom(room) });
    });

    socket.on(ClientToServerEvent.ROOM_JOIN, ({ roomId, nickname }: JoinRoomPayload) => {
      try {
        const room = roomManager.joinRoom(roomId, socket.id, nickname);
        socket.join(roomId);
        socket.emit(ServerToClientEvent.ROOM_JOINED, { room: toPublicRoom(room) });
        io.to(roomId).emit(ServerToClientEvent.ROOM_PLAYER_JOINED, {
          player: room.players.find((player) => player.userId === socket.id),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : '未知错误';
        emitError(socket, message);
      }
    });

    const handleLeaveRoom = () => {
      const { room, roomDeleted } = roomManager.removePlayer(socket.id);
      if (!room) {
        return;
      }

      socket.leave(room.id);

      if (roomDeleted) {
        return;
      }

      io.to(room.id).emit(ServerToClientEvent.ROOM_PLAYER_LEFT, { playerId: socket.id });
      io.to(room.id).emit(ServerToClientEvent.ROOM_UPDATED, { room: toPublicRoom(room) });
    };

    socket.on(ClientToServerEvent.ROOM_LEAVE, handleLeaveRoom);

    socket.on(ClientToServerEvent.GAME_START, () => {
      const room = roomManager.getRoomByPlayerId(socket.id);
      if (room && room.hostId === socket.id) {
        const gameState = gameManager.startGame(room);
        room.status = 'playing';
        room.gameState = gameState;
        io.to(room.id).emit(ServerToClientEvent.ROOM_UPDATED, { room: toPublicRoom(room) });
        io.to(room.id).emit(ServerToClientEvent.GAME_STARTED, { gameState: toPublicGameState(room) });
        emitTurnChanged(room);
        room.players.forEach((player) => {
          io.to(player.userId).emit(ServerToClientEvent.GAME_HAND, { cards: player.cards });
        });
      }
    });

    socket.on(ClientToServerEvent.GAME_RESTART, () => {
      const room = roomManager.getRoomByPlayerId(socket.id);
      if (!room || room.hostId !== socket.id || room.status !== 'finished') {
        return;
      }
      const gameState = gameManager.startGame(room);
      room.status = 'playing';
      room.gameState = gameState;
      io.to(room.id).emit(ServerToClientEvent.ROOM_UPDATED, { room: toPublicRoom(room) });
      io.to(room.id).emit(ServerToClientEvent.GAME_STARTED, { gameState: toPublicGameState(room) });
      emitTurnChanged(room);
      room.players.forEach((player) => {
        io.to(player.userId).emit(ServerToClientEvent.GAME_HAND, { cards: player.cards });
      });
    });

    socket.on(ClientToServerEvent.GAME_PLAY, ({ cardIds }: PlayCardsPayload) => {
      const room = roomManager.getRoomByPlayerId(socket.id);
      if (room && room.gameState) {
        try {
          gameManager.playCards(room, socket.id, cardIds);
          io.to(room.id).emit(ServerToClientEvent.GAME_STATE, { gameState: toPublicGameState(room) });
          const player = room.players.find((p) => p.userId === socket.id);
          if (player) {
            io.to(player.userId).emit(ServerToClientEvent.GAME_HAND, { cards: player.cards });
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : '未知错误';
          emitError(socket, message);
        }
      }
    });

    socket.on(ClientToServerEvent.GAME_ACCEPT, () => {
      const room = roomManager.getRoomByPlayerId(socket.id);
      if (room && room.gameState) {
        try {
          gameManager.acceptCards(room, socket.id);
          io.to(room.id).emit(ServerToClientEvent.GAME_STATE, { gameState: toPublicGameState(room) });
          emitTurnChanged(room);
        } catch (error) {
          const message = error instanceof Error ? error.message : '未知错误';
          emitError(socket, message);
        }
      }
    });

    socket.on(ClientToServerEvent.GAME_CHALLENGE, () => {
      const room = roomManager.getRoomByPlayerId(socket.id);
      if (room && room.gameState) {
        try {
          const result = gameManager.handleChallenge(room, socket.id);
          io.to(room.id).emit(ServerToClientEvent.GAME_CHALLENGE_RESULT, result);
          io.to(room.id).emit(ServerToClientEvent.GAME_STATE, { gameState: toPublicGameState(room) });
        } catch (error) {
          const message = error instanceof Error ? error.message : '未知错误';
          emitError(socket, message);
        }
      }
    });

    socket.on(ClientToServerEvent.GAME_PUNISH, () => {
      const room = roomManager.getRoomByPlayerId(socket.id);
      if (room && room.gameState) {
        try {
          const result = gameManager.pullTrigger(room, socket.id);
          io.to(room.id).emit(ServerToClientEvent.ROOM_UPDATED, { room: toPublicRoom(room) });
          io.to(room.id).emit(ServerToClientEvent.GAME_ROULETTE, result);
          if (result.gameOver) {
            io.to(room.id).emit(ServerToClientEvent.GAME_OVER, { winner: result.winner });
          } else {
            io.to(room.id).emit(ServerToClientEvent.GAME_STATE, { gameState: toPublicGameState(room) });
            emitTurnChanged(room);
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : '未知错误';
          emitError(socket, message);
        }
      }
    });

    socket.on('disconnect', () => {
      handleLeaveRoom();
    });
  });
};
