import { useEffect, useState, type AnchorHTMLAttributes, type ReactNode } from 'react';

/**
 * Router por hash simples: "/library/videos" <-> "#library-videos", "/playlist/ab12" <-> "#playlist-ab12".
 * Só letras, números e hífens, para funcionar em qualquer hospedagem estática e dentro de iframes.
 */
export const toHash = (path: string): string => (path === '/' ? 'home' : path.slice(1).replace(/\//g, '-'));

export const fromHash = (h: string): string => {
  const s = h.replace(/^#\/?/, '');
  if (!s || s === 'home') return '/';
  if (s.startsWith('playlist-')) return `/playlist/${s.slice('playlist-'.length)}`;
  return `/${s.replace(/-/g, '/')}`;
};

export function useRoute(): string {
  const get = () => fromHash(window.location.hash);
  const [r, setR] = useState(get);
  useEffect(() => {
    const h = () => setR(get());
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);
  return r;
}

export const navigate = (to: string) => {
  window.location.hash = toHash(to);
};

export function Link({ to, children, ...rest }: { to: string; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  return (
    <a href={`#${toHash(to)}`} {...rest}>
      {children}
    </a>
  );
}
