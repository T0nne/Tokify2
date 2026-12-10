import { useState } from 'react';
import { Link, navigate } from '../lib/router';
import { useStore } from '../store/store';
import { formatTime, plural, timeAgo } from '../lib/format';
import { Button, EmptyState, Icon, IconButton, PlaylistCover } from '../components/ui';
import { VideoRow } from '../components/VideoRow';

export default function PlaylistPage({ id }: { id: string }) {
  const { data, dispatch, play, openModal, deletePlaylistWithUndo } = useStore();
  const pl = data.playlists.find((p) => p.id === id);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  if (!pl) {
    return <EmptyState icon="search_off" title="Playlist não encontrada" body="Ela pode ter sido excluída." action={<Button onClick={() => navigate('/library')}>Ir para a biblioteca</Button>} />;
  }
  const videos = pl.videoIds.map((v) => data.videos[v]).filter(Boolean);
  const total = videos.reduce((s, v) => s + (v.duration ?? 0), 0);

  const playAll = (shuffle: boolean) => {
    if (!videos.length) return;
    dispatch({ t: 'player', patch: { shuffle } });
    const first = shuffle ? videos[Math.floor(Math.random() * videos.length)] : videos[0];
    play(first.id, pl.id);
    navigate('/player');
  };

  return (
    <>
      <Link to="/library" className="inline-flex items-center gap-1 text-label-lg text-on-surface-variant hover:text-on-surface w-fit"><Icon name="chevron_left" className="text-[20px]" />Biblioteca</Link>
      <section className="relative overflow-hidden rounded-xl bg-surface-container-low border border-outline-variant p-5 md:p-8 flex flex-col md:flex-row items-start md:items-end gap-5 md:gap-8">
        <div className="absolute -top-20 -left-16 w-80 h-80 rounded-full bg-electric-magenta/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 right-12 w-72 h-72 rounded-full bg-electric-violet/15 blur-3xl pointer-events-none" />
        <PlaylistCover playlist={pl} className="relative z-10 w-40 h-40 md:w-52 md:h-52 rounded-lg border border-outline-variant shadow-2xl shrink-0" />
        <div className="relative z-10 flex flex-col gap-3 flex-1 min-w-0">
          <span className="text-label-md text-secondary uppercase tracking-wider">Playlist pessoal</span>
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg break-words">{pl.name}</h1>
          {pl.description && <p className="text-body-lg text-on-surface-variant max-w-2xl text-pretty">{pl.description}</p>}
          <p className="text-label-md text-on-surface-variant">
            {plural(videos.length, 'vídeo', 'vídeos')}{total > 0 && ` • ${Math.max(1, Math.round(total / 60))} min`} • Atualizada {timeAgo(pl.updatedAt)}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button variant="primary" icon="play_arrow" fillIcon disabled={!videos.length} onClick={() => playAll(false)}>Tocar tudo</Button>
            <Button icon="shuffle" disabled={!videos.length} onClick={() => playAll(true)}>Aleatório</Button>
            <Button icon="add" onClick={() => openModal({ kind: 'addUrl', playlistId: pl.id })}>Adicionar vídeo</Button>
            <IconButton icon="edit" label="Editar playlist" onClick={() => openModal({ kind: 'playlist', playlistId: pl.id })} className="bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface" />
            <IconButton icon="delete" label="Excluir playlist" onClick={() => openModal({ kind: 'confirm', title: 'Excluir playlist?', body: `“${pl.name}” será excluída. Os vídeos continuam na sua biblioteca.`, confirmLabel: 'Excluir', onConfirm: () => { deletePlaylistWithUndo(pl.id); navigate('/library'); } })} className="bg-surface-container border border-outline-variant text-on-surface-variant hover:text-error" />
          </div>
        </div>
      </section>

      {videos.length === 0 ? (
        <EmptyState icon="video_library" title="Playlist vazia" body="Adicione um link do TikTok ou inclua vídeos que já estão na biblioteca." action={<Button variant="primary" icon="add_link" onClick={() => openModal({ kind: 'addUrl', playlistId: pl.id })}>Adicionar link</Button>} />
      ) : (
        <section className="flex flex-col gap-1" onDragEnd={() => { setDragFrom(null); setOver(null); }}>
          <div className="hidden md:flex items-center gap-3 px-3 py-2 border-b border-outline-variant text-label-md text-outline">
            <span className="w-[18px]" /><span className="w-7 text-center">#</span><span className="flex-1">Vídeo e som</span><span className="w-12 text-right">Duração</span><span className="w-[84px]" />
          </div>
          {videos.map((v, i) => (
            <VideoRow
              key={v.id}
              video={v}
              index={i}
              playlistId={pl.id}
              drag={{
                onStart: () => setDragFrom(i),
                onOver: () => setOver(i),
                onDrop: () => { if (dragFrom !== null && dragFrom !== i) dispatch({ t: 'moveInPlaylist', playlistId: pl.id, from: dragFrom, to: i }); setDragFrom(null); setOver(null); },
                over: over === i && dragFrom !== null && dragFrom !== i,
              }}
            />
          ))}
          <p className="px-3 pt-3 text-label-md text-outline md:hidden">Para reordenar, use “⋯ › Mover para cima/baixo”.</p>
          <p className="px-3 pt-3 text-label-md text-outline hidden md:block">Arraste pelo ícone ⋮⋮ para reordenar. Duração {formatTime(total || undefined)} (conhecida só após reproduzir cada vídeo).</p>
        </section>
      )}
    </>
  );
}
