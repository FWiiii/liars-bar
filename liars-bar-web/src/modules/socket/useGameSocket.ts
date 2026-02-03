import { useEffect, useMemo } from 'react';
import type { Socket } from 'socket.io-client';

import { ClientToServerEvent, ServerToClientEvent } from './events';
import type {
  ChallengeResultPayload,
  ClientToServerEvents,
  CreateRoomPayload,
  ErrorPayload,
  GameOverPayload,
  GameStatePayload,
  HandUpdatedPayload,
  PlayerJoinedPayload,
  PlayerLeftPayload,
  RoomCreatedPayload,
  RoomJoinedPayload,
  RoomUpdatedPayload,
  JoinRoomPayload,
  PlayCardsPayload,
  RouletteResultPayload,
  ServerToClientEvents,
  TurnChangedPayload,
} from './types';

export interface GameSocketHandlers {
  onRoomCreated: (payload: RoomCreatedPayload) => void;
  onRoomJoined: (payload: RoomJoinedPayload) => void;
  onPlayerJoined: (payload: PlayerJoinedPayload) => void;
  onPlayerLeft: (payload: PlayerLeftPayload) => void;
  onRoomUpdated: (payload: RoomUpdatedPayload) => void;
  onGameState: (payload: GameStatePayload) => void;
  onGameStarted: (payload: GameStatePayload) => void;
  onHandUpdated: (payload: HandUpdatedPayload) => void;
  onChallengeResult: (payload: ChallengeResultPayload) => void;
  onRouletteResult: (payload: RouletteResultPayload) => void;
  onGameOver: (payload: GameOverPayload) => void;
  onTurnChanged: (payload: TurnChangedPayload) => void;
  onError: (payload: ErrorPayload) => void;
}

interface UseGameSocketOptions {
  socket: Socket<ServerToClientEvents, ClientToServerEvents> | null;
  handlers: GameSocketHandlers;
}

export const useGameSocket = ({ socket, handlers }: UseGameSocketOptions) => {
  useEffect(() => {
    if (!socket) {
      return undefined;
    }

    socket.on(ServerToClientEvent.ROOM_CREATED, handlers.onRoomCreated);
    socket.on(ServerToClientEvent.ROOM_JOINED, handlers.onRoomJoined);
    socket.on(ServerToClientEvent.ROOM_PLAYER_JOINED, handlers.onPlayerJoined);
    socket.on(ServerToClientEvent.ROOM_PLAYER_LEFT, handlers.onPlayerLeft);
    socket.on(ServerToClientEvent.ROOM_UPDATED, handlers.onRoomUpdated);
    socket.on(ServerToClientEvent.GAME_STATE, handlers.onGameState);
    socket.on(ServerToClientEvent.GAME_STARTED, handlers.onGameStarted);
    socket.on(ServerToClientEvent.GAME_HAND, handlers.onHandUpdated);
    socket.on(ServerToClientEvent.GAME_CHALLENGE_RESULT, handlers.onChallengeResult);
    socket.on(ServerToClientEvent.GAME_ROULETTE, handlers.onRouletteResult);
    socket.on(ServerToClientEvent.GAME_OVER, handlers.onGameOver);
    socket.on(ServerToClientEvent.GAME_TURN, handlers.onTurnChanged);
    socket.on(ServerToClientEvent.SYSTEM_ERROR, handlers.onError);

    return () => {
      socket.off(ServerToClientEvent.ROOM_CREATED, handlers.onRoomCreated);
      socket.off(ServerToClientEvent.ROOM_JOINED, handlers.onRoomJoined);
      socket.off(ServerToClientEvent.ROOM_PLAYER_JOINED, handlers.onPlayerJoined);
      socket.off(ServerToClientEvent.ROOM_PLAYER_LEFT, handlers.onPlayerLeft);
      socket.off(ServerToClientEvent.ROOM_UPDATED, handlers.onRoomUpdated);
      socket.off(ServerToClientEvent.GAME_STATE, handlers.onGameState);
      socket.off(ServerToClientEvent.GAME_STARTED, handlers.onGameStarted);
      socket.off(ServerToClientEvent.GAME_HAND, handlers.onHandUpdated);
      socket.off(ServerToClientEvent.GAME_CHALLENGE_RESULT, handlers.onChallengeResult);
      socket.off(ServerToClientEvent.GAME_ROULETTE, handlers.onRouletteResult);
      socket.off(ServerToClientEvent.GAME_OVER, handlers.onGameOver);
      socket.off(ServerToClientEvent.GAME_TURN, handlers.onTurnChanged);
      socket.off(ServerToClientEvent.SYSTEM_ERROR, handlers.onError);
    };
  }, [handlers, socket]);

  const actions = useMemo(() => {
    return {
      createRoom: (payload: CreateRoomPayload) => {
        socket?.emit(ClientToServerEvent.ROOM_CREATE, payload);
      },
      joinRoom: (payload: JoinRoomPayload) => {
        socket?.emit(ClientToServerEvent.ROOM_JOIN, payload);
      },
      leaveRoom: () => {
        socket?.emit(ClientToServerEvent.ROOM_LEAVE);
      },
      startGame: () => {
        socket?.emit(ClientToServerEvent.GAME_START);
      },
      restartGame: () => {
        socket?.emit(ClientToServerEvent.GAME_RESTART);
      },
      playCards: (payload: PlayCardsPayload) => {
        socket?.emit(ClientToServerEvent.GAME_PLAY, payload);
      },
      acceptCards: () => {
        socket?.emit(ClientToServerEvent.GAME_ACCEPT);
      },
      challengePlayer: () => {
        socket?.emit(ClientToServerEvent.GAME_CHALLENGE);
      },
      pullTrigger: () => {
        socket?.emit(ClientToServerEvent.GAME_PUNISH);
      },
    };
  }, [socket]);

  return actions;
};
