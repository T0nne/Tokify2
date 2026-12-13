/**
 * Integração com o TikTok usando apenas recursos públicos/oficiais:
 *  - oEmbed (https://www.tiktok.com/oembed) para título, autor e miniatura
 *  - Embed Player (https://www.tiktok.com/player/v1/{id}) para reprodução
 * Nada aqui baixa vídeo ou áudio.
 */
import type { Video } from '../types';

export interface ParsedLink {
  kind: 'full' | 'short';
  url: string;
  videoId?: string;
  username?: string;
}

const FULL_RE = /^https?:\/\/(?:www\.|m\.)?tiktok\.com\/@([\w.\-]+)\/video\/(\d{8,25})/i;
const SHORT_RE = /^https?:\/\/(?:vm\.|vt\.)tiktok\.com\/[\w-]+|^https?:\/\/(?:www\.)?tiktok\.com\/t\/[\w-]+/i;

export function extractUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s]+/i);
  return m ? m[0].replace(/[)\].,;]+$/, '') : null;
}

export function parseTikTokUrl(input: string): ParsedLink | null {
  const raw = extractUrl(input.trim()) ?? input.trim();
  const full = raw.match(FULL_RE);
  if (full) {
    return {
      kind: 'full',
      username: full[1],
      videoId: full[2],
      url: `https://www.tiktok.com/@${full[1]}/video/${full[2]}`,
    };
  }
  if (SHORT_RE.test(raw)) return { kind: 'short', url: raw.split('?')[0] };
  return null;
}

export const looksLikeTikTok = (s: string): boolean => /tiktok\.com/i.test(s);

export interface Resolved {
  video: Omit<Video, 'addedAt'>;
  /** true se título/miniatura vieram do oEmbed; false se só deu para ler a URL */
  hasMetadata: boolean;
}

interface OEmbed {
  title?: string;
  author_name?: string;
  author_unique_id?: string;
  thumbnail_url?: string;
  html?: string;
}

async function fetchOEmbed(url: string, signal?: AbortSignal): Promise<OEmbed | null> {
  try {
    const res = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`, { signal });
    if (!res.ok) return null;
    return (await res.json()) as OEmbed;
  } catch {
    return null;
  }
}

export class LinkError extends Error {}

interface ApiResult { videoId: string; username?: string; title?: string; thumbnail?: string; url: string }

/** Resolvedor no servidor (api/resolve.ts). Só existe quando o app é hospedado com a função; senão retorna null. */
async function fetchApi(url: string, signal?: AbortSignal): Promise<ApiResult | null> {
  try {
    const res = await fetch(`/api/resolve?url=${encodeURIComponent(url)}`, { signal });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    const d = (await res.json()) as ApiResult;
    return d.videoId ? d : null;
  } catch {
    return null;
  }
}

export async function resolveTikTok(input: string, signal?: AbortSignal): Promise<Resolved> {
  const parsed = parseTikTokUrl(input);
  if (!parsed) throw new LinkError('Isso não parece um link de vídeo do TikTok. Exemplo: tiktok.com/@usuario/video/123…');

  // 1) Servidor (resolve links curtos e evita bloqueios de CORS)
  const api = await fetchApi(parsed.url, signal);
  if (api) {
    const author = api.username ? `@${api.username}` : '@tiktok';
    return {
      hasMetadata: !!api.title || !!api.thumbnail,
      video: { id: api.videoId, url: api.url, title: api.title?.trim() || fallbackTitle(author), author, thumbnail: api.thumbnail },
    };
  }

  // 2) Direto do navegador (funciona para links completos quando o TikTok permite)
  const meta = await fetchOEmbed(parsed.url, signal);
  const idFromEmbed = meta?.html?.match(/data-video-id="(\d+)"/)?.[1];
  const videoId = parsed.videoId ?? idFromEmbed;

  if (!videoId) {
    throw new LinkError(
      'Este é um link curto (vt.tiktok.com) e este app, nesta hospedagem, não consegue abri-lo. Faça assim: abra o link, toque em Compartilhar › Copiar link de novo (ou copie o endereço da barra do navegador) para obter o endereço completo tiktok.com/@usuario/video/… e cole aqui.',
    );
  }

  const username = parsed.username ?? meta?.author_unique_id;
  const author = username ? `@${username}` : meta?.author_name ? meta.author_name : '@tiktok';
  const title = (meta?.title ?? '').trim();
  return {
    hasMetadata: !!meta,
    video: {
      id: videoId,
      url: username ? `https://www.tiktok.com/@${username}/video/${videoId}` : parsed.url,
      title: title || fallbackTitle(author),
      author,
      thumbnail: meta?.thumbnail_url,
    },
  };
}

/** Nome amigável quando o TikTok não informa o título. Nunca inventa um título real. */
export const fallbackTitle = (author?: string): string =>
  author && author !== '@tiktok' ? `Vídeo de ${author}` : 'Vídeo do TikTok';

/** true se o título é vazio/inválido ou é apenas o nome de reserva (ou seja, ainda vale tentar buscar o real). */
export const isFallbackTitle = (t?: string): boolean => {
  const v = (t ?? '').trim();
  return !v || /^(undefined|null)$/i.test(v) || /^Vídeo de @/.test(v) || v === 'Vídeo do TikTok';
};

export interface VideoMeta { title?: string; author?: string; thumbnail?: string }

/** Busca título/autor/miniatura atuais de um vídeo (servidor primeiro, depois oEmbed direto). null se nada voltou. */
export async function fetchVideoMeta(url: string, signal?: AbortSignal): Promise<VideoMeta | null> {
  const api = await fetchApi(url, signal);
  if (api) {
    return { title: api.title?.trim() || undefined, author: api.username ? `@${api.username}` : undefined, thumbnail: api.thumbnail };
  }
  const o = await fetchOEmbed(url, signal);
  if (!o) return null;
  return {
    title: o.title?.trim() || undefined,
    author: o.author_unique_id ? `@${o.author_unique_id}` : undefined,
    thumbnail: o.thumbnail_url,
  };
}

/** URL do player oficial. Os parâmetros são documentados em developers.tiktok.com/doc/embed-player */
export function playerSrc(videoId: string): string {
  const q = new URLSearchParams({
    autoplay: '1',
    controls: '1',
    progress_bar: '1',
    play_button: '1',
    volume_control: '1',
    fullscreen_button: '0',
    timestamp: '0',
    loop: '0',
    music_info: '0',
    description: '0',
    rel: '0',
    native_context_menu: '0',
  });
  return `https://www.tiktok.com/player/v1/${videoId}?${q.toString()}`;
}
