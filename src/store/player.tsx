import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useStore } from './store';
import { fetchVideoMeta, isFallbackTitle, playerSrc } from '../lib/tiktok';
import type { Video } from '../types';

/**
 * Controle do Embed Player oficial do TikTok via postMessage
 * (https://developers.tiktok.com/doc/embed-player/).
 *
 * Eventos usados: onPlayerReady, onStateChange (-1 init, 0 fim, 1 tocando, 2 pausado, 3 buffering),
 * onCurrentTime, onMute, onPlayerError (1001 vídeo inválido, 2001 servidor, 3001 reprodução, 3002 autoplay bloqueado).
 * Tudo que a interface mostra vem de eventos reais; nada de progresso inventado.
 */
interface PlayerCtx {
  ready: boolean;
  playing: boolean;
  buffering: boolean;
  muted: boolean;
  time: number;
  duration: number;
  hasProgress: boolean;
  /** player ainda não deu sinal de vida depois de um tempo (aviso leve, não é erro) */
  loadTimedOut: boolean;
  /** o navegador bloqueou o início automático: é preciso um toque */
  blocked: boolean;
  /** erro real reportado pelo player */
  error: string | null;
  /** o iframe só é criado depois que o usuário toca em play (evita autoplay ao reabrir o app) */
  armed: boolean;
  toggle: () => void;
  seek: (s: number) => void;
  toggleMute: () => void;
  reload: () => void;
  skip: () => void;
  setSlot: (el: HTMLElement | null) => void;
}

const C = createContext<PlayerCtx | null>(null);
export const usePlayer = () => {
  const c = useContext(C);
  if (!c) throw new Error('usePlayer fora do PlayerProvider');
  return c;
};

const ORIGIN = 'https://www.tiktok.com';
const needsMeta = (v: Video) => isFallbackTitle(v.title) || !v.thumbnail;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** WAV silencioso (1 s, 8 kHz). Mantém uma sessão de mídia "da página" para os controles do Android. */
function silentWavUrl(): string {
  const n = 8000;
  const buf = new ArrayBuffer(44 + n);
  const dv = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, n, true); dv.setUint32(28, n, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true);
  w(36, 'data'); dv.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const { data, dispatch, next, prev, toast } = useStore();
  const currentId = data.player.currentId;
  const cur = currentId ? data.videos[currentId] : undefined;

  const [armed, setArmed] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hasProgress, setHasProgress] = useState(false);
  const [slow, setSlow] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [slot, setSlotEl] = useState<HTMLElement | null>(null);

  const frame = useRef<HTMLIFrameElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const dataRef = useRef(data); dataRef.current = data;
  const nextRef = useRef(next); nextRef.current = next;
  const prevRef = useRef(prev); prevRef.current = prev;
  const toastRef = useRef(toast); toastRef.current = toast;
  const idRef = useRef(currentId); idRef.current = currentId;
  const nonceRef = useRef(nonce); nonceRef.current = nonce;
  const playingRef = useRef(false); playingRef.current = playing;
  const timeRef = useRef(0); timeRef.current = time;
  const durRef = useRef(0); durRef.current = duration;
  const soundWanted = useRef(true);     // o usuário quer som (false só se ele silenciou manualmente)
  const wantPlay = useRef(false);       // o usuário (ou a fila) quer que esteja tocando
  const gotEvent = useRef(false);
  const endedKey = useRef('');          // evita tratar o "fim" duas vezes
  const retries = useRef(0);
  const failStreak = useRef(0);
  const hiddenPause = useRef(false);
  const pauseRetries = useRef(0);      // quantas vezes retomamos após o player pausar sozinho
  const bootId = useRef(currentId);
  const metaTried = useRef(new Map<string, number>());
  const debug = useRef(false);
  try { debug.current = localStorage.getItem('tokify:debug') === '1'; } catch { /* ignore */ }

  const post = useCallback((type: string, value?: number) => {
    frame.current?.contentWindow?.postMessage({ type, value, 'x-tiktok-player': true }, '*');
  }, []);
  // O embed do TikTok começa mudo (autoplay). Ao pedir play, pedimos também o som, se o usuário não silenciou.
  const playWithSound = useCallback(() => {
    post('play');
    if (soundWanted.current) post('unMute');
  }, [post]);

  /* ---------- troca de faixa / recarga: zera o estado e arma os vigias ---------- */
  useEffect(() => {
    if (currentId !== bootId.current) setArmed(true); // escolheu uma faixa nova nesta sessão
  }, [currentId]);

  useEffect(() => {
    setReady(false); setPlaying(false); setBuffering(false);
    setTime(0); setDuration(0); setHasProgress(false);
    setSlow(false); setBlocked(false); setError(null);
    gotEvent.current = false;
    if (!currentId || !armed) return;
    wantPlay.current = true;
    const t = setTimeout(() => { if (!gotEvent.current) setSlow(true); }, 10000);
    return () => clearTimeout(t);
  }, [currentId, nonce, armed]);

  // Player pronto mas não tocando (autoplay): tenta "play" uma vez e, se ainda assim não tocar, pede um toque.
  useEffect(() => {
    if (!ready || !currentId || !armed) return;
    const a = setTimeout(() => { if (wantPlay.current && !playingRef.current) playWithSound(); }, 1500);
    const b = setTimeout(() => { if (wantPlay.current && !playingRef.current) setBlocked(true); }, 5000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [ready, currentId, nonce, armed, playWithSound]);

  useEffect(() => {
    const restart = () => setNonce((n) => n + 1);
    window.addEventListener('tokify:restart', restart);
    return () => window.removeEventListener('tokify:restart', restart);
  }, []);

  /* ---------- eventos vindos do player ---------- */
  useEffect(() => {
    const skipBad = (msg: string) => {
      const d = dataRef.current;
      const size = d.player.contextPlaylistId ? (d.playlists.find((p) => p.id === d.player.contextPlaylistId)?.videoIds.length ?? 1) : d.player.queue.length;
      failStreak.current += 1;
      if (failStreak.current < Math.max(size, 1) && size > 1) {
        toastRef.current(msg, 'skip_next');
        setTimeout(() => nextRef.current(true), 1200);
      }
    };

    const onMsg = (e: MessageEvent) => {
      if (e.origin !== ORIGIN || e.source !== frame.current?.contentWindow) return;
      let d: unknown = e.data;
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return; } }
      const m = d as { type?: string; event?: string; value?: unknown; 'x-tiktok-player'?: boolean } | null;
      if (!m || !m['x-tiktok-player']) return;
      if (debug.current) console.debug('[tokify/player]', m);
      gotEvent.current = true;
      setSlow(false);
      const type = m.type ?? m.event;
      const obj = (m.value && typeof m.value === 'object' ? m.value : m) as Record<string, unknown>;

      switch (type) {
        case 'onPlayerReady':
          setReady(true);
          break;
        case 'onStateChange': {
          const v = Number(m.value);
          setReady(true);
          if (v === 1) {
            setPlaying(true); setBuffering(false); setBlocked(false); setError(null);
            if (soundWanted.current) post('unMute');
            retries.current = 0; failStreak.current = 0; hiddenPause.current = false; pauseRetries.current = 0;
          } else if (v === 2) {
            setPlaying(false); setBuffering(false);
            if (document.hidden && wantPlay.current) hiddenPause.current = true; // pausado pelo navegador em segundo plano
            // Pausa que não foi o usuário (ele não tocou em pausar): o app tenta retomar, com limite
            if (wantPlay.current && pauseRetries.current < 5) {
              pauseRetries.current++;
              setTimeout(() => { if (wantPlay.current && !playingRef.current) playWithSound(); }, 1000);
            }
          } else if (v === 3) {
            setBuffering(true);
          } else if (v === 0) {
            const key = `${idRef.current}:${nonceRef.current}`;
            if (endedKey.current === key) break; // evento duplicado
            endedKey.current = key;
            setPlaying(false); setBuffering(false);
            const advanced = nextRef.current(true);
            if (!advanced) wantPlay.current = false; // fim da fila
          }
          break;
        }
        case 'onCurrentTime': {
          if (typeof obj.currentTime === 'number') { setTime(obj.currentTime); setHasProgress(true); }
          if (typeof obj.duration === 'number' && obj.duration > 0) setDuration(obj.duration);
          break;
        }
        case 'onMute':
          setMuted(!!m.value);
          break;
        case 'onPlayerError':
        case 'onError': {
          const code = Number(obj.errorCode ?? (typeof m.value === 'number' ? m.value : 0));
          setPlaying(false); setBuffering(false);
          if (code === 3002) {
            setBlocked(true); // AUTOPLAY_ERROR
          } else if (code === 1001) {
            setError('Este vídeo não está disponível (removido, privado ou sem permissão de incorporação).');
            skipBad('Vídeo indisponível, pulando para o próximo…');
          } else if (retries.current < 1) {
            retries.current += 1; // 2001 / 3001: uma nova tentativa automática
            setTimeout(() => setNonce((n) => n + 1), 800);
          } else {
            setError('O TikTok não conseguiu reproduzir este vídeo agora.');
          }
          break;
        }
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // Voltou para o app depois do navegador pausar em segundo plano: tenta retomar uma vez
  useEffect(() => {
    const vis = () => {
      if (!document.hidden && hiddenPause.current && wantPlay.current) {
        hiddenPause.current = false;
        playWithSound();
      }
    };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [post]);

  /* ---------- duração real descoberta ---------- */
  useEffect(() => {
    const v = currentId ? data.videos[currentId] : undefined;
    if (v && duration > 0 && Math.round(v.duration ?? 0) !== Math.round(duration)) {
      dispatch({ t: 'patchVideo', id: v.id, patch: { duration } });
    }
  }, [duration, currentId, data.videos, dispatch]);

  /* ---------- metadados: ao começar a tocar e em segundo plano na biblioteca ---------- */
  const refreshMeta = useCallback(async (id: string) => {
    const v = dataRef.current.videos[id];
    if (!v || !needsMeta(v)) return;
    if (Date.now() - (metaTried.current.get(id) ?? 0) < 5 * 60_000) return;
    metaTried.current.set(id, Date.now());
    const meta = await fetchVideoMeta(v.url);
    if (!meta) return;
    const patch: Partial<Video> = {};
    if (meta.title && isFallbackTitle(v.title)) patch.title = meta.title; // nunca sobrescreve título editado/real
    if (meta.thumbnail && meta.thumbnail !== v.thumbnail) patch.thumbnail = meta.thumbnail;
    if (meta.author && (!v.author || v.author === '@tiktok')) patch.author = meta.author;
    if (Object.keys(patch).length) dispatch({ t: 'patchVideo', id, patch });
  }, [dispatch]);

  useEffect(() => { if (currentId) void refreshMeta(currentId); }, [currentId, refreshMeta]);

  const videoCount = Object.keys(data.videos).length;
  useEffect(() => {
    let off = false;
    (async () => {
      const pending = Object.values(dataRef.current.videos).filter((v) => needsMeta(v) && !metaTried.current.has(v.id)).slice(0, 4);
      for (const v of pending) {
        if (off) return;
        await refreshMeta(v.id);
        await sleep(700);
      }
    })();
    return () => { off = true; };
  }, [videoCount, refreshMeta]);

  /* ---------- Media Session (notificação / tela de bloqueio do Android) ---------- */
  const anchor = useRef<HTMLAudioElement | null>(null);
  const ms = typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : undefined;

  useEffect(() => {
    if (!ms) return;
    const set = (a: MediaSessionAction, fn: MediaSessionActionHandler | null) => { try { ms.setActionHandler(a, fn); } catch { /* ação não suportada */ } };
    set('play', () => { wantPlay.current = true; setArmed(true); playWithSound(); });
    set('pause', () => { wantPlay.current = false; post('pause'); });
    set('stop', () => { wantPlay.current = false; post('pause'); });
    set('previoustrack', () => prevRef.current());
    set('nexttrack', () => { nextRef.current(false); });
    set('seekto', (d) => { if (typeof d.seekTime === 'number') { post('seekTo', d.seekTime); setTime(d.seekTime); } });
    set('seekbackward', (d) => post('seekTo', Math.max(0, timeRef.current - (d.seekOffset ?? 10))));
    set('seekforward', (d) => post('seekTo', Math.min(durRef.current || Infinity, timeRef.current + (d.seekOffset ?? 10))));
    return () => (['play', 'pause', 'stop', 'previoustrack', 'nexttrack', 'seekto', 'seekbackward', 'seekforward'] as MediaSessionAction[]).forEach((a) => set(a, null));
  }, [ms, post]);

  const ctxName = data.player.contextPlaylistId ? data.playlists.find((p) => p.id === data.player.contextPlaylistId)?.name : undefined;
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
    } catch { /* MediaMetadata indisponível */ }
  }, [ms, cur?.id, cur?.title, cur?.author, cur?.thumbnail, ctxName]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (ms) ms.playbackState = !cur ? 'none' : playing ? 'playing' : 'paused'; }, [ms, playing, cur]);

  useEffect(() => {
    if (!ms || !hasProgress || !duration) return;
    try { ms.setPositionState({ duration, position: Math.min(time, duration), playbackRate: 1 }); } catch { /* ignore */ }
  }, [ms, hasProgress, duration, Math.floor(time)]); // eslint-disable-line react-hooks/exhaustive-deps

  // Estado detalhado para a notificação do app Android (diagnóstico); no navegador não faz nada.
  useEffect(() => {
    const label = error ? 'erro' : blocked ? 'toque para continuar' : playing ? 'tocando' : buffering ? 'carregando' : 'pausado';
    try {
      (window as unknown as { TokifyNative?: { setStatus?: (s: string) => void } }).TokifyNative?.setStatus?.(label);
    } catch { /* ignora */ }
  }, [playing, buffering, blocked, error]);

  // App Android (casca nativa): avisa quando está tocando, para o serviço em primeiro plano manter o som.
  // No navegador comum a ponte não existe e nada acontece.
  useEffect(() => {
    try {
      (window as unknown as { TokifyNative?: { setPlaying?: (on: boolean) => void } }).TokifyNative?.setPlaying?.(playing || wantPlay.current);
    } catch { /* ignora */ }
  }, [playing]);

  // Áudio silencioso: dá à página uma sessão de mídia própria, para os controles do sistema aparecerem
  // mesmo com o som vindo do iframe do TikTok. Segue o estado real do player.
  useEffect(() => {
    if (!ms) return;
    if (!anchor.current) {
      try { const a = new Audio(silentWavUrl()); a.loop = true; anchor.current = a; } catch { return; }
    }
    const a = anchor.current;
    if (playing) a.play().catch(() => { /* sem gesto do usuário: ignora */ });
    else a.pause();
  }, [ms, playing]);

  /* ---------- posição do iframe único ---------- */
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let raf = 0;
    const tick = () => {
      if (slot && slot.isConnected) {
        const r = slot.getBoundingClientRect();
        Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, bottom: 'auto', width: `${r.width}px`, height: `${r.height}px`, opacity: '1', pointerEvents: 'auto', zIndex: '20' });
        raf = requestAnimationFrame(tick);
      }
    };
    if (slot) tick();
    // Fora da tela do player: continua renderizado (atrás do conteúdo), não escondido em -9999px,
    // para que o navegador/TikTok não o tratem como invisível e pausem.
    else Object.assign(el.style, { left: '0px', top: 'auto', bottom: '0px', width: '160px', height: '284px', opacity: '1', pointerEvents: 'none', zIndex: '-1' });
    return () => cancelAnimationFrame(raf);
  }, [slot, currentId, armed]);

  const value = useMemo<PlayerCtx>(
    () => ({
      ready, playing, buffering, muted, time, duration, hasProgress, blocked, error, armed,
      loadTimedOut: slow && !ready,
      toggle: () => {
        if (!armed) { wantPlay.current = true; setArmed(true); return; }
        if (playing) { wantPlay.current = false; post('pause'); }
        else { wantPlay.current = true; setBlocked(false); playWithSound(); }
      },
      seek: (s) => { post('seekTo', s); setTime(s); },
      toggleMute: () => { soundWanted.current = muted; post(muted ? 'unMute' : 'mute'); setMuted(!muted); },
      reload: () => { retries.current = 0; setNonce((n) => n + 1); },
      skip: () => { failStreak.current = 0; nextRef.current(false); },
      setSlot: setSlotEl,
    }),
    [ready, playing, buffering, muted, time, duration, hasProgress, blocked, error, armed, slow, post],
  );

  return (
    <C.Provider value={value}>
      {children}
      <div ref={host} className="fixed rounded-xl overflow-hidden bg-black" style={{ left: 0, bottom: 0, width: 160, height: 284, pointerEvents: 'none', zIndex: -1 }}>
        {currentId && armed && (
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
