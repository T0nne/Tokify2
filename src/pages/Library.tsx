import { useMemo } from 'react';
import { Link, navigate } from '../lib/router';
import { useStore } from '../store/store';
import { plural, timeAgo } from '../lib/format';
import { Button, EmptyState, PlaylistCover } from '../components/ui';
import { VideoRow } from '../components/VideoRow';

type Tab = 'playlists' | 'videos' | 'liked' | 'recent';
const TABS: { id: Tab; label: string; to: string }[] = [
  { id: 'playlists', label: 'Playlists', to: '/library' },
  { id: 'videos', label: 'Vídeos', to: '/library/videos' },
  { id: 'liked', label: 'Favoritos', to: '/liked' },
  { id: 'recent', label: 'Recentes', to: '/recent' },
];

export default function Library({ tab }: { tab: Tab }) {
  const { data, openModal, dispatch, play } = useStore();
  const all = useMemo(() => Object.values(data.videos).sort((a, b) => b.addedAt - a.addedAt), [data.videos]);
  const liked = data.favorites.map((id) => data.videos[id]).filter(Boolean);
  const recent = data.history.map((h) => ({ v: data.videos[h.videoId], at: h.at })).filter((x) => x.v);

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-headline text-headline-lg">Sua biblioteca</h1>
        <Button icon="add" onClick={() => openModal({ kind: 'playlist' })}>Nova playlist</Button>
      </div>
      <div role="tablist" className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
        {TABS.map((t) => (
          <Link key={t.id} to={t.to} role="tab" aria-selected={tab === t.id} className={`px-4 py-2 rounded-full text-label-lg whitespace-nowrap transition-colors ${tab === t.id ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container border border-outline-variant hover:bg-surface-container-high'}`}>{t.label}</Link>
        ))}
      </div>

      {tab === 'playlists' && (data.playlists.length === 0
        ? <EmptyState icon="queue_music" title="Nenhuma playlist" body="Crie sua primeira playlist e depois adicione vídeos a ela." action={<Button variant="primary" icon="add" onClick={() => openModal({ kind: 'playlist' })}>Criar playlist</Button>} />
        : <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {data.playlists.map((p, i) => (
              <Link key={p.id} to={`/playlist/${p.id}`} style={{ animationDelay: `${i * 40}ms` }} className="animate-fade-up p-3 rounded-lg bg-surface-container border border-outline-variant hover:bg-surface-container-high transition-colors flex flex-col gap-3 active:scale-[0.98]">
                <PlaylistCover playlist={p} className="aspect-square w-full rounded-md" />
                <div className="min-w-0">
                  <h3 className="font-title text-title-md truncate">{p.name}</h3>
                  <p className="text-body-md text-on-surface-variant">{plural(p.videoIds.length, 'vídeo', 'vídeos')}</p>
                </div>
              </Link>
            ))}
          </div>)}

      {tab === 'videos' && (all.length === 0
        ? <EmptyState icon="video_library" title="Nenhum vídeo salvo" body="Adicione links do TikTok para montar sua biblioteca." action={<Button variant="primary" icon="add_link" onClick={() => openModal({ kind: 'addUrl' })}>Adicionar link</Button>} />
        : <div className="flex flex-col gap-1">{all.map((v, i) => <VideoRow key={v.id} video={v} index={i} queue={all.map((x) => x.id)} />)}</div>)}

      {tab === 'liked' && (liked.length === 0
        ? <EmptyState icon="favorite" title="Sem favoritos ainda" body="Toque no coração de qualquer vídeo para guardá-lo aqui." />
        : <>
            <div><Button variant="primary" icon="play_arrow" fillIcon onClick={() => { play(liked[0].id, null, liked.map((v) => v.id)); navigate('/player'); }}>Tocar favoritos</Button></div>
            <div className="flex flex-col gap-1">{liked.map((v, i) => <VideoRow key={v.id} video={v} index={i} queue={liked.map((x) => x.id)} />)}</div>
          </>)}

      {tab === 'recent' && (recent.length === 0
        ? <EmptyState icon="history" title="Nada tocado ainda" body="Os vídeos que você reproduzir aparecem aqui." />
        : <>
            <div><Button icon="delete_sweep" onClick={() => openModal({ kind: 'confirm', title: 'Limpar histórico?', body: 'Os vídeos continuam na biblioteca; só o histórico de reprodução é apagado.', confirmLabel: 'Limpar', onConfirm: () => dispatch({ t: 'clearHistory' }) })}>Limpar histórico</Button></div>
            <div className="flex flex-col gap-1">
              {recent.map(({ v, at }) => (
                <div key={v.id} className="flex flex-col"><span className="px-3 pt-2 text-label-md text-outline">{timeAgo(at)}</span><VideoRow video={v} queue={recent.map((x) => x.v.id)} /></div>
              ))}
            </div>
          </>)}
    </>
  );
}
