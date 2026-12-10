export interface Video {
  id: string; // ID numérico do vídeo no TikTok
  url: string; // URL canônica
  title: string;
  author: string; // ex.: @phonk.vault
  thumbnail?: string;
  duration?: number; // segundos (descoberto durante a reprodução)
  addedAt: number;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  videoIds: string[];
  createdAt: number;
  updatedAt: number;
}

export type RepeatMode = 'off' | 'all' | 'one';

export interface PlayerPersist {
  currentId: string | null;
  contextPlaylistId: string | null;
  queue: string[]; // ordem original
  shuffle: boolean;
  repeat: RepeatMode;
}

export interface AppData {
  version: 1;
  videos: Record<string, Video>;
  playlists: Playlist[];
  favorites: string[];
  history: { videoId: string; at: number }[];
  recentSearches: string[];
  player: PlayerPersist;
}
