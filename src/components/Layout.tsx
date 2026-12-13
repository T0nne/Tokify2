import { type ReactNode } from 'react';
import { Link, navigate, useRoute } from '../lib/router';
import { useQueue, useStore } from '../store/store';
import { usePlayer } from '../store/player';
import { formatTime, plural } from '../lib/format';
import { Button, FavButton, Icon, PlaylistCover, Thumb } from './ui';

const NAV = [
  { to: '/', icon: 'home', label: 'Início', match: (r: string) => r === '/' },
  { to: '/search', icon: 'search', label: 'Buscar', match: (r: string) => r.startsWith('/search') },
  { to: '/library', icon: 'library_music', label: 'Biblioteca', match: (r: string) => r.startsWith('/library') || r.startsWith('/playlist') },
  { to: '/liked', icon: 'favorite', label: 'Favoritos', match: (r: string) => r === '/liked' },
  { to: '/recent', icon: 'history', label: 'Recentes', match: (r: string) => r === '/recent' },
];

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-3 rounded-md">
      <div className="w-9 h-9 rounded-md bg-gradient-to-br from-electric-magenta to-electric-violet flex items-center justify-center shrink-0">
        <svg className="w-5 h-5 text-on-primary-container" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 5v10.55A4 4 0 1 0 11 19V9h6V5H9z" /></svg>
      </div>
      <div className="flex flex-col leading-tight">
        <span className="font-headline text-title-lg tracking-tight">TOKIFY</span>
        <span className="text-label-md text-on-surface-variant hidden md:block">Your sound. Your world.</span>
      </div>
    </Link>
  );
}

function Sidebar() {
  const route = useRoute();
  const { data, openModal } = useStore();
  return (
    <aside className="hidden md:flex fixed inset-y-0 left-0 w-64 bg-surface-container-lowest border-r border-outline-variant flex-col pb-[100px] z-30">
      <div className="p-5 flex flex-col gap-6 overflow-y-auto no-scrollbar flex-1">
        <Logo />
        <nav aria-label="Navegação principal">
          <ul className="flex flex-col gap-1">
            {NAV.map((n) => {
              const on = n.match(route);
              return (
                <li key={n.to}>
                  <Link to={n.to} aria-current={on ? 'page' : undefined} className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-label-lg transition-colors duration-state-change ${on ? 'bg-surface-container-high text-on-surface' : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'}`}>
                    <Icon name={n.icon} fill={on} className={`text-[20px] ${on ? 'text-electric-magenta' : ''}`} />
                    {n.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="pt-4 border-t border-outline-variant flex flex-col gap-3">
          <Button icon="add" onClick={() => openModal({ kind: 'playlist' })} className="w-full">Criar playlist</Button>
          <div className="flex items-center justify-between px-2 pt-2">
            <span className="text-label-md text-outline">Minhas playlists</span>
            <span className="font-mono text-mono-sm text-outline">{data.playlists.length}</span>
          </div>
          <ul className="flex flex-col gap-1">
            {data.playlists.map((p) => {
              const on = route === `/playlist/${p.id}`;
              return (
                <li key={p.id}>
                  <Link to={`/playlist/${p.id}`} className={`flex items-center gap-3 px-2 py-1.5 rounded-md transition-colors ${on ? 'bg-surface-container-high' : 'hover:bg-surface-container'}`}>
                    <PlaylistCover playlist={p} className="w-9 h-9 rounded-sm shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className={`text-body-md truncate ${on ? 'text-primary' : ''}`}>{p.name}</p>
                      <p className="text-label-md text-on-surface-variant">{plural(p.videoIds.length, 'vídeo', 'vídeos')}</p>
                    </div>
                  </Link>
                </li>
              );
            })}
            {data.playlists.length === 0 && <li className="px-2 text-label-md text-on-surface-variant">Nenhuma playlist ainda.</li>}
          </ul>
        </div>
      </div>
    </aside>
  );
}

function TabBar() {
  const route = useRoute();
  const tabs = [NAV[0], NAV[1], NAV[2], NAV[3]];
  return (
    <nav aria-label="Navegação principal" className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface-container-lowest/95 backdrop-blur border-t border-outline-variant safe-bottom">
      <ul className="grid grid-cols-4 h-14">
        {tabs.map((n) => {
          const on = n.match(route);
          return (
            <li key={n.to}>
              <Link to={n.to} aria-current={on ? 'page' : undefined} className={`h-full flex flex-col items-center justify-center gap-0.5 text-label-md transition-colors ${on ? 'text-on-surface' : 'text-on-surface-variant'}`}>
                <Icon name={n.icon} fill={on} className={`text-[24px] transition-transform ${on ? 'text-electric-magenta scale-110' : ''}`} />
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function MiniPlayer() {
  const route = useRoute();
  const { data, next, prev } = useStore();
  const p = usePlayer();
  const cur = data.player.currentId ? data.videos[data.player.currentId] : undefined;
  if (!cur || route === '/player') return null;
  const pct = p.hasProgress && p.duration ? Math.min(100, (p.time / p.duration) * 100) : 0;
  return (
    <footer className="fixed z-40 inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] md:bottom-0 md:h-[84px] bg-surface-container-low border-t border-outline-variant animate-sheet-up">
      {p.hasProgress && <div className="md:hidden absolute top-0 left-0 h-0.5 bg-gradient-to-r from-electric-magenta to-electric-violet" style={{ width: `${pct}%` }} />}
      <div className="h-16 md:h-full px-3 md:px-6 flex items-center gap-3 md:gap-6">
        <button type="button" onClick={() => navigate('/player')} className="flex items-center gap-3 min-w-0 flex-1 md:flex-none md:w-72 text-left" aria-label="Abrir player">
          <Thumb src={cur.thumbnail} alt="" className="w-11 h-11 md:w-12 md:h-12 rounded-md border border-outline-variant shrink-0" />
          <div className="min-w-0">
            <p className="font-title text-title-md truncate">{cur.title}</p>
            <div className="flex items-center gap-2">
              <span className={`text-body-md truncate ${p.blocked || p.error ? 'text-primary' : 'text-on-surface-variant'}`}>{p.error ? 'Erro • toque para abrir' : p.blocked ? 'Toque ▶ para continuar' : cur.author}</span>
              <span className="hidden md:inline px-1.5 py-0.5 rounded-sm bg-surface-container-high text-secondary text-label-md shrink-0">TikTok</span>
            </div>
          </div>
        </button>
        <div className="hidden md:flex flex-col items-center gap-1.5 flex-1 max-w-xl">
          <Transport compact />
          <div className="w-full flex items-center gap-3">
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums w-9 text-right">{p.hasProgress ? formatTime(p.time) : '—:—'}</span>
            <div className="flex-1 h-1.5 rounded-full bg-surface-container-highest overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-electric-magenta to-electric-violet transition-[width] duration-300" style={{ width: `${pct}%` }} />
            </div>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums w-9">{p.duration ? formatTime(p.duration) : '—:—'}</span>
          </div>
        </div>
        <div className="md:hidden flex items-center">
          <button type="button" aria-label="Anterior" onClick={prev} className="w-10 h-10 flex items-center justify-center"><Icon name="skip_previous" fill className="text-[26px]" /></button>
          <PlayPause size={40} />
          <button type="button" aria-label="Próximo" onClick={() => next()} className="w-10 h-10 flex items-center justify-center"><Icon name="skip_next" fill className="text-[26px]" /></button>
        </div>
        <div className="hidden md:flex items-center justify-end gap-3 w-72 shrink-0">
          <FavButton video={cur} />
          <a href={cur.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-high border border-outline-variant text-on-surface-variant hover:text-on-surface text-label-md transition-colors">
            <Icon name="open_in_new" className="text-[16px]" />Abrir TikTok
          </a>
          <Link to="/player" aria-label="Expandir player" className="w-9 h-9 rounded-full bg-surface-container-high hover:bg-surface-container-highest flex items-center justify-center transition-colors"><Icon name="open_in_full" className="text-[18px]" /></Link>
        </div>
      </div>
    </footer>
  );
}

export function PlayPause({ size = 40, big }: { size?: number; big?: boolean }) {
  const p = usePlayer();
  const { data } = useStore();
  const loading = !!data.player.currentId && p.armed && ((!p.ready && !p.loadTimedOut && !p.error) || p.buffering) && !p.playing;
  return (
    <button
      type="button"
      aria-label={p.playing ? 'Pausar' : 'Tocar'}
      onClick={p.toggle}
      style={{ width: size, height: size }}
      className="rounded-full bg-primary-container text-on-primary-container hover:bg-primary active:scale-95 flex items-center justify-center transition-transform shadow-lg"
    >
      {loading ? <span className="w-1/2 h-1/2 rounded-full border-2 border-current border-t-transparent animate-spin" /> : <Icon name={p.playing ? 'pause' : 'play_arrow'} fill className={big ? 'text-[32px]' : 'text-[22px]'} />}
    </button>
  );
}

export function Transport({ compact }: { compact?: boolean }) {
  const { data, next, prev, toggleShuffle, cycleRepeat } = useStore();
  const { shuffle, repeat } = data.player;
  const small = compact ? 'text-[18px]' : 'text-[22px]';
  return (
    <div className={`flex items-center ${compact ? 'gap-5' : 'justify-between w-full'}`}>
      <button type="button" aria-label="Aleatório" aria-pressed={shuffle} onClick={toggleShuffle} className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${shuffle ? 'text-electric-magenta' : 'text-on-surface-variant hover:text-on-surface'}`}><Icon name="shuffle" className={small} /></button>
      <button type="button" aria-label="Anterior" onClick={prev} className="w-10 h-10 rounded-full hover:bg-surface-container flex items-center justify-center active:scale-90 transition-transform"><Icon name="skip_previous" fill className={compact ? 'text-[24px]' : 'text-[30px]'} /></button>
      <PlayPause size={compact ? 40 : 64} big={!compact} />
      <button type="button" aria-label="Próximo" onClick={() => next()} className="w-10 h-10 rounded-full hover:bg-surface-container flex items-center justify-center active:scale-90 transition-transform"><Icon name="skip_next" fill className={compact ? 'text-[24px]' : 'text-[30px]'} /></button>
      <button type="button" aria-label={`Repetir: ${repeat === 'off' ? 'desligado' : repeat === 'all' ? 'tudo' : 'um'}`} onClick={cycleRepeat} className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${repeat !== 'off' ? 'text-electric-magenta' : 'text-on-surface-variant hover:text-on-surface'}`}><Icon name={repeat === 'one' ? 'repeat_one' : 'repeat'} className={small} /></button>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const route = useRoute();
  const { data, openModal, storageOk } = useStore();
  const hasPlayer = !!data.player.currentId && route !== '/player';
  const { upNext } = useQueue();
  void upNext;
  return (
    <div className="min-h-screen bg-surface">
      <Sidebar />
      <div className={`md:ml-64 min-h-screen flex flex-col ${hasPlayer ? 'pb-40 md:pb-28' : 'pb-24 md:pb-10'}`}>
        <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur border-b border-outline-variant px-4 md:px-8 py-3 flex items-center justify-between gap-3">
          <div className="md:hidden"><Logo /></div>
          <button type="button" onClick={() => navigate('/search')} className="hidden md:flex flex-1 max-w-xl items-center gap-3 px-4 py-2 rounded-full bg-surface-container-high border border-outline-variant text-outline hover:border-primary transition-colors text-body-md text-left">
            <Icon name="search" className="text-[20px] text-on-surface-variant" />
            Buscar na biblioteca ou colar um link do TikTok…
          </button>
          <Button variant="primary" icon="add_link" onClick={() => openModal({ kind: 'addUrl' })} className="!px-4 md:!px-5 !py-2">
            <span className="hidden sm:inline">Adicionar link</span><span className="sm:hidden">Link</span>
          </Button>
        </header>
        {!storageOk && (
          <div role="alert" className="mx-4 md:mx-8 mt-4 px-4 py-3 rounded-lg bg-error-container text-on-error-container text-body-md">
            O navegador bloqueou o armazenamento local. Seus dados não serão mantidos ao atualizar a página.
          </div>
        )}
        <main key={route.split('?')[0]} className="animate-fade-up px-4 md:px-8 py-6 md:py-8 flex flex-col gap-8 w-full max-w-6xl">{children}</main>
      </div>
      <TabBar />
      <MiniPlayer />
    </div>
  );
}
