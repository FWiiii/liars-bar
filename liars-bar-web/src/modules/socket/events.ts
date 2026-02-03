export const ClientToServerEvent = {
  ROOM_CREATE: 'room:create',
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  GAME_START: 'game:start',
  GAME_RESTART: 'game:restart',
  GAME_PLAY: 'game:play',
  GAME_ACCEPT: 'game:accept',
  GAME_CHALLENGE: 'game:challenge',
  GAME_PUNISH: 'game:punish',
} as const;

export const ServerToClientEvent = {
  ROOM_CREATED: 'room:created',
  ROOM_JOINED: 'room:joined',
  ROOM_UPDATED: 'room:updated',
  ROOM_PLAYER_JOINED: 'room:player-joined',
  ROOM_PLAYER_LEFT: 'room:player-left',
  GAME_STARTED: 'game:started',
  GAME_STATE: 'game:state',
  GAME_HAND: 'game:hand',
  GAME_CHALLENGE_RESULT: 'game:challenge-result',
  GAME_ROULETTE: 'game:roulette',
  GAME_OVER: 'game:over',
  GAME_TURN: 'game:turn',
  SYSTEM_ERROR: 'system:error',
} as const;
