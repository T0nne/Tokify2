import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import type { AppData, Playlist, RepeatMode, Video } from '../types';
import { uid } from '../lib/format';

const KEY = 'tokify:v1';

const emptyData = (): AppData => ({
  version: 1,
  videos: {},
  playlists: [],
  favorites: [],
  history: [],
  recentSearches: [],
  player: { currentId: null, contextPlaylistId: null, queue: [], shuffle: false, repeat: 'off' },
});

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyData();
    const p = JSON.parse(raw) as AppData;
    if (p.version !== 1) return emptyData();
    const base = emptyData();
    const videos: AppData['videos'] = {};
    for (const [id, v] of Object.entries(p.videos ?? {})) {
      const t = (v.title ?? '').trim();
      const bad = !t || /^(undefined|null)$/i.test(t);
      videos[id] = { ...v, title: bad ? (v.author && v.author !== '@tiktok' ? `Vídeo de ${v.author}` : 'Vídeo do TikTok') : t, author: v.author || '@tiktok' };
    }
    return { ...base, ...p, videos, player: { ...base.player, ...p.player } };
  } catch {
    return emptyData();
  }
}

type Action =
  | { t: 'addVideo'; video: Video; playlistId?: string }
  | { t: 'removeVideo'; id: string }
  | { t: 'patchVideo'; id: string; patch: Partial<Video> }
  | { t: 'createPlaylist'; playlist: Playlist }
  | { t: 'editPlaylist'; id: string; name: string; description: string }
  | { t: 'deletePlaylist'; id: string }
  | { t: 'addToPlaylist'; playlistId: string; videoId: string }
  | { t: 'removeFromPlaylist'; playlistId: string; videoId: string }
  | { t: 'moveInPlaylist'; playlistId: string; from: number; to: number }
  | { t: 'toggleFav'; id: string }
  | { t: 'pushHistory'; id: string }
  | { t: 'clearHistory' }
  | { t: 'addSearch'; q: string }
  | { t: 'clearSearches' }
  | { t: 'player'; patch: Partial<AppData['player']> }
  | { t: 'reset' };

function reducer(s: AppData, a: Action): AppData {
  const now = Date.now();
  switch (a.t) {
    case 'addVideo': {
      const videos = { ...s.videos, [a.video.id]: { ...s.videos[a.video.id], ...a.video } };
      const playlists = a.playlistId
        ? s.playlists.map((p) =>
            p.id === a.playlistId && !p.videoIds.includes(a.video.id)
              ? { ...p, videoIds: [...p.videoIds, a.video.id], updatedAt: now }
              : p,
          )
        : s.playlists;
      return { ...s, videos, playlists };
    }
    case 'patchVideo':
      return s.videos[a.id] ? { ...s, videos: { ...s.videos, [a.id]: { ...s.videos[a.id], ...a.patch } } } : s;
    case 'removeVideo': {
      const { [a.id]: _gone, ...videos } = s.videos;
      void _gone;
      return {
        ...s,
        videos,
        playlists: s.playlists.map((p) => ({ ...p, videoIds: p.videoIds.filter((v) => v !== a.id) })),
        favorites: s.favorites.filter((v) => v !== a.id),
        history: s.history.filter((h) => h.videoId !== a.id),
        player: s.player.currentId === a.id ? { ...s.player, currentId: null } : s.player,
      };
    }
    case 'createPlaylist':
      return { ...s, playlists: [a.playlist, ...s.playlists] };
    case 'editPlaylist':
      return { ...s, playlists: s.playlists.map((p) => (p.id === a.id ? { ...p, name: a.name, description: a.description, updatedAt: now } : p)) };
    case 'deletePlaylist':
      return {
        ...s,
        playlists: s.playlists.filter((p) => p.id !== a.id),
        player: s.player.contextPlaylistId === a.id ? { ...s.player, contextPlaylistId: null } : s.player,
      };
    case 'addToPlaylist':
      return {
        ...s,
        playlists: s.playlists.map((p) =>
          p.id === a.playlistId && !p.videoIds.includes(a.videoId) ? { ...p, videoIds: [...p.videoIds, a.videoId], updatedAt: now } : p,
        ),
      };
    case 'removeFromPlaylist':
      return {
        ...s,
        playlists: s.playlists.map((p) =>
          p.id === a.playlistId ? { ...p, videoIds: p.videoIds.filter((v) => v !== a.videoId), updatedAt: now } : p,
        ),
      };
    case 'moveInPlaylist':
      return {
        ...s,
        playlists: s.playlists.map((p) => {
          if (p.id !== a.playlistId) return p;
          const ids = [...p.videoIds];
          if (a.to < 0 || a.to >= ids.length) return p;
          const [m] = ids.splice(a.from, 1);
          ids.splice(a.to, 0, m);
          return { ...p, videoIds: ids, updatedAt: now };
        }),
      };
    case 'toggleFav':
      return { ...s, favorites: s.favorites.includes(a.id) ? s.favorites.filter((f) => f !== a.id) : [a.id, ...s.favorites] };
    case 'pushHistory':
      return { ...s, history: [{ videoId: a.id, at: now }, ...s.history.filter((h) => h.videoId !== a.id)].slice(0, 50) };
    case 'clearHistory':
      return { ...s, history: [] };
    case 'addSearch':
      return { ...s, recentSearches: [a.q, ...s.recentSearches.filter((x) => x !== a.q)].slice(0, 8) };
    case 'clearSearches':
      return { ...s, recentSearches: [] };
    case 'player':
      return { ...s, player: { ...s.player, ...a.patch } };
    case 'reset':
      return emptyData();
  }
}

interface Toast { id: string; text: string; icon: string; undo?: () => void }

interface Ctx {
  data: AppData;
  dispatch: (a: Action) => void;
  // Ações de alto nível
  /** queue: lista (IDs) em que o vídeo foi escolhido; sem ela usa a ordem da biblioteca. */
  play: (videoId: string, playlistId?: string | null, queue?: string[]) => void;
  /** Retorna true se avançou para outra faixa. */
  next: (auto?: boolean) => boolean;
  prev: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  createPlaylist: (name: string, description: string) => Playlist;
  deletePlaylistWithUndo: (id: string) => void;
  removeVideoWithUndo: (id: string) => void;
  toast: (text: string, icon?: string, undo?: () => void) => void;
  toasts: Toast[];
  dismissToast: (id: string) => void;
  // Modais
  modal: ModalState;
  openModal: (m: ModalState) => void;
  closeModal: () => void;
  storageOk: boolean;
}

export type ModalState =
  | null
  | { kind: 'addUrl'; playlistId?: string }
  | { kind: 'bulkAdd'; playlistId?: string }
  | { kind: 'playlist'; playlistId?: string; thenAddVideo?: string }
  | { kind: 'pickPlaylist'; videoId: string }
  | { kind: 'videoMenu'; videoId: string; playlistId?: string }
  | { kind: 'editTitle'; videoId: string }
  | { kind: 'confirm'; title: string; body: string; confirmLabel: string; onConfirm: () => void };

const C = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, load);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [modal, setModal] = useState<ModalState>(null);
  const [storageOk, setStorageOk] = useState(true);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      setStorageOk(true);
    } catch {
      setStorageOk(false);
    }
  }, [data]);

  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((text: string, icon = 'check_circle', undo?: () => void) => {
    const id = uid();
    setToasts((t) => [...t.slice(-2), { id, text, icon, undo }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), undo ? 6000 : 3200);
  }, []);

  /** Fila efetiva: ordem da playlist de contexto (ou a fila avulsa) */
  const queueFor = (d: AppData, playlistId: string | null): string[] => {
    if (playlistId) {
      const pl = d.playlists.find((p) => p.id === playlistId);
      if (pl) return pl.videoIds.filter((id) => d.videos[id]);
    }
    return d.player.queue.filter((id) => d.videos[id]);
  };

  const play = useCallback((videoId: string, playlistId: string | null = null, queueIds?: string[]) => {
    const d = dataRef.current;
    const ctx = playlistId ?? null;
    let queue: string[] = [];
    if (!ctx) {
      const library = Object.values(d.videos).sort((a, b) => b.addedAt - a.addedAt).map((v) => v.id);
      const base = (queueIds && queueIds.length ? queueIds : library).filter((id) => d.videos[id]);
      queue = base.includes(videoId) ? base : [videoId, ...base];
    }
    dispatch({ t: 'player', patch: { currentId: videoId, contextPlaylistId: ctx, queue } });
    dispatch({ t: 'pushHistory', id: videoId });
  }, []);

  const step = useCallback((dir: 1 | -1, auto: boolean): boolean => {
    const d = dataRef.current;
    const q = queueFor(d, d.player.contextPlaylistId);
    if (!q.length) return false;
    const cur = d.player.currentId ? q.indexOf(d.player.currentId) : -1;
    if (auto && d.player.repeat === 'one' && d.player.currentId) {
      // Reinicia o mesmo vídeo trocando a chave de reprodução
      dispatch({ t: 'player', patch: { currentId: d.player.currentId } });
      window.dispatchEvent(new CustomEvent('tokify:restart'));
      return true;
    }
    let nextIdx: number;
    if (d.player.shuffle && q.length > 1 && dir === 1) {
      do nextIdx = Math.floor(Math.random() * q.length);
      while (nextIdx === cur);
    } else {
      nextIdx = cur + dir;
      if (nextIdx >= q.length) {
        if (d.player.repeat === 'all' || !auto) nextIdx = 0;
        else return false; // fim da fila
      }
      if (nextIdx < 0) nextIdx = q.length - 1;
    }
    const id = q[nextIdx];
    dispatch({ t: 'player', patch: { currentId: id } });
    dispatch({ t: 'pushHistory', id });
    return true;
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      data,
      dispatch,
      play,
      next: (auto = false) => step(1, auto),
      prev: () => step(-1, false),
      toggleShuffle: () => dispatch({ t: 'player', patch: { shuffle: !dataRef.current.player.shuffle } }),
      cycleRepeat: () => {
        const order: RepeatMode[] = ['off', 'all', 'one'];
        const cur = dataRef.current.player.repeat;
        dispatch({ t: 'player', patch: { repeat: order[(order.indexOf(cur) + 1) % 3] } });
      },
      createPlaylist: (name, description) => {
        const now = Date.now();
        const playlist: Playlist = { id: uid(), name: name.trim(), description: description.trim(), videoIds: [], createdAt: now, updatedAt: now };
        dispatch({ t: 'createPlaylist', playlist });
        return playlist;
      },
      deletePlaylistWithUndo: (id) => {
        const pl = dataRef.current.playlists.find((p) => p.id === id);
        if (!pl) return;
        dispatch({ t: 'deletePlaylist', id });
        toast(`Playlist “${pl.name}” excluída`, 'delete', () => dispatch({ t: 'createPlaylist', playlist: pl }));
      },
      removeVideoWithUndo: (id) => {
        const d = dataRef.current;
        const v = d.videos[id];
        if (!v) return;
        const memberships = d.playlists.filter((p) => p.videoIds.includes(id)).map((p) => ({ pid: p.id, idx: p.videoIds.indexOf(id) }));
        const wasFav = d.favorites.includes(id);
        dispatch({ t: 'removeVideo', id });
        toast('Vídeo removido da biblioteca', 'delete', () => {
          dispatch({ t: 'addVideo', video: v });
          memberships.forEach(({ pid }) => dispatch({ t: 'addToPlaylist', playlistId: pid, videoId: id }));
          if (wasFav) dispatch({ t: 'toggleFav', id });
        });
      },
      toast,
      toasts,
      dismissToast,
      modal,
      openModal: setModal,
      closeModal: () => setModal(null),
      storageOk,
    }),
    [data, play, step, toast, toasts, dismissToast, modal, storageOk],
  );

  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error('useStore fora do StoreProvider');
  return c;
}

/** Fila atual como lista de vídeos (para "A seguir") */
export function useQueue() {
  const { data } = useStore();
  const { currentId, contextPlaylistId } = data.player;
  const ids = contextPlaylistId
    ? data.playlists.find((p) => p.id === contextPlaylistId)?.videoIds ?? []
    : data.player.queue;
  const list = ids.map((id) => data.videos[id]).filter(Boolean);
  const idx = currentId ? list.findIndex((v) => v.id === currentId) : -1;
  const upNext = idx >= 0 ? list[(idx + 1) % list.length] : undefined;
  return { list, idx, upNext: upNext && upNext.id !== currentId ? upNext : undefined };
}
