import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useStore } from './store';
import { playerSrc } from '../lib/tiktok';

/**
 * Controle do Embed Player oficial do TikTok via postMessage.
 * Tudo que a interface mostra (tocando, tempo, duração) vem de eventos reais do player.
 * Se o player não enviar eventos, a interface não inventa progresso.
 */
interface PlayerCtx {
  ready: boolean;
  playing: boolean;
  muted: boolean;
  time: number;
  duration: number;
  loadTimedOut: boolean;
  hasProgress: boolean;
  toggle: () => void;
  seek: (s: number) => void;
  toggleMute: () => void;
  reload: () => void;
  setSlot: (el: HTMLElement | null) => void;
}

const C = createContext<PlayerCtx | null>(null);
export const usePlayer = () => {
  const c = useContext(C);
  if (!c) throw new Error('usePlayer fora do PlayerProvider');
  return c;
};

const ORIGIN = 'https://www.tiktok.com';

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { data, dispatch, next } = useStore();
  const currentId = data.player.currentId;
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loadTimedOut, setTimedOut] = useState(false);
  const [hasProgress, setHasProgress] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [slot, setSlotEl] = useState<HTMLElement | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const nextRef = useRef(next);
  nextRef.current = next;

  const post = useCallback((type: string, value?: number) => {
    frame.current?.contentWindow?.postMessage({ type, value, 'x-tiktok-player': true }, '*');
  }, []);

  // Reset ao trocar de vídeo
  useEffect(() => {
    setReady(false);
    setPlaying(false);
    setTime(0);
    setDuration(0);
    setTimedOut(false);
    setHasProgress(false);
    if (!currentId) return;
    const t = setTimeout(() => setTimedOut(true), 9000);
    return () => clearTimeout(t);
  }, [currentId, nonce]);

  useEffect(() => {
    if (ready) setTimedOut(false);
  }, [ready]);

  useEffect(() => {
    const restart = () => setNonce((n) => n + 1);
    window.addEventListener('tokify:restart', restart);
    return () => window.removeEventListener('tokify:restart', restart);
  }, []);

  // Eventos do player
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== ORIGIN || e.source !== frame.current?.contentWindow) return;
      let d: unknown = e.data;
      if (typeof d === 'string') {
        try { d = JSON.parse(d); } catch { return; }
      }
      const m = d as { type?: string; value?: unknown; 'x-tiktok-player'?: boolean } | null;
      if (!m || !m['x-tiktok-player']) return;
      switch (m.type) {
        case 'onPlayerReady': setReady(true); break;
        case 'onStateChange': {
          const v = m.value as number;
          setReady(true);
          if (v === 1) setPlaying(true);
          else if (v === 2) setPlaying(false);
          else if (v === 0) { setPlaying(false); nextRef.current(true); }
          break;
        }
        case 'onCurrentTime': {
          const v = m.value as { currentTime?: number; duration?: number };
          if (typeof v?.currentTime === 'number') { setTime(v.currentTime); setHasProgress(true); }
          if (typeof v?.duration === 'number' && v.duration > 0) setDuration(v.duration);
          break;
        }
        case 'onMute': setMuted(!!m.value); break;
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // Guarda a duração real descoberta
  useEffect(() => {
    if (currentId && duration > 0 && data.videos[currentId] && Math.round(data.videos[currentId].duration ?? 0) !== Math.round(duration)) {
      dispatch({ t: 'patchVideo', id: currentId, patch: { duration } });
    }
  }, [duration, currentId, data.videos, dispatch]);

  // Posiciona o iframe único sobre o "slot" da tela do player; fora dela fica fora da tela (continua montado)
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let raf = 0;
    const tick = () => {
      if (slot && slot.isConnected) {
        const r = slot.getBoundingClientRect();
        Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, opacity: '1', pointerEvents: 'auto' });
        raf = requestAnimationFrame(tick);
      }
    };
    if (slot) tick();
    else Object.assign(el.style, { left: '-9999px', top: '0px', width: '325px', height: '578px', opacity: '0', pointerEvents: 'none' });
    return () => cancelAnimationFrame(raf);
  }, [slot, currentId]);

  const value = useMemo<PlayerCtx>(
    () => ({
      ready, playing, muted, time, duration, loadTimedOut, hasProgress,
      toggle: () => { post(playing ? 'pause' : 'play'); },
      seek: (s) => { post('seekTo', s); setTime(s); },
      toggleMute: () => { post(muted ? 'unMute' : 'mute'); setMuted(!muted); },
      reload: () => setNonce((n) => n + 1),
      setSlot: setSlotEl,
    }),
    [ready, playing, muted, time, duration, loadTimedOut, hasProgress, post],
  );

  return (
    <C.Provider value={value}>
      {children}
      <div ref={host} className="fixed z-20 rounded-xl overflow-hidden bg-black" style={{ left: -9999, top: 0, width: 325, height: 578, opacity: 0, pointerEvents: 'none' }}>
        {currentId && (
          <iframe
            key={`${currentId}-${nonce}`}
            ref={frame}
            src={playerSrc(currentId)}
            title="Player oficial do TikTok"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            className="w-full h-full border-0"
          />
        )}
      </div>
    </C.Provider>
  );
}
