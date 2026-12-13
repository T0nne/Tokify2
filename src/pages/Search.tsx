import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '../lib/router';
import { useStore } from '../store/store';
import { LinkError, looksLikeTikTok, parseTikTokUrl, resolveTikTok, type Resolved } from '../lib/tiktok';
import { plural } from '../lib/format';
import { Button, EmptyState, Icon, PlaylistCover, SectionTitle, Thumb } from '../components/ui';
import { VideoRow } from '../components/VideoRow';

export default function Search() {
  const { data, dispatch, toast, openModal } = useStore();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Resolved | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);

  const isLink = looksLikeTikTok(q);

  // Resolve o link colado (debounce curto)
  useEffect(() => {
    setRes(null); setErr('');
    if (!isLink || !parseTikTokUrl(q)) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try { setRes(await resolveTikTok(q, ctl.signal)); }
      catch (e) { if ((e as Error).name !== 'AbortError') setErr(e instanceof LinkError ? e.message : 'Não foi possível ler o link.'); }
      finally { setBusy(false); }
    }, 350);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q, isLink]);

  // Ignora maiúsculas e acentos; cada palavra digitada precisa aparecer (ex.: "phonk brasil" acha "Phonk BRASIL")
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const term = norm(q).trim();
  const words = useMemo(() => term.split(/\s+/).filter(Boolean), [term]);
  const matches = (hay: string) => words.every((w) => norm(hay).includes(w));
  const videos = useMemo(() => (!words.length || isLink ? [] : Object.values(data.videos).filter((v) => matches(`${v.title} ${v.author}`)).sort((a, b) => b.addedAt - a.addedAt)), [data.videos, words, isLink]);
  const playlists = useMemo(() => (!words.length || isLink ? [] : data.playlists.filter((p) => matches(`${p.name} ${p.description}`))), [data.playlists, words, isLink]);

  const commit = () => { if (term && !isLink) dispatch({ t: 'addSearch', q: q.trim() }); };
  const already = res ? !!data.videos[res.video.id] : false;

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); commit(); }} role="search">
        <div className="relative flex items-center">
          <Icon name="search" className="absolute left-4 text-primary text-[22px]" />
          <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar vídeos, criadores ou colar link do TikTok…" className="w-full pl-12 pr-11 py-3 rounded-full bg-surface-container-high border border-primary text-on-surface placeholder-outline text-body-lg focus:outline-none focus:ring-1 focus:ring-primary" />
          {q && <button type="button" aria-label="Limpar busca" onClick={() => { setQ(''); input.current?.focus(); }} className="absolute right-3 w-8 h-8 rounded-full text-on-surface-variant hover:bg-surface-container-highest flex items-center justify-center"><Icon name="close" className="text-[18px]" /></button>}
        </div>
      </form>

      {isLink && (
        <section className="animate-fade-up rounded-xl bg-surface-container-low border border-outline-variant p-5 flex flex-col gap-4">
          <div className="inline-flex items-center gap-2 text-secondary text-label-md"><Icon name="link" className="text-[18px]" />Link do TikTok detectado</div>
          {busy && (
            <div className="flex gap-3 items-center" aria-busy="true">
              <div className="skeleton w-14 h-[72px] rounded-sm" />
              <div className="flex-1 flex flex-col gap-2"><div className="skeleton h-4 w-2/3 rounded" /><div className="skeleton h-3 w-1/3 rounded" /></div>
            </div>
          )}
          {err && <p role="alert" className="text-body-md text-error">{err}</p>}
          {res && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 animate-fade-in">
              <div className="flex gap-3 min-w-0 flex-1">
                <Thumb src={res.video.thumbnail} alt="" className="w-14 h-[72px] rounded-sm shrink-0" />
                <div className="min-w-0">
                  <p className="font-title text-title-md line-clamp-2">{res.video.title}</p>
                  <p className="text-body-md text-on-surface-variant">{res.video.author}</p>
                  {!res.hasMetadata && <p className="text-label-md text-on-surface-variant mt-1">Sem título/miniatura (o TikTok não respondeu). Você poderá renomear.</p>}
                </div>
              </div>
              <Button variant="primary" icon={already ? 'check' : 'add'} onClick={() => {
                dispatch({ t: 'addVideo', video: { ...res.video, addedAt: data.videos[res.video.id]?.addedAt ?? Date.now() } });
                toast(already ? 'Esse vídeo já está na biblioteca' : 'Adicionado à biblioteca');
                openModal({ kind: 'pickPlaylist', videoId: res.video.id });
              }}>{already ? 'Já salvo • escolher playlist' : 'Salvar'}</Button>
            </div>
          )}
        </section>
      )}

      {!term && (
        <>
          {data.recentSearches.length > 0 && (
            <section className="flex flex-col gap-4">
              <SectionTitle action={<button type="button" onClick={() => dispatch({ t: 'clearSearches' })} className="text-label-lg text-on-surface-variant hover:text-on-surface">Limpar</button>}>Buscas recentes</SectionTitle>
              <div className="flex flex-wrap gap-2.5">
                {data.recentSearches.map((s) => (
                  <button key={s} type="button" onClick={() => setQ(s)} className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-container border border-outline-variant hover:bg-surface-container-high text-label-lg transition-colors">
                    <Icon name="history" className="text-[16px] text-on-surface-variant" />{s}
                  </button>
                ))}
              </div>
            </section>
          )}
          <section className="rounded-lg bg-surface-container-lowest border border-outline-variant px-5 py-4 flex items-start gap-3">
            <Icon name="info" className="text-[20px] text-tertiary mt-0.5" />
            <p className="text-body-md text-on-surface-variant text-pretty">A busca filtra a sua biblioteca por título, criador e nome de playlist (sem diferenciar maiúsculas e acentos) e aceita links de vídeos do TikTok. O TikTok não oferece uma API pública para buscar vídeos por nome, então não há busca no catálogo deles.</p>
          </section>
          {data.playlists.length > 0 && (
            <section className="flex flex-col gap-4">
              <SectionTitle>Explorar suas playlists</SectionTitle>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {data.playlists.map((p) => (
                  <Link key={p.id} to={`/playlist/${p.id}`} className="relative overflow-hidden rounded-lg bg-surface-container border border-outline-variant p-4 h-32 flex flex-col justify-between hover:bg-surface-container-high transition-colors group active:scale-[0.98]">
                    <span className="font-headline text-title-lg relative z-10 line-clamp-2">{p.name}</span>
                    <span className="text-label-md text-on-surface-variant relative z-10">{plural(p.videoIds.length, 'vídeo', 'vídeos')}</span>
                    <PlaylistCover playlist={p} className="absolute -bottom-3 -right-3 w-20 h-20 rounded-md rotate-12 opacity-80 group-hover:rotate-6 transition-transform" />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {term && !isLink && (
        <>
          {playlists.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle>Playlists</SectionTitle>
              {playlists.map((p) => (
                <Link key={p.id} to={`/playlist/${p.id}`} onClick={commit} className="flex items-center gap-3 p-2 rounded-md hover:bg-surface-container transition-colors">
                  <PlaylistCover playlist={p} className="w-12 h-12 rounded-sm" />
                  <div><p className="font-title text-title-md">{p.name}</p><p className="text-label-md text-on-surface-variant">{plural(p.videoIds.length, 'vídeo', 'vídeos')}</p></div>
                </Link>
              ))}
            </section>
          )}
          <section className="flex flex-col gap-3">
            <SectionTitle>Vídeos</SectionTitle>
            {videos.length ? <div className="flex flex-col gap-1" onClick={commit}>{videos.map((v) => <VideoRow key={v.id} video={v} queue={videos.map((x) => x.id)} />)}</div>
              : playlists.length === 0 && <EmptyState icon="search_off" title="Nada encontrado" body={`Nenhum resultado para “${q.trim()}” na sua biblioteca. Para trazer um vídeo novo, cole o link dele aqui.`} />}
          </section>
        </>
      )}
    </>
  );
}
