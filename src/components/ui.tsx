import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { Playlist, Video } from '../types';
import { useStore } from '../store/store';

export function Icon({ name, fill, className = '' }: { name: string; fill?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={`material-symbols-outlined ${fill ? 'fill' : ''} ${className}`}>
      {name}
    </span>
  );
}

/** Miniatura do TikTok com fallback (as URLs de miniatura do TikTok expiram). */
export function Thumb({ src, alt, className = '' }: { src?: string; alt: string; className?: string }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) {
    return (
      <div className={`bg-gradient-to-br from-electric-magenta/40 to-electric-violet/40 flex items-center justify-center text-on-surface/70 ${className}`} aria-label={alt}>
        <Icon name="music_note" fill className="text-[1.5em]" />
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} className={`object-cover ${className}`} />;
}

/** Capa de playlist: mosaico das miniaturas ou gradiente com inicial. */
export function PlaylistCover({ playlist, className = '' }: { playlist: Playlist; className?: string }) {
  const { data } = useStore();
  const thumbs = playlist.videoIds.map((id) => data.videos[id]?.thumbnail).filter(Boolean) as string[];
  if (thumbs.length >= 4) {
    return (
      <div className={`grid grid-cols-2 grid-rows-2 overflow-hidden ${className}`}>
        {thumbs.slice(0, 4).map((t, i) => (
          <Thumb key={i} src={t} alt="" className="w-full h-full" />
        ))}
      </div>
    );
  }
  if (thumbs.length > 0) return <Thumb src={thumbs[0]} alt={playlist.name} className={className} />;
  return (
    <div className={`bg-gradient-to-br from-electric-magenta to-electric-violet flex items-center justify-center text-on-primary-container font-headline font-bold ${className}`}>
      <span className="text-[1.6em] leading-none">{playlist.name.trim().charAt(0).toUpperCase() || '♪'}</span>
    </div>
  );
}

export function Equalizer({ active = true }: { active?: boolean }) {
  return (
    <span className="inline-flex items-end gap-[2px] h-4 w-4" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`w-[3px] h-full rounded-full bg-electric-magenta origin-bottom ${active ? 'animate-eq' : 'scale-y-[0.3]'}`}
          style={{ animationDelay: `${i * 150}ms` }}
        />
      ))}
    </span>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: string; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; loading?: boolean; fillIcon?: boolean };
export function Button({ icon, variant = 'secondary', loading, fillIcon, children, className = '', disabled, ...rest }: BtnProps) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-full font-label text-label-lg transition-all duration-state-change active:scale-95 disabled:opacity-50 disabled:pointer-events-none select-none';
  const v = {
    primary: 'px-6 py-2.5 bg-primary-container text-on-primary-container hover:bg-primary',
    secondary: 'px-5 py-2.5 bg-surface-container-high border border-outline-variant text-on-surface hover:bg-surface-container-highest',
    ghost: 'px-4 py-2.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container',
    danger: 'px-5 py-2.5 bg-error-container text-on-error-container hover:brightness-110',
  }[variant];
  return (
    <button type="button" disabled={disabled || loading} className={`${base} ${v} ${className}`} {...rest}>
      {loading ? <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" /> : icon ? <Icon name={icon} fill={fillIcon} className="text-[18px]" /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, fill, className = '', ...rest }: { icon: string; label: string; fill?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center transition-all duration-state-change active:scale-90 ${className}`} {...rest}>
      <Icon name={icon} fill={fill} className="text-[22px]" />
    </button>
  );
}

export function FavButton({ video, className = '' }: { video: Video; className?: string }) {
  const { data, dispatch, toast } = useStore();
  const on = data.favorites.includes(video.id);
  const [pulse, setPulse] = useState(0);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? 'Remover dos favoritos' : 'Favoritar'}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        dispatch({ t: 'toggleFav', id: video.id });
        setPulse((p) => p + 1);
        toast(on ? 'Removido dos favoritos' : 'Adicionado aos favoritos', on ? 'heart_minus' : 'favorite');
      }}
      className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${on ? 'text-electric-magenta' : 'text-on-surface-variant hover:text-electric-magenta'} ${className}`}
    >
      <span key={pulse} className={pulse ? 'animate-heart inline-flex' : 'inline-flex'}>
        <Icon name="favorite" fill={on} className="text-[20px]" />
      </span>
    </button>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: string; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="animate-fade-up rounded-xl border border-dashed border-outline-variant bg-surface-container-low/60 px-6 py-12 flex flex-col items-center text-center gap-3">
      <div className="w-14 h-14 rounded-full bg-gradient-to-br from-electric-magenta/25 to-electric-violet/25 flex items-center justify-center text-primary">
        <Icon name={icon} className="text-[28px]" />
      </div>
      <h3 className="font-headline text-title-lg">{title}</h3>
      <p className="text-body-md text-on-surface-variant max-w-sm text-pretty">{body}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="font-headline text-headline-md">{children}</h2>
      {action}
    </div>
  );
}
