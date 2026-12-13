import { useMemo, useState } from 'react';
import { Link, navigate } from '../lib/router';
import { useStore } from '../store/store';
import { plural, timeAgo } from '../lib/format';
import { Button, EmptyState, Icon, PlaylistCover, SectionTitle, Thumb } from '../components/ui';
import { VideoCard } from '../components/VideoRow';

/** Filtros por palavra-chave do título/autor (derivados dos seus próprios vídeos). */
const TAGS: { label: string; re: RegExp }[] = [
  { label: 'Phonk', re: /phonk|drift/i },
  { label: 'Baile Funk', re: /funk|montagem|automotiva/i },
  { label: 'Sped Up', re: /sped.?up|speed/i },
  { label: 'Slowed + Reverb', re: /slowed|reverb/i },
  { label: 'Anime', re: /anime|amv/i },
];

export default function Home() {
  const { data, openModal, play } = useStore();
  const [tag, setTag] = useState('Todos');
  const all = useMemo(() => Object.values(data.videos).sort((a, b) => b.addedAt - a.addedAt), [data.videos]);
  const recent = data.history.map((h) => data.videos[h.videoId]).filter(Boolean).slice(0, 8);
  const activeTags = TAGS.filter((t) => all.some((v) => t.re.test(`${v.title} ${v.author}`)));
  const filter = TAGS.find((t) => t.label === tag);
  const shown = (filter ? all.filter((v) => filter.re.test(`${v.title} ${v.author}`)) : all).slice(0, 6);
  const resumeId = data.player.currentId && data.videos[data.player.currentId] ? data.player.currentId : recent[0]?.id;
  const resume = resumeId ? data.videos[resumeId] : undefined;
  const hour = new Date().getHours();
  const session = hour < 6 ? 'Sessão da madrugada' : hour < 12 ? 'Sessão da manhã' : hour < 18 ? 'Sessão da tarde' : 'Sessão da noite';
  const featured = data.playlists[0];

  return (
    <>
      <section className="relative overflow-hidden rounded-xl bg-surface-container-low border border-outline-variant p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-electric-magenta/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 left-1/3 w-72 h-72 rounded-full bg-electric-violet/15 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col gap-3 max-w-xl">
          <span className="text-label-md text-primary uppercase tracking-wider">{session}</span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-balance">Your sound. Your world.</h1>
          <p className="text-body-lg text-on-surface-variant text-pretty">Transforme seus vídeos favoritos do TikTok, edits acelerados e sons virais em playlists pessoais.</p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {resume ? (
              <Button variant="primary" icon="play_arrow" fillIcon onClick={() => { play(resume.id, data.player.contextPlaylistId); navigate('/player'); }}>Continuar ouvindo</Button>
            ) : (
              <Button variant="primary" icon="add_link" onClick={() => openModal({ kind: 'addUrl' })}>Adicionar primeiro vídeo</Button>
            )}
            <Button icon="search" onClick={() => navigate('/search')}>Colar link do TikTok</Button>
          </div>
        </div>
        {featured && (
          <Link to={`/playlist/${featured.id}`} className="relative z-10 flex items-center gap-4 bg-surface-container/90 border border-outline-variant rounded-lg p-4 shrink-0 hover:bg-surface-container-high transition-colors">
            <PlaylistCover playlist={featured} className="w-20 h-20 rounded-md" />
            <div className="flex flex-col gap-1 min-w-0">
              <span className="text-label-md text-secondary">Coleção em destaque</span>
              <h2 className="font-headline text-title-lg truncate">{featured.name}</h2>
              <p className="text-body-md text-on-surface-variant">{plural(featured.videoIds.length, 'vídeo', 'vídeos')} • {timeAgo(featured.updatedAt)}</p>
            </div>
          </Link>
        )}
      </section>

      {all.length === 0 && data.playlists.length === 0 ? (
        <EmptyState icon="library_add" title="Sua biblioteca está vazia" body="Cole o link de um vídeo do TikTok para começar. Depois é só organizar em playlists e favoritar o que mais curtir." action={<Button variant="primary" icon="add_link" onClick={() => openModal({ kind: 'addUrl' })}>Adicionar vídeo</Button>} />
      ) : (
        <>
          <section className="flex flex-col gap-4">
            <SectionTitle action={<Link to="/library" className="text-label-lg text-on-surface-variant hover:text-primary transition-colors">Ver tudo</Link>}>Suas playlists</SectionTitle>
            {data.playlists.length === 0 ? (
              <EmptyState icon="queue_music" title="Nenhuma playlist ainda" body="Crie uma playlist para agrupar vídeos por clima, artista ou edit." action={<Button icon="add" onClick={() => openModal({ kind: 'playlist' })}>Criar playlist</Button>} />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.playlists.slice(0, 6).map((p) => (
                  <Link key={p.id} to={`/playlist/${p.id}`} className="p-3 rounded-lg bg-surface-container border border-outline-variant hover:bg-surface-container-high transition-colors duration-card-hover flex items-center gap-4 group active:scale-[0.98]">
                    <PlaylistCover playlist={p} className="w-16 h-16 rounded-md shrink-0" />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-title text-title-md truncate">{p.name}</h3>
                      <p className="text-body-md text-on-surface-variant">{plural(p.videoIds.length, 'vídeo', 'vídeos')}</p>
                    </div>
                    <Icon name="chevron_right" className="text-on-surface-variant md:opacity-0 group-hover:opacity-100 transition-opacity" />
                  </Link>
                ))}
              </div>
            )}
          </section>

          {recent.length > 0 && (
            <section className="flex flex-col gap-4">
              <SectionTitle action={<Link to="/recent" className="text-label-lg text-on-surface-variant hover:text-primary transition-colors">Histórico</Link>}>Tocados recentemente</SectionTitle>
              <div className="flex md:grid md:grid-cols-4 gap-4 overflow-x-auto md:overflow-visible no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 snap-x">
                {recent.slice(0, 4).map((v) => <div key={v.id} className="w-44 md:w-auto shrink-0 md:shrink snap-start"><VideoCard video={v} /></div>)}
              </div>
            </section>
          )}

          {all.length > 0 && (
            <section className="flex flex-col gap-4">
              <SectionTitle action={<button type="button" onClick={() => openModal({ kind: 'addUrl' })} className="text-label-lg text-primary hover:underline">Adicionar</button>}>Adicionados recentemente</SectionTitle>
              {activeTags.length > 0 && (
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
                  {['Todos', ...activeTags.map((t) => t.label)].map((l) => (
                    <button key={l} type="button" onClick={() => setTag(l)} aria-pressed={tag === l} className={`px-4 py-2 rounded-full text-label-lg whitespace-nowrap transition-colors ${tag === l ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container border border-outline-variant hover:bg-surface-container-high'}`}>{l}</button>
                  ))}
                </div>
              )}
              <div className="rounded-lg bg-surface-container border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                {shown.map((v) => (
                  <button key={v.id} type="button" onClick={() => { play(v.id, null, shown.map((x) => x.id)); navigate('/player'); }} className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-surface-container-high transition-colors text-left">
                    <div className="flex items-center gap-3 min-w-0">
                      <Thumb src={v.thumbnail} alt="" className="w-11 h-11 rounded-sm shrink-0" />
                      <div className="min-w-0">
                        <p className="font-title text-title-md truncate">{v.title}</p>
                        <p className="text-body-md text-on-surface-variant truncate">{v.author} • {timeAgo(v.addedAt)}</p>
                      </div>
                    </div>
                    <span className="w-9 h-9 rounded-full bg-surface-container-highest flex items-center justify-center shrink-0"><Icon name="play_arrow" fill className="text-[18px]" /></span>
                  </button>
                ))}
                {shown.length === 0 && <p className="px-4 py-6 text-body-md text-on-surface-variant">Nenhum vídeo nesse filtro.</p>}
              </div>
            </section>
          )}
        </>
      )}
    </>
  );
}
