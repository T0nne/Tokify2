import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useStore } from './store';
import { fetchVideoMeta, isFallbackTitle } from '../lib/tiktok';
import type { Video } from '../types';

interface PlayerCtx {
  ready: boolean;
  playing: boolean;
  buffering: boolean;
  muted: boolean;
  time: number;
  duration: number;
  /** compat: antigo progresso do iframe — sempre true depois que o player carrega */
  hasProgress: boolean;
  /** compat: aviso de timeout do iframe — sempre false no player nativo */
  loadTimedOut: boolean;
  /** compat: autoplay bloqueado — reflete o erro atual */
  blocked: boolean;
  error: string | null;
  /** compat: iframe só era armado depois do play; no player nativo consideramos sempre armado */
  armed: boolean;
  toggle: () => void;
  seek: (s: number) => void;
  toggleMute: () => void;
  reload: () => void;
  skip: () => void;
  /** compat: slot do iframe — no player nativo é no-op */
  setSlot: (el: HTMLElement | null) => void;
}

const C = createContext<PlayerCtx | null>(null);
export const usePlayer = () => {
  const c = useContext(C);
  if (!c) throw new Error('usePlayer fora do PlayerProvider');
  return c;
};

const needsMeta = (v: Video) => isFallbackTitle(v.title) || !v.thumbnail;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { data, dispatch, next, prev, toast } = useStore();
  const currentId = data.player.currentId;
  const cur = currentId ? data.videos[currentId] : undefined;

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const dataRef = useRef(data); dataRef.current = data;
  const nextRef = useRef(next); nextRef.current = next;
  const prevRef = useRef(prev); prevRef.current = prev;
  const metaTried = useRef(new Map<string, number>());

  // 1. Carrega a URL do áudio quando a faixa muda
  useEffect(() => {
    if (!currentId || !cur) return;

    let isCancelled = false;
    setError(null);
    setBuffering(true);
    setReady(false);

    const loadMedia = async () => {
      try {
        const res = await fetch(`/api/extract?url=${encodeURIComponent(cur.url)}`);
        const data = await res.json();

        if (!res.ok) throw new Error(data.error || 'Falha ao extrair áudio');
        if (!data.audioUrl) throw new Error('Link de mídia não retornado');
        if (isCancelled) return;

        if (videoRef.current) {
          videoRef.current.src = data.audioUrl;
          try {
            await videoRef.current.play();
            setReady(true);
          } catch (playErr: unknown) {
            const err = playErr as { name?: string };
            if (err?.name === 'NotAllowedError') {
              setError('Toque no play para iniciar.');
            }
          }
        }
      } catch (err: unknown) {
        if (!isCancelled) {
          const message = err instanceof Error ? err.message : 'Erro desconhecido';
          setError(message);
          setBuffering(false);
          toast('Erro ao carregar áudio, pulando...', 'skip_next');
          setTimeout(() => nextRef.current(true), 1500);
        }
      }
    };

    loadMedia();
    return () => { isCancelled = true; };
  }, [currentId, cur?.url, toast]);

  // 2. Controles nativos
  const toggle = useCallback(() => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play().catch(() => setError('Bloqueado pelo navegador'));
    } else {
      videoRef.current.pause();
    }
  }, []);

  const seek = useCallback((s: number) => {
    if (videoRef.current) videoRef.current.currentTime = s;
  }, []);

  const toggleMute = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.muted = !videoRef.current.muted;
      setMuted(videoRef.current.muted);
    }
  }, []);

  const skip = useCallback(() => {
    nextRef.current(false);
  }, []);

  const reload = useCallback(() => {
    if (!currentId || !cur) return;
    if (videoRef.current) {
      videoRef.current.load();
      videoRef.current.play().catch(() => { /* ignore */ });
    }
  }, [currentId, cur]);

  const setSlot = useCallback((_el: HTMLElement | null) => {
    // no-op: player nativo não usa slot do iframe
  }, []);

  // 3. Media Session API — tela de bloqueio / notificação
  const ms = typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : undefined;

  useEffect(() => {
    if (!ms) return;
    const set = (a: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
      try { ms.setActionHandler(a, fn); } catch { /* ignorar */ }
    };

    set('play', () => { videoRef.current?.play(); });
    set('pause', () => { videoRef.current?.pause(); });
    set('nexttrack', () => nextRef.current(false));
    set('previoustrack', () => prevRef.current());
    set('seekto', (d) => {
      if (typeof d.seekTime === 'number' && videoRef.current) {
        videoRef.current.currentTime = d.seekTime;
      }
    });

    return () => {
      (['play', 'pause', 'nexttrack', 'previoustrack', 'seekto'] as MediaSessionAction[])
        .forEach((a) => set(a, null));
    };
  }, [ms]);

  const ctxName = data.player.contextPlaylistId
    ? data.playlists.find((p) => p.id === data.player.contextPlaylistId)?.name
    : undefined;

  useEffect(() => {
    if (!ms) return;
    if (!cur) { ms.metadata = null; return; }
    try {
      ms.metadata = new MediaMetadata({
        title: cur.title,
        artist: cur.author,
        album: ctxName ?? 'Tokify',
        artwork: cur.thumbnail ? [{ src: cur.thumbnail, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
    } catch { /* ignorar */ }
  }, [ms, cur, ctxName]);

  useEffect(() => {
    if (ms) ms.playbackState = !cur ? 'none' : playing ? 'playing' : 'paused';
  }, [ms, playing, cur]);

  useEffect(() => {
    if (!ms || !duration) return;
    try {
      ms.setPositionState({
        duration,
        position: Math.min(time, duration),
        playbackRate: 1,
      });
    } catch { /* ignorar */ }
  }, [ms, duration, Math.floor(time)]);

  // 4. Metadados
  const refreshMeta = useCallback(async (id: string) => {
    const v = dataRef.current.videos[id];
    if (!v || !needsMeta(v)) return;
    if (Date.now() - (metaTried.current.get(id) ?? 0) < 5 * 60_000) return;
    metaTried.current.set(id, Date.now());

    const meta = await fetchVideoMeta(v.url);
    if (!meta) return;

    const patch: Partial<Video> = {};
    if (meta.title && isFallbackTitle(v.title)) patch.title = meta.title;
    if (meta.thumbnail && meta.thumbnail !== v.thumbnail) patch.thumbnail = meta.thumbnail;
    if (meta.author && (!v.author || v.author === '@tiktok')) patch.author = meta.author;

    if (Object.keys(patch).length) dispatch({ t: 'patchVideo', id, patch });
  }, [dispatch]);

  useEffect(() => {
    if (currentId) void refreshMeta(currentId);
  }, [currentId, refreshMeta]);

  const videoCount = Object.keys(data.videos).length;
  useEffect(() => {
    let off = false;
    (async () => {
      const pending = Object.values(dataRef.current.videos)
        .filter((v) => needsMeta(v) && !metaTried.current.has(v.id))
        .slice(0, 4);
      for (const v of pending) {
        if (off) return;
        await refreshMeta(v.id);
        await sleep(700);
      }
    })();
    return () => { off = true; };
  }, [videoCount, refreshMeta]);

  const value = useMemo<PlayerCtx>(
    () => ({
      ready,
      playing,
      buffering,
      muted,
      time,
      duration,
      hasProgress: ready && duration > 0,
      loadTimedOut: false,
      blocked: error === 'Toque no play para iniciar.' || error === 'Bloqueado pelo navegador',
      error,
      armed: true,
      toggle,
      seek,
      toggleMute,
      reload,
      skip,
      setSlot,
    }),
    [ready, playing, buffering, muted, time, duration, error, toggle, seek, toggleMute, reload, skip, setSlot],
  );

  return (
    <C.Provider value={value}>
      {children}

      {/* Video 1x1 transparente — mantém o Android vivo em background */}
      <video
        ref={videoRef}
        playsInline
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '1px',
          height: '1px',
          opacity: 0.01,
          pointerEvents: 'none',
          zIndex: -1,
        }}
        onPlay={() => { setPlaying(true); setBuffering(false); }}
        onPause={() => setPlaying(false)}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onTimeUpdate={() => setTime(videoRef.current?.currentTime || 0)}
        onDurationChange={() => setDuration(videoRef.current?.duration || 0)}
        onEnded={() => nextRef.current(true)}
        onError={() => {
          setError('Erro ao reproduzir a mídia.');
          setPlaying(false);
          setBuffering(false);
          setTimeout(() => nextRef.current(true), 1500);
        }}
      />
    </C.Provider>
  );
}
