import { isNative, nativeSave } from './native';
import type { AppData, Playlist, Video } from '../types';

/** Formato do arquivo de backup do Tokify (JSON). */
export const BACKUP_FORMAT = 'tokify-backup';
export const BACKUP_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  videos: Video[];
  playlists: { name: string; description: string; videoIds: string[]; createdAt?: number }[];
}

/** Monta o arquivo com todas as playlists e os vídeos usados por elas (e os da biblioteca). */
export function buildBackup(data: AppData): BackupFile {
  const usedIds = new Set<string>(Object.keys(data.videos));
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    videos: [...usedIds].map((id) => data.videos[id]).filter(Boolean),
    playlists: data.playlists.map((p) => ({ name: p.name, description: p.description, videoIds: p.videoIds, createdAt: p.createdAt })),
  };
}

export function backupFilename(): string {
  return `tokify-biblioteca-${new Date().toISOString().slice(0, 10)}.json`;
}

const isStr = (x: unknown): x is string => typeof x === 'string';

/** Lê e valida o arquivo. Lança Error com mensagem em português se não for um backup do Tokify. */
export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('Esse arquivo não é um JSON válido.'); }
  const f = raw as Partial<BackupFile> | null;
  if (!f || typeof f !== 'object' || f.format !== BACKUP_FORMAT) throw new Error('Esse arquivo não é um backup do Tokify.');
  if (f.version !== BACKUP_VERSION) throw new Error('Versão de backup não suportada.');
  if (!Array.isArray(f.videos) || !Array.isArray(f.playlists)) throw new Error('Backup incompleto.');

  const videos: Video[] = [];
  for (const v of f.videos) {
    if (!v || !isStr(v.id) || !isStr(v.url)) continue; // ignora entradas inválidas
    videos.push({
      id: v.id,
      url: v.url,
      title: isStr(v.title) && v.title.trim() ? v.title : 'Vídeo do TikTok',
      author: isStr(v.author) ? v.author : '@tiktok',
      thumbnail: isStr(v.thumbnail) ? v.thumbnail : undefined,
      addedAt: typeof v.addedAt === 'number' ? v.addedAt : Date.now(),
    });
  }

  const playlists = f.playlists
    .filter((p) => p && isStr(p.name) && Array.isArray(p.videoIds))
    .map((p) => ({
      name: p.name.trim() || 'Playlist importada',
      description: isStr(p.description) ? p.description : '',
      videoIds: p.videoIds.filter(isStr),
      createdAt: typeof p.createdAt === 'number' ? p.createdAt : undefined,
    }));

  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: isStr(f.exportedAt) ? f.exportedAt : '', videos, playlists };
}

/** Nome livre na biblioteca: "Foco" vira "Foco (2)" se já existir. */
export function freeName(name: string, existing: Playlist[]): string {
  const taken = new Set(existing.map((p) => p.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  let n = 2;
  while (taken.has(`${name} (${n})`.toLowerCase())) n++;
  return `${name} (${n})`;
}

/** Baixa ou compartilha o arquivo. Usa o compartilhamento nativo quando existe (Android). */
export async function saveBackupFile(text: string, filename: string): Promise<void> {
  if (isNative()) { nativeSave(filename, text); return; }
  const file = new File([text], filename, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Backup do Tokify' });
      return;
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return; // usuário cancelou o compartilhamento
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
