import { motion } from 'framer-motion';
import { useState } from 'react';

interface LobbyPageProps {
  isConnected: boolean;
  pendingAction: 'create' | 'join' | null;
  onCreate: (nickname: string, maxPlayers: number) => void;
  onJoin: (nickname: string, roomId: string) => void;
  setError: (message: string) => void;
}

const LobbyPage = ({ isConnected, pendingAction, onCreate, onJoin, setError }: LobbyPageProps) => {
  const [nickname, setNickname] = useState('');
  const [roomIdInput, setRoomIdInput] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(4);

  const handleCreate = () => {
    if (!isConnected) {
      setError('Socket 未连接');
      return;
    }
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError('请输入昵称');
      return;
    }
    onCreate(trimmed, maxPlayers);
  };

  const handleJoin = () => {
    if (!isConnected) {
      setError('Socket 未连接');
      return;
    }
    const trimmed = nickname.trim();
    const roomId = roomIdInput.trim().toUpperCase();
    if (!trimmed) {
      setError('请输入昵称');
      return;
    }
    if (!roomId) {
      setError('请输入房间号');
      return;
    }
    onJoin(trimmed, roomId);
  };

  return (
    <motion.section
      className="glass-panel rounded-3xl p-6"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <h2 className="text-2xl font-semibold text-slate-100">进入酒馆</h2>
      <p className="mt-1 text-sm text-slate-400">输入昵称并选择加入或创建房间。</p>
      <div className="mt-6 grid gap-4 md:grid-cols-[1fr_140px]">
        <label className="flex flex-col gap-2 text-xs uppercase tracking-[0.2em] text-slate-400">
          昵称
          <input
            className="rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-amber-400"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="ShadowFox"
          />
        </label>
        <label className="flex flex-col gap-2 text-xs uppercase tracking-[0.2em] text-slate-400">
          房间人数
          <input
            type="number"
            min={2}
            max={6}
            className="rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-amber-400"
            value={maxPlayers}
            onChange={(event) => setMaxPlayers(Number(event.target.value))}
          />
        </label>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          className="glow-ring rounded-2xl bg-amber-400/90 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
          onClick={handleCreate}
          disabled={pendingAction === 'create'}
        >
          {pendingAction === 'create' ? '创建中...' : '创建房间'}
        </button>
        <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
          <label className="text-xs uppercase tracking-[0.2em] text-slate-400">房间号</label>
          <input
            className="mt-2 w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
            value={roomIdInput}
            onChange={(event) => setRoomIdInput(event.target.value)}
            placeholder="E.g. AX7K2Q"
          />
          <button
            type="button"
            className="mt-3 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
            onClick={handleJoin}
            disabled={pendingAction === 'join'}
          >
            {pendingAction === 'join' ? '加入中...' : '加入房间'}
          </button>
        </div>
      </div>
    </motion.section>
  );
};

export default LobbyPage;
