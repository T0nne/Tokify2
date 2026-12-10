/**
 * Função serverless (Vercel): resolve links curtos do TikTok (vt./vm./tiktok.com/t/...)
 * seguindo os redirecionamentos no servidor e busca título/miniatura no oEmbed oficial.
 * Só aceita hosts *.tiktok.com (e valida cada redirecionamento) para evitar SSRF.
 */
const HOST_OK = /^(?:[a-z0-9-]+\.)*tiktok\.com$/i;
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

function assertTikTok(raw: string): URL {
  const u = new URL(raw);
  if (u.protocol !== 'https:' || !HOST_OK.test(u.hostname)) throw new Error('host');
  return u;
}

async function follow(start: string): Promise<string> {
  let cur = assertTikTok(start).toString();
  for (let i = 0; i < 6; i++) {
    const r = await fetch(cur, { redirect: 'manual', headers: { 'user-agent': UA, accept: 'text/html' } });
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) {
      cur = assertTikTok(new URL(loc, cur).toString()).toString();
      continue;
    }
    return cur;
  }
  throw new Error('redirects');
}

export async function GET(request: Request): Promise<Response> {
  const input = new URL(request.url).searchParams.get('url') ?? '';
  try {
    const finalUrl = await follow(input);
    const m = finalUrl.match(/tiktok\.com\/@([\w.\-]+)\/video\/(\d{8,25})/i);
    let videoId = m?.[2];
    let username = m?.[1];
    let title = '';
    let thumbnail: string | undefined;
    try {
      const o = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(finalUrl)}`, { headers: { 'user-agent': UA } });
      if (o.ok) {
        const d = (await o.json()) as { title?: string; thumbnail_url?: string; author_unique_id?: string; html?: string };
        title = d.title ?? '';
        thumbnail = d.thumbnail_url;
        username = username ?? d.author_unique_id;
        videoId = videoId ?? d.html?.match(/data-video-id="(\d+)"/)?.[1];
      }
    } catch { /* metadados são opcionais */ }
    if (!videoId) return json({ error: 'not_a_video' }, 422);
    return json({ videoId, username, title, thumbnail, url: username ? `https://www.tiktok.com/@${username}/video/${videoId}` : finalUrl });
  } catch {
    return json({ error: 'unresolvable' }, 422);
  }
}
