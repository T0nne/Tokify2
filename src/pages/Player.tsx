import { useEffect, useRef } from 'react';
import { Link, navigate } from '../lib/router';
import { useQueue, useStore } from '../store/store';
import { usePlayer } from '../store/player';
import { formatTime } from '../lib/format';
import { Button, EmptyState, FavButton, Icon, IconButton, Thumb } from '../components/ui';
import { Transport } from '../components/Layout';
import { VideoRow } from '../components/VideoRow';

export default function PlayerPage() {
  const { data, openModal, next } = useStore();
  const p = usePlayer();
  const { list, upNext } = useQueue();
  const slot = useRef<HTMLDivElement>(null);
  const cur = data.player.currentId ? data.videos[data.player.currentId] : undefined;
  const ctxPl = data.player.contextPlaylistId ? data.playlists.find((x) => x.id === data.player.contextPlaylistId) : undefined;

  useEffect(() => {
    p.setSlot(slot.current);
    return () => p.setSlot(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.id]);

  if (!cur) {
    return <EmptyState icon="play_circle" title="Nada tocando" body="Escolha um vídeo na biblioteca ou em uma playlist para começar." action={<Button variant="primary" onClick={() => navigate('/library')}>Abrir biblioteca</Button>} />;
  }
  const pct = p.duration ? Math.min(100, (p.time / p.duration) * 100) : 0;

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => history.length > 1 ? history.back() : navigate('/')} className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-container border border-outline-variant hover:bg-surface-container-high transition-colors text-label-lg min-w-0">
          <Icon name="keyboard_arrow_down" className="text-[18px]" />
          <span className="truncate">{ctxPl ? `Voltar para ${ctxPl.name}` : 'Voltar'}</span>
        </button>
        <span className="hidden sm:inline px-3 py-1.5 rounded-full bg-surface-container border border-outline-variant text-secondary text-label-md">Player oficial do TikTok</span>
      </div>

      <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-8 lg:gap-12">
        <div className="w-full max-w-[340px] shrink-0 flex flex-col gap-3">
          <div ref={slot} className="relative w-full aspect-[9/16] rounded-xl overflow-hidden bg-surface-container border border-outline-variant shadow-2xl">
            <Thumb src={cur.thumbnail} alt="" className="absolute inset-0 w-full h-full opacity-40" />
          </div>
          <div className="min-h-[44px] text-center" aria-live="polite">
            {!p.armed && (
              <Button variant="primary" icon="play_arrow" fillIcon onClick={p.toggle}>Tocar</Button>
            )}
            {p.armed && !p.ready && !p.loadTimedOut && !p.error && <span className="inline-flex items-center gap-2 text-label-md text-on-surface-variant"><span className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />Carregando player do TikTok…</span>}
            {p.armed && p.blocked && !p.error && (
              <div className="flex flex-col items-center gap-2 animate-fade-in">
                <p className="text-label-md text-on-surface-variant text-pretty">O navegador bloqueou o início automático. Toque no vídeo (ou em Tocar) para continuar.</p>
                <Button variant="primary" icon="play_arrow" fillIcon onClick={p.toggle} className="!py-1.5">Tocar</Button>
              </div>
            )}
            {p.armed && p.loadTimedOut && !p.error && (
              <div className="flex flex-col items-center gap-2 animate-fade-in">
                <p className="text-label-md text-on-surface-variant text-pretty">O TikTok está demorando para responder.</p>
                <div className="flex gap-2">
                  <Button icon="refresh" onClick={p.reload} className="!py-1.5">Tentar de novo</Button>
                  <a href={cur.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-primary-container text-on-primary-container text-label-lg"><Icon name="open_in_new" className="text-[18px]" />Abrir no TikTok</a>
                </div>
              </div>
            )}
            {p.error && (
              <div className="flex flex-col items-center gap-2 animate-fade-in">
                <p role="alert" className="text-label-md text-on-surface-variant text-pretty">{p.error}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button icon="refresh" onClick={p.reload} className="!py-1.5">Tentar de novo</Button>
                  <Button icon="skip_next" onClick={p.skip} className="!py-1.5">Pular</Button>
                  <a href={cur.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-primary-container text-on-primary-container text-label-lg"><Icon name="open_in_new" className="text-[18px]" />Abrir no TikTok</a>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-6 w-full max-w-md">
          <div className="flex flex-col gap-2">
            <span className="text-label-md text-secondary uppercase tracking-wider">{ctxPl ? `Tocando da playlist • ${ctxPl.name}` : 'Tocando da biblioteca'}</span>
            <h1 className="font-headline text-headline-lg md:text-display-lg text-balance line-clamp-4">{cur.title}</h1>
            <p className="text-body-lg text-on-surface-variant">Criador: <span className="text-on-surface font-semibold">{cur.author}</span></p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <FavPill />
            <Button icon="playlist_add" onClick={() => openModal({ kind: 'pickPlaylist', videoId: cur.id })}>Playlist</Button>
            <a href={cur.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-surface-container border border-outline-variant hover:bg-surface-container-high text-label-lg transition-colors"><Icon name="open_in_new" className="text-[18px]" />TikTok</a>
            <IconButton icon={p.muted ? 'volume_off' : 'volume_up'} label={p.muted ? 'Ativar som' : 'Silenciar'} onClick={p.toggleMute} className="bg-surface-container border border-outline-variant" />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            {p.hasProgress && p.duration > 0 ? (
              <>
                <input type="range" aria-label="Posição do vídeo" min={0} max={Math.floor(p.duration)} step={1} value={Math.floor(p.time)} onChange={(e) => p.seek(Number(e.target.value))}
                  className="w-full h-2 appearance-none rounded-full cursor-pointer accent-electric-magenta" style={{ background: `linear-gradient(90deg,#FF2A85 ${pct}%,#292931 ${pct}%)` }} />
                <div className="flex justify-between font-mono text-mono-sm text-on-surface-variant tabular-nums"><span>{formatTime(p.time)}</span><span>{formatTime(p.duration)}</span></div>
              </>
            ) : (
              <p className="text-label-md text-on-surface-variant">{!p.armed ? 'Toque em Tocar para iniciar.' : p.ready ? 'O player ainda não informou o tempo deste vídeo.' : 'Aguardando o player…'}</p>
            )}
          </div>

          <Transport />

          {upNext && (
            <div className="p-4 rounded-lg bg-surface-container border border-outline-variant flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <Thumb src={upNext.thumbnail} alt="" className="w-11 h-11 rounded-sm shrink-0" />
                <div className="min-w-0"><span className="text-label-md text-outline">A seguir</span><p className="font-title text-title-md truncate">{upNext.title}</p><p className="text-body-md text-on-surface-variant truncate">{upNext.author}</p></div>
              </div>
              <Button onClick={() => next()} className="!px-4 !py-1.5">Pular</Button>
            </div>
          )}

          <details className="rounded-lg bg-surface-container-lowest border border-outline-variant px-4 py-3 text-body-md text-on-surface-variant">
            <summary className="cursor-pointer text-label-lg text-on-surface select-none">Sobre a reprodução</summary>
            <ul className="mt-3 flex flex-col gap-2 list-disc pl-5 text-pretty">
              <li>O vídeo toca no player oficial do TikTok; o Tokify não baixa nem extrai áudio.</li>
              <li>Navegadores podem exigir um toque para iniciar o som; se não começar sozinho, toque no vídeo.</li>
              <li>Reprodução com a tela bloqueada ou em outro app não é garantida: depende do navegador e do TikTok.</li>
              <li>Vídeos privados, removidos ou com incorporação desativada não tocam; use “Abrir no TikTok”.</li>
            </ul>
          </details>
        </div>
      </div>

      {list.length > 1 && (
        <section className="flex flex-col gap-2 max-w-3xl">
          <h2 className="font-headline text-headline-md">Fila</h2>
          <div className="flex flex-col gap-1">{list.map((v, i) => <VideoRow key={v.id} video={v} index={i} playlistId={ctxPl?.id} />)}</div>
        </section>
      )}
      {ctxPl && <Link to={`/playlist/${ctxPl.id}`} className="text-label-lg text-primary hover:underline w-fit">Ver playlist “{ctxPl.name}”</Link>}
    </>
  );
}

function FavPill() {
  const { data } = useStore();
  const v = data.player.currentId ? data.videos[data.player.currentId] : undefined;
  if (!v) return null;
  const on = data.favorites.includes(v.id);
  return (
    <span className={`inline-flex items-center gap-1 pr-4 rounded-full bg-surface-container border border-outline-variant ${on ? 'text-electric-magenta' : 'text-on-surface'}`}>
      <FavButton video={v} />
      <span className="text-label-lg">{on ? 'Favoritado' : 'Favoritar'}</span>
    </span>
  );
}
