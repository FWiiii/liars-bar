import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';

import GameCanvas from './components/GameCanvas';
import { useGameStore } from '../../store/gameStore';
interface GamePageProps {
  isConnected: boolean;
  onLeaveRoom: () => void;
  onStartGame: () => void;
  onRestartGame: () => void;
  onPlayCards: (cardIds: string[]) => void;
  onChallenge: () => void;
  onAccept: () => void;
  onPullTrigger: () => void;
  setError: (message: string) => void;
}

const phaseLabels: Record<string, string> = {
  play: '出牌阶段',
  challenge: '质疑阶段',
  punish: '惩罚阶段',
};

const GamePage = ({
  isConnected,
  onLeaveRoom,
  onStartGame,
  onRestartGame,
  onPlayCards,
  onChallenge,
  onAccept,
  onPullTrigger,
  setError,
}: GamePageProps) => {
  const room = useGameStore((state) => state.room);
  const gameState = useGameStore((state) => state.gameState);
  const hand = useGameStore((state) => state.hand);
  const currentUser = useGameStore((state) => state.currentUser);
  const rouletteOutcome = useGameStore((state) => state.rouletteOutcome);

  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  if (!room) {
    return <Navigate to="/room" replace />;
  }

  const isHost = currentUser && room.hostId === currentUser.id;
  const isGameOver = room.status === 'finished';
  const isYourTurn =
    gameState && currentUser && room.players[gameState.currentPlayerIndex]?.userId === currentUser.id;

  const nextPlayerId = (() => {
    if (!gameState) {
      return null;
    }
    const totalPlayers = room.players.length;
    if (totalPlayers === 0) {
      return null;
    }
    let index = gameState.currentPlayerIndex;
    for (let i = 0; i < totalPlayers; i += 1) {
      index = (index + 1) % totalPlayers;
      if (room.players[index].isAlive) {
        return room.players[index].userId;
      }
    }
    return null;
  })();

  const canPlay = !isGameOver && !!isYourTurn && gameState?.turnPhase === 'play';
  const canReact =
    !isGameOver &&
    !isYourTurn &&
    gameState?.turnPhase === 'challenge' &&
    !!currentUser &&
    currentUser.id === nextPlayerId;
  const canPunish =
    !isGameOver && gameState?.turnPhase === 'punish' && currentUser?.id === gameState.pendingPunishmentUserId;

  const actionLabel = isGameOver
    ? '本局已结束'
    : canPunish
      ? '轮到你扣扳机'
      : canPlay
        ? '轮到你出牌'
        : canReact
          ? '你是下家，请选择质疑或相信'
          : gameState
            ? '等待其他玩家操作'
            : '等待房主开始游戏';

  const pendingPunishPlayer = room.players.find((player) => player.userId === gameState?.pendingPunishmentUserId);
  const currentPlayerId = gameState ? room.players[gameState.currentPlayerIndex]?.userId : null;

  const totalPlayed = useMemo(() => {
    if (!gameState) {
      return 0;
    }
    return Object.values(gameState.playedCounts).reduce((sum, count) => sum + count, 0);
  }, [gameState]);

  const aliveCount = useMemo(() => room.players.filter((player) => player.isAlive).length, [room.players]);

  const orderedPlayers = useMemo(() => {
    return [...room.players].sort((a, b) => a.position - b.position);
  }, [room.players]);

  const handleStartGame = () => onStartGame();

  const handleRestartGame = () => onRestartGame();

  const handlePlayCards = () => {
    if (selectedCardIds.length === 0) {
      setError('请选择要出的牌');
      return;
    }
    if (selectedCardIds.length > 3) {
      setError('每次最多出3张牌');
      return;
    }
    onPlayCards(selectedCardIds);
    setSelectedCardIds([]);
  };

  const handleChallenge = () => onChallenge();

  const handleAccept = () => onAccept();

  const handlePullTrigger = () => onPullTrigger();

  useEffect(() => {
    if (room.status === 'playing') {
      setSelectedCardIds([]);
    }
  }, [room.status]);

  const handleCopyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(room.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch (error) {
      setError('复制失败，请手动输入房间号');
    }
  };

  const toggleCard = (cardId: string) => {
    if (!canPlay) {
      return;
    }
    setSelectedCardIds((prev) => {
      if (prev.includes(cardId)) {
        return prev.filter((id) => id !== cardId);
      }
      if (prev.length >= 3) {
        return prev;
      }
      return [...prev, cardId];
    });
  };

  return (
    <motion.section
      className="game-shell rounded-[32px] p-4"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.4em] text-amber-200/70">Liar&apos;s Bar</p>
          <h2 className="mt-1 text-2xl font-semibold text-slate-50">牌桌控制台</h2>
          <p className="mt-2 text-sm text-slate-400">
            {gameState
              ? `第 ${gameState.currentRound} 回合 · ${phaseLabels[gameState.turnPhase] ?? gameState.turnPhase}`
              : '等待房主开始游戏'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="status-pill">房间 {room.id}</span>
          <button
            type="button"
            className="rounded-full border border-slate-700/70 bg-slate-950/60 px-3 py-1.5 text-[11px] uppercase tracking-[0.25em] text-slate-200 transition hover:border-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={handleCopyRoomCode}
            disabled={isGameOver}
          >
            {copied ? '已复制' : '复制'}
          </button>
          <span className="status-pill">
            <span className="status-dot" />
            {isConnected ? '在线' : '离线'}
          </span>
          <button
            type="button"
            className="rounded-full border border-slate-700/70 bg-slate-950/60 px-3 py-1.5 text-[11px] uppercase tracking-[0.25em] text-slate-200 transition hover:border-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={onLeaveRoom}
          >
            离开房间
          </button>
          {room && !gameState && isHost ? (
            <button
              type="button"
              className="rounded-full bg-emerald-400/90 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
              onClick={handleStartGame}
              disabled={isGameOver}
            >
              开始游戏
            </button>
          ) : null}
        </div>
      </header>

      {isGameOver ? (
        <motion.div
          className="mt-5 rounded-3xl border border-amber-300/50 bg-amber-500/10 px-6 py-5"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.3em] text-amber-200/80">Game Over</p>
              <h3 className="mt-2 text-2xl font-semibold text-slate-50">本局结束</h3>
              <p className="mt-2 text-sm text-slate-300">
                胜者：{room.players.find((player) => player.isAlive)?.nickname ?? '无'}
              </p>
            </div>
            {isHost ? (
              <button
                type="button"
                className="rounded-full bg-amber-300 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200"
                onClick={handleRestartGame}
              >
                重新开始游戏
              </button>
            ) : (
              <div className="rounded-full border border-amber-300/40 px-4 py-2 text-xs text-amber-200">
                仅房主可重开
              </div>
            )}
          </div>

          <div className="mt-4 grid gap-2 md:grid-cols-2">
            {room.players.map((player) => (
              <div
                key={player.userId}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm ${
                  player.isAlive ? 'border-emerald-400/40 bg-emerald-400/10' : 'border-slate-700/60 bg-slate-900/40'
                }`}
              >
                <div>
                  <p className="font-semibold text-slate-100">{player.nickname}</p>
                  <p className="text-xs text-slate-400">{player.isAlive ? '存活' : '淘汰'}</p>
                </div>
                <span className="text-xs text-slate-400">{room.hostId === player.userId ? 'HOST' : ''}</span>
              </div>
            ))}
          </div>
        </motion.div>
      ) : null}

      <div className="mt-5 grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <div className="game-panel rounded-3xl p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate-300">
            <div className="flex flex-wrap items-center gap-2">
              <span className="status-pill">阶段 {gameState?.turnPhase ?? '—'}</span>
              <span className="status-pill">真牌 {gameState?.trueCardType ?? '—'}</span>
              <span className="status-pill">已出 {totalPlayed} 张</span>
              {gameState?.turnPhase === 'punish' && pendingPunishPlayer ? (
                <span className="status-pill">待惩罚 {pendingPunishPlayer.nickname}</span>
              ) : null}
            </div>
            <div className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Phaser 渲染</div>
          </div>

          <div className="mt-3 h-[min(70vh,720px)] min-h-[460px] rounded-2xl border border-slate-800/80 bg-slate-950/50 p-2">
            <GameCanvas
              room={room}
              gameState={gameState}
              hand={hand}
              selectedCardIds={selectedCardIds}
              canSelect={canPlay}
              onToggleCard={toggleCard}
              canPunish={canPunish}
              onGunClick={handlePullTrigger}
              rouletteOutcome={rouletteOutcome}
              currentUserId={currentUser?.id}
            />
          </div>

          <div className="mt-3 grid gap-2 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-800/70 bg-slate-950/60 px-4 py-3 text-sm">
              <p className="text-[11px] uppercase tracking-[0.3em] text-slate-500">存活玩家</p>
              <p className="mt-2 text-lg font-semibold text-emerald-200">{aliveCount}</p>
            </div>
            <div className="rounded-2xl border border-slate-800/70 bg-slate-950/60 px-4 py-3 text-sm">
              <p className="text-[11px] uppercase tracking-[0.3em] text-slate-500">弹仓状态</p>
              <p className="mt-2 text-lg font-semibold text-amber-200">
                {gameState?.turnPhase === 'punish' && pendingPunishPlayer
                  ? `${pendingPunishPlayer.nickname} · 实弹 ${gameState.bulletTotal}/${6} · 剩余 ${Math.max(
                      0,
                      6 - gameState.bulletsFired,
                    )}`
                  : '等待惩罚'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800/70 bg-slate-950/60 px-4 py-3 text-sm">
              <p className="text-[11px] uppercase tracking-[0.3em] text-slate-500">玩家/上限</p>
              <p className="mt-2 text-lg font-semibold text-slate-100">
                {room.players.length}/{room.maxPlayers}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="action-callout rounded-3xl px-4 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.3em] text-amber-200/80">行动提示</p>
                <p className="mt-2 text-lg font-semibold text-slate-100">{actionLabel}</p>
              </div>
              {(canPlay || canReact || canPunish) && (
                <div className="relative">
                  <span className="pulse-ring" />
                  <span className="inline-flex items-center rounded-full bg-amber-300/20 px-3 py-1.5 text-[11px] uppercase tracking-[0.25em] text-amber-100">
                    ACTION
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="game-panel rounded-3xl p-4">
            <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">操作台</p>
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  canPlay
                    ? 'action-glow bg-amber-400 text-slate-950 hover:-translate-y-0.5'
                    : 'bg-slate-800 text-slate-500'
                }`}
                onClick={handlePlayCards}
                disabled={!canPlay}
              >
                出牌
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className={`rounded-full border px-4 py-2 text-sm transition ${
                    canReact
                      ? 'action-glow border-rose-400 text-rose-200 hover:-translate-y-0.5'
                      : 'border-slate-800 text-slate-500'
                  }`}
                  onClick={handleChallenge}
                  disabled={!canReact}
                >
                  质疑
                </button>
                <button
                  type="button"
                  className={`rounded-full border px-4 py-2 text-sm transition ${
                    canReact
                      ? 'action-glow border-emerald-400 text-emerald-200 hover:-translate-y-0.5'
                      : 'border-slate-800 text-slate-500'
                  }`}
                  onClick={handleAccept}
                  disabled={!canReact}
                >
                  相信
                </button>
              </div>
              <button
                type="button"
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  canPunish
                    ? 'action-glow border-amber-300 text-amber-100 hover:-translate-y-0.5'
                    : 'border-slate-800 text-slate-500'
                }`}
                onClick={handlePullTrigger}
                disabled={!canPunish}
              >
                扣扳机
              </button>
            </div>
          </div>

          <div className="game-panel rounded-3xl p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-[0.2em] text-slate-400">玩家席位</p>
              <span className="text-[11px] text-slate-500">{room.status === 'playing' ? '对局中' : '等待中'}</span>
            </div>
            <div className="mt-3 space-y-2">
              {orderedPlayers.map((player) => {
                const isCurrent = currentPlayerId === player.userId;
                const playedCount = gameState?.playedCounts[player.userId] ?? 0;
                return (
                  <div
                    key={player.userId}
                    className={`flex items-center justify-between rounded-2xl border px-3 py-2 text-sm transition ${
                      isCurrent ? 'border-amber-300/50 bg-amber-300/10' : 'border-slate-800/70 bg-slate-950/40'
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-slate-100">{player.nickname}</p>
                      <p className="text-xs text-slate-400">
                        {player.isAlive ? '存活' : '已淘汰'} · 已出 {playedCount} 张
                      </p>
                    </div>
                    <div className="text-xs text-slate-400">{room.hostId === player.userId ? 'HOST' : isCurrent ? 'NOW' : ''}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {gameState?.turnPhase === 'challenge' ? (
          <motion.div
            className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            下家正在决定是否质疑。
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.section>
  );
};

export default GamePage;
