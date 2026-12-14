import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type React from 'react';
import { useStore } from '../store/store';
import { LinkError, parseTikTokUrl, resolveTikTok, type Resolved } from '../lib/tiktok';
import { navigate } from '../lib/router';
import { isNative, nativeRead } from '../lib/native';
import { plural } from '../lib/format';
import { Button, Icon, PlaylistCover, Thumb } from './ui';

const scrollFocusIntoView = (e: React.FocusEvent<HTMLElement>) => {
  const el = e.currentTarget;
  setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
};

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div className="relative w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-xl sm:rounded-xl bg-surface-container-low border border-outline-variant shadow-2xl animate-sheet-up sm:animate-pop safe-bottom">
        <div className="sticky top-0 z-10 bg-surface-container-low/95 flex items-center justify-between px-5 pt-4 pb-3">
          <h2 className="font-headline text-title-lg">{title}</h2>
          <button type="button" aria-label="Fechar" onClick={onClose} className="w-9 h-9 rounded-full text-on-surface-variant hover:bg-surface-container-high flex items-center justify-center">
            <Icon name="close" className="text-[20px]" />
          </button>
        </div>
        <div className="px-5 pb-5">{children}</div>
      </div>
    </div>
  );
}

const inputCls = 'w-full px-4 py-2.5 rounded-lg bg-surface-container-high border border-outline-variant text-on-surface placeholder-outline text-body-md focus:border-primary focus:outline-none';

function AddUrl({ playlistId }: { playlistId?: string }) {
  const { data, dispatch, closeModal, toast, openModal } = useStore();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState<Resolved | null>(null);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState(playlistId ?? '');
  const ctl = useRef<AbortController | null>(null);

  useEffect(() => () => ctl.current?.abort(), []);

  const check = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!parseTikTokUrl(url)) { setErr('Cole um link do TikTok, por exemplo tiktok.com/@usuario/video/123…'); return; }
    setBusy(true);
    ctl.current = new AbortController();
    try {
      const r = await resolveTikTok(url, ctl.current.signal);
      setRes(r);
      setTitle(r.video.title);
    } catch (x) {
      if ((x as Error).name !== 'AbortError') setErr(x instanceof LinkError ? x.message : 'Não foi possível ler o link. Tente novamente.');
    } finally { setBusy(false); }
  };

  const pasteFromClipboard = async () => {
    setErr('');
    try {
      const t = (isNative() ? await nativeRead() : await navigator.clipboard.readText()).trim();
      if (t) setUrl(t);
      else setErr('A área de transferência está vazia. Copie o link no TikTok e tente de novo.');
    } catch {
      setErr('Não consegui acessar a área de transferência. Toque no campo e segure para colar.');
    }
  };

  const save = () => {
    if (!res) return;
    const exists = !!data.videos[res.video.id];
    dispatch({ t: 'addVideo', video: { ...res.video, title: title.trim() || res.video.title, addedAt: data.videos[res.video.id]?.addedAt ?? Date.now() }, playlistId: target || undefined });
    const pl = data.playlists.find((p) => p.id === target);
    toast(exists ? 'Vídeo já estava na biblioteca' : pl ? `Adicionado a “${pl.name}”` : 'Adicionado à biblioteca', 'check_circle');
    closeModal();
  };

  return (
    <Sheet title="Adicionar vídeo do TikTok" onClose={closeModal}>
      {!res ? (
        <form onSubmit={check} className="flex flex-col gap-4">
          <label className="flex flex-col gap-2">
            <span className="text-label-md text-on-surface-variant">Link do vídeo</span>
            <div className="relative flex items-center">
              <input autoFocus inputMode="url" onFocus={scrollFocusIntoView} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.tiktok.com/@usuario/video/…" className={`${inputCls} pr-24`} />
              <button type="button" onClick={pasteFromClipboard} className="absolute right-2 px-3 py-1.5 rounded-full bg-surface-container-highest text-label-lg text-primary hover:bg-surface-bright transition-colors">Colar</button>
            </div>
          </label>
          {err && <p role="alert" className="text-body-md text-error animate-fade-in">{err}</p>}
          <p className="text-label-md text-on-surface-variant text-pretty">
            No TikTok: toque em <b>Compartilhar › Copiar link</b>. Links curtos (vm.tiktok.com) nem sempre podem ser lidos pelo navegador; se acontecer, use o link completo.
          </p>
          <Button type="submit" variant="primary" icon="link" loading={busy}>{busy ? 'Lendo link…' : 'Continuar'}</Button>
          <button type="button" onClick={() => openModal({ kind: 'bulkAdd', playlistId })} className="text-label-lg text-primary hover:underline self-center">Adicionar várias de uma vez</button>
        </form>
      ) : (
        <div className="flex flex-col gap-4 animate-fade-up">
          <div className="flex gap-3 p-3 rounded-lg bg-surface-container border border-outline-variant">
            <Thumb src={res.video.thumbnail} alt="" className="w-14 h-[72px] rounded-sm shrink-0" />
            <div className="min-w-0 flex-1 flex flex-col gap-1">
              <span className="text-label-md text-primary">{res.video.author}</span>
              <span className="text-body-md text-on-surface-variant line-clamp-2">{res.hasMetadata ? 'Informações carregadas do TikTok.' : 'Não foi possível carregar título e miniatura; o vídeo ainda pode ser reproduzido. Você pode dar um nome a ele.'}</span>
            </div>
          </div>
          <label className="flex flex-col gap-2">
            <span className="text-label-md text-on-surface-variant">Título</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} className={inputCls} />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-label-md text-on-surface-variant">Playlist (opcional)</span>
            <select value={target} onChange={(e) => { if (e.target.value === '__new') { openModal({ kind: 'playlist' }); return; } setTarget(e.target.value); }} className={inputCls}>
              <option value="">Só na biblioteca</option>
              {data.playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value="__new">+ Nova playlist…</option>
            </select>
          </label>
          <div className="flex gap-3">
            <Button variant="ghost" onClick={() => setRes(null)}>Voltar</Button>
            <Button variant="primary" icon="add" onClick={save} className="flex-1">Salvar</Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

function BulkAdd({ playlistId }: { playlistId?: string }) {
  const { data, dispatch, closeModal, toast } = useStore();
  const [text, setText] = useState('');
  const [target, setTarget] = useState(playlistId ?? '');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [report, setReport] = useState<{ ok: number; dup: number; fail: string[] } | null>(null);
  const ctl = useRef<AbortController | null>(null);

  useEffect(() => () => ctl.current?.abort(), []);

  // Cada token separado por espaço/quebra de linha que contenha um link do TikTok, sem repetir
  const links = useMemo(() => {
    const seen = new Set<string>();
    return text.split(/\s+/).filter((tok) => {
      if (!tok || !parseTikTokUrl(tok) || seen.has(tok)) return false;
      seen.add(tok);
      return true;
    });
  }, [text]);

  const run = async () => {
    if (!links.length || busy) return;
    const c = new AbortController();
    ctl.current = c;
    setBusy(true); setReport(null); setDone(0); setTotal(links.length);
    const ids = new Set<string>();
    const fail: string[] = [];
    let ok = 0, dup = 0, next = 0;

    const worker = async () => {
      while (next < links.length && !c.signal.aborted) {
        const link = links[next++];
        try {
          const r = await resolveTikTok(link, c.signal);
          if (ids.has(r.video.id)) dup++;
          else {
            ids.add(r.video.id);
            dispatch({ t: 'addVideo', video: { ...r.video, addedAt: data.videos[r.video.id]?.addedAt ?? Date.now() }, playlistId: target || undefined });
            ok++;
          }
        } catch (e) {
          if ((e as Error).name === 'AbortError') return;
          fail.push(link);
        }
        setDone((d) => d + 1);
      }
    };

    // 3 leituras em paralelo: rápido sem sobrecarregar o TikTok
    await Promise.all([worker(), worker(), worker()]);
    if (c.signal.aborted) return;
    setBusy(false);
    setReport({ ok, dup, fail });
    if (ok) toast(`${plural(ok, 'vídeo adicionado', 'vídeos adicionados')}`, 'check_circle');
  };

  const cancel = () => { ctl.current?.abort(); setBusy(false); };
  const pl = data.playlists.find((p) => p.id === target);

  return (
    <Sheet title="Adicionar várias de uma vez" onClose={() => { cancel(); closeModal(); }}>
      <div className="flex flex-col gap-4">
        {!report && (
          <>
            <label className="flex flex-col gap-2">
              <span className="text-label-md text-on-surface-variant">Cole os links, um por linha</span>
              <textarea onFocus={scrollFocusIntoView} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} rows={6} placeholder={'https://www.tiktok.com/@usuario/video/…\nhttps://www.tiktok.com/@usuario/video/…'} className={`${inputCls} resize-y font-mono text-label-lg`} />
            </label>
            <p className="text-label-md text-on-surface-variant">{links.length ? `${plural(links.length, 'link encontrado', 'links encontrados')}` : 'Nenhum link do TikTok encontrado ainda.'}</p>
            <label className="flex flex-col gap-2">
              <span className="text-label-md text-on-surface-variant">Playlist (opcional)</span>
              <select value={target} disabled={busy} onChange={(e) => setTarget(e.target.value)} className={inputCls}>
                <option value="">Só na biblioteca</option>
                {data.playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          </>
        )}

        {busy && (
          <div className="flex flex-col gap-2 animate-fade-in" aria-live="polite">
            <div className="h-2 rounded-full bg-surface-container-highest overflow-hidden">
              <div className="h-full bg-primary transition-all duration-300" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
            </div>
            <p className="text-label-md text-on-surface-variant">Lendo {done} de {total}…</p>
          </div>
        )}

        {report && (
          <div className="flex flex-col gap-3 animate-fade-up">
            <p className="text-body-lg">
              {report.ok ? `${plural(report.ok, 'vídeo salvo', 'vídeos salvos')}` : 'Nenhum vídeo novo salvo.'}
              {pl && report.ok ? ` em “${pl.name}”` : ''}
            </p>
            {report.dup > 0 && <p className="text-label-md text-on-surface-variant">{plural(report.dup, 'link repetido ignorado', 'links repetidos ignorados')}</p>}
            {report.fail.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-label-md text-error">{plural(report.fail.length, 'link não pôde ser lido', 'links não puderam ser lidos')}. Você pode tentar de novo com eles:</p>
                <textarea readOnly value={report.fail.join('\n')} rows={Math.min(6, report.fail.length)} className={`${inputCls} font-mono text-label-lg`} />
              </div>
            )}
          </div>
        )}

        <div className="flex gap-3">
          {busy ? (
            <Button variant="ghost" onClick={cancel}>Cancelar</Button>
          ) : report ? (
            <>
              <Button variant="ghost" onClick={() => { setReport(null); setText(report.fail.join('\n')); }} disabled={!report.fail.length}>Tentar os que falharam</Button>
              <Button variant="primary" icon="check" onClick={closeModal} className="flex-1">Concluir</Button>
            </>
          ) : (
            <Button variant="primary" icon="library_add" onClick={run} className="flex-1" disabled={!links.length}>
              {links.length ? `Importar ${links.length}` : 'Importar'}
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  );
}

function PlaylistForm({ playlistId, thenAddVideo }: { playlistId?: string; thenAddVideo?: string }) {
  const { data, dispatch, closeModal, createPlaylist, toast } = useStore();
  const editing = data.playlists.find((p) => p.id === playlistId);
  const [name, setName] = useState(editing?.name ?? '');
  const [desc, setDesc] = useState(editing?.description ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      dispatch({ t: 'editPlaylist', id: editing.id, name: name.trim(), description: desc.trim() });
      toast('Playlist atualizada');
      closeModal();
    } else {
      const pl = createPlaylist(name, desc);
      if (thenAddVideo) dispatch({ t: 'addToPlaylist', playlistId: pl.id, videoId: thenAddVideo });
      toast(`Playlist “${pl.name}” criada`, 'playlist_add_check');
      closeModal();
      if (!thenAddVideo) navigate(`/playlist/${pl.id}`);
    }
  };
  return (
    <Sheet title={editing ? 'Editar playlist' : 'Nova playlist'} onClose={closeModal}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-2">
          <span className="text-label-md text-on-surface-variant">Nome</span>
          <input autoFocus required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Late Night Phonk" className={inputCls} />
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-label-md text-on-surface-variant">Descrição (opcional)</span>
          <textarea rows={3} maxLength={200} value={desc} onChange={(e) => setDesc(e.target.value)} className={`${inputCls} resize-none`} />
        </label>
        <Button type="submit" variant="primary" disabled={!name.trim()}>{editing ? 'Salvar alterações' : 'Criar playlist'}</Button>
      </form>
    </Sheet>
  );
}

function PickPlaylist({ videoId }: { videoId: string }) {
  const { data, dispatch, closeModal, openModal, toast } = useStore();
  return (
    <Sheet title="Adicionar à playlist" onClose={closeModal}>
      <div className="flex flex-col gap-1">
        <button type="button" onClick={() => openModal({ kind: 'playlist', thenAddVideo: videoId })} className="flex items-center gap-3 p-2 rounded-md hover:bg-surface-container-high text-left">
          <span className="w-12 h-12 rounded-sm bg-surface-container-highest flex items-center justify-center text-primary"><Icon name="add" /></span>
          <span className="font-title text-title-md">Nova playlist</span>
        </button>
        {data.playlists.map((p) => {
          const has = p.videoIds.includes(videoId);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                dispatch(has ? { t: 'removeFromPlaylist', playlistId: p.id, videoId } : { t: 'addToPlaylist', playlistId: p.id, videoId });
                toast(has ? `Removido de “${p.name}”` : `Adicionado a “${p.name}”`, has ? 'remove_circle' : 'playlist_add_check');
                closeModal();
              }}
              className="flex items-center gap-3 p-2 rounded-md hover:bg-surface-container-high text-left transition-colors"
            >
              <PlaylistCover playlist={p} className="w-12 h-12 rounded-sm shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-title text-title-md truncate">{p.name}</span>
                <span className="block text-label-md text-on-surface-variant">{plural(p.videoIds.length, 'vídeo', 'vídeos')}</span>
              </span>
              {has && <Icon name="check_circle" fill className="text-electric-magenta" />}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

function EditTitle({ videoId }: { videoId: string }) {
  const { data, dispatch, closeModal, toast } = useStore();
  const v = data.videos[videoId];
  const [t, setT] = useState(v?.title ?? '');
  if (!v) return null;
  return (
    <Sheet title="Renomear vídeo" onClose={closeModal}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (!t.trim()) return; dispatch({ t: 'patchVideo', id: videoId, patch: { title: t.trim() } }); toast('Título atualizado'); closeModal(); }}>
        <input autoFocus value={t} maxLength={140} onChange={(e) => setT(e.target.value)} className={inputCls} />
        <Button type="submit" variant="primary" disabled={!t.trim()}>Salvar</Button>
      </form>
    </Sheet>
  );
}

function VideoMenu({ videoId, playlistId }: { videoId: string; playlistId?: string }) {
  const { data, dispatch, closeModal, openModal, removeVideoWithUndo, play, toast } = useStore();
  const v = data.videos[videoId];
  if (!v) return null;
  const pl = playlistId ? data.playlists.find((p) => p.id === playlistId) : undefined;
  const idx = pl ? pl.videoIds.indexOf(videoId) : -1;
  const fav = data.favorites.includes(videoId);
  const Item = ({ icon, label, onClick, danger, disabled }: { icon: string; label: string; onClick: () => void; danger?: boolean; disabled?: boolean }) => (
    <button type="button" disabled={disabled} onClick={onClick} className={`flex items-center gap-4 px-3 py-3 rounded-md text-left hover:bg-surface-container-high disabled:opacity-40 transition-colors ${danger ? 'text-error' : ''}`}>
      <Icon name={icon} className="text-[22px]" /><span className="font-label text-label-lg">{label}</span>
    </button>
  );
  return (
    <Sheet title={v.title.length > 38 ? v.title.slice(0, 38) + '…' : v.title} onClose={closeModal}>
      <div className="flex flex-col">
        <Item icon="play_arrow" label="Reproduzir" onClick={() => { play(videoId, playlistId ?? null); closeModal(); navigate('/player'); }} />
        <Item icon={fav ? 'heart_minus' : 'favorite'} label={fav ? 'Remover dos favoritos' : 'Favoritar'} onClick={() => { dispatch({ t: 'toggleFav', id: videoId }); toast(fav ? 'Removido dos favoritos' : 'Adicionado aos favoritos', 'favorite'); closeModal(); }} />
        <Item icon="playlist_add" label="Adicionar à playlist…" onClick={() => openModal({ kind: 'pickPlaylist', videoId })} />
        <Item icon="edit" label="Renomear" onClick={() => openModal({ kind: 'editTitle', videoId })} />
        {pl && <Item icon="arrow_upward" label="Mover para cima" disabled={idx <= 0} onClick={() => { dispatch({ t: 'moveInPlaylist', playlistId: pl.id, from: idx, to: idx - 1 }); closeModal(); }} />}
        {pl && <Item icon="arrow_downward" label="Mover para baixo" disabled={idx >= pl.videoIds.length - 1} onClick={() => { dispatch({ t: 'moveInPlaylist', playlistId: pl.id, from: idx, to: idx + 1 }); closeModal(); }} />}
        <a href={v.url} target="_blank" rel="noopener noreferrer" onClick={closeModal} className="flex items-center gap-4 px-3 py-3 rounded-md hover:bg-surface-container-high"><Icon name="open_in_new" className="text-[22px]" /><span className="font-label text-label-lg">Abrir no TikTok</span></a>
        {pl && <Item icon="playlist_remove" label={`Remover de “${pl.name}”`} onClick={() => { dispatch({ t: 'removeFromPlaylist', playlistId: pl.id, videoId }); toast('Removido da playlist', 'playlist_remove'); closeModal(); }} />}
        <Item icon="delete" danger label="Excluir da biblioteca" onClick={() => { closeModal(); removeVideoWithUndo(videoId); }} />
      </div>
    </Sheet>
  );
}

function Confirm({ title, body, confirmLabel, onConfirm }: { title: string; body: string; confirmLabel: string; onConfirm: () => void }) {
  const { closeModal } = useStore();
  return (
    <Sheet title={title} onClose={closeModal}>
      <p className="text-body-lg text-on-surface-variant mb-5 text-pretty">{body}</p>
      <div className="flex gap-3 justify-end">
        <Button variant="ghost" onClick={closeModal}>Cancelar</Button>
        <Button variant="danger" onClick={() => { closeModal(); onConfirm(); }}>{confirmLabel}</Button>
      </div>
    </Sheet>
  );
}

export function ModalHost() {
  const { modal } = useStore();
  if (!modal) return null;
  switch (modal.kind) {
    case 'addUrl': return <AddUrl key="a" playlistId={modal.playlistId} />;
    case 'bulkAdd': return <BulkAdd key="b" playlistId={modal.playlistId} />;
    case 'playlist': return <PlaylistForm key={modal.playlistId ?? 'new'} playlistId={modal.playlistId} thenAddVideo={modal.thenAddVideo} />;
    case 'pickPlaylist': return <PickPlaylist videoId={modal.videoId} />;
    case 'videoMenu': return <VideoMenu videoId={modal.videoId} playlistId={modal.playlistId} />;
    case 'editTitle': return <EditTitle videoId={modal.videoId} />;
    case 'confirm': return <Confirm title={modal.title} body={modal.body} confirmLabel={modal.confirmLabel} onConfirm={modal.onConfirm} />;
  }
}

export function Toasts() {
  const { toasts, dismissToast } = useStore();
  return (
    <div className="fixed z-[60] left-0 right-0 bottom-[calc(9.5rem+env(safe-area-inset-bottom))] md:bottom-28 flex flex-col items-center gap-2 px-4 pointer-events-none" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto animate-pop flex items-center gap-3 pl-4 pr-2 py-2 rounded-full bg-inverse-surface text-[#303037] shadow-xl max-w-full">
          <Icon name={t.icon} fill className="text-[18px] text-inverse-primary" />
          <span className="text-label-lg truncate">{t.text}</span>
          {t.undo && <button type="button" onClick={() => { t.undo?.(); dismissToast(t.id); }} className="px-3 py-1 rounded-full text-label-lg text-inverse-primary hover:bg-black/5">Desfazer</button>}
        </div>
      ))}
    </div>
  );
}
