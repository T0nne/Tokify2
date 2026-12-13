import { useState } from 'react';
import type { Video } from '../types';
import { useStore } from '../store/store';
import { usePlayer } from '../store/player';
import { navigate } from '../lib/router';
import { formatTime } from '../lib/format';
import { Equalizer, FavButton, Icon, Thumb } from './ui';

export function VideoRow({
  video, index, playlistId, drag, queue,
}: {
  video: Video; index?: number; playlistId?: string; queue?: string[];
  drag?: { onStart: () => void; onOver: () => void; onDrop: () => void; over: boolean };
}) {
  const { data, play, openModal } = useStore();
  const p = usePlayer();
  const isCur = data.player.currentId === video.id;
  const [grabbed, setGrabbed] = useState(false);
  const go = () => { play(video.id, playlistId ?? null, queue); navigate('/player'); };
  return (
    <div
      draggable={!!drag && grabbed}
      onDragStart={drag?.onStart}
      onDragOver={(e) => { if (drag) { e.preventDefault(); drag.onOver(); } }}
      onDrop={(e) => { if (drag) { e.preventDefault(); drag.onDrop(); } }}
      onDragEnd={() => setGrabbed(false)}
      className={`group flex items-center gap-2 sm:gap-3 px-2 sm:px-3 py-2 rounded-md border transition-colors ${isCur ? 'bg-surface-container-high border-primary/40' : 'border-transparent hover:bg-surface-container'} ${drag?.over ? 'border-t-electric-magenta' : ''}`}
    >
      {drag && (
        <span onMouseDown={() => setGrabbed(true)} onMouseUp={() => setGrabbed(false)} title="Arraste para reordenar" className="hidden md:flex text-outline hover:text-on-surface-variant cursor-grab">
          <Icon name="drag_indicator" className="text-[18px]" />
        </span>
      )}
      {index !== undefined && (
        <span className="hidden sm:flex w-7 justify-center font-mono text-mono-sm text-on-surface-variant tabular-nums">
          {isCur ? <Equalizer active={p.playing} /> : String(index + 1).padStart(2, '0')}
        </span>
      )}
      <button type="button" onClick={go} className="flex items-center gap-3 min-w-0 flex-1 text-left">
        <div className="relative shrink-0">
          <Thumb src={video.thumbnail} alt="" className="w-10 h-12 rounded-sm" />
          {isCur && <span className="sm:hidden absolute inset-0 rounded-sm bg-black/50 flex items-center justify-center"><Equalizer active={p.playing} /></span>}
        </div>
        <div className="min-w-0">
          <p className={`font-title text-title-md truncate ${isCur ? 'text-primary' : ''}`}>{video.title}</p>
          <p className="text-label-md text-on-surface-variant truncate">{video.author}</p>
        </div>
      </button>
      <span className="hidden sm:block font-mono text-mono-sm text-on-surface-variant tabular-nums w-12 text-right">{formatTime(video.duration)}</span>
      <FavButton video={video} />
      <button type="button" aria-label="Mais opções" onClick={() => openModal({ kind: 'videoMenu', videoId: video.id, playlistId })} className="w-9 h-9 rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest flex items-center justify-center transition-colors">
        <Icon name="more_horiz" className="text-[20px]" />
      </button>
    </div>
  );
}

/** Cartão vertical (grade) usado em "Tocados recentemente" */
export function VideoCard({ video }: { video: Video }) {
  const { play } = useStore();
  return (
    <button type="button" onClick={() => { play(video.id); navigate('/player'); }} className="group text-left p-3 rounded-lg bg-surface-container border border-outline-variant hover:bg-surface-container-high transition-colors duration-card-hover flex flex-col gap-3 active:scale-[0.98]">
      <div className="relative aspect-[4/5] rounded-md overflow-hidden bg-surface-container-highest">
        <Thumb src={video.thumbnail} alt="" className="w-full h-full group-hover:scale-105 transition-transform duration-surface-enter" />
        <span className="absolute bottom-3 right-3 w-11 h-11 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center md:opacity-0 group-hover:opacity-100 transition-opacity duration-card-hover shadow-lg">
          <Icon name="play_arrow" fill className="text-[22px]" />
        </span>
      </div>
      <div className="flex flex-col gap-0.5 min-w-0">
        <h3 className="font-title text-title-md truncate">{video.title}</h3>
        <p className="text-body-md text-on-surface-variant truncate">{video.author}</p>
      </div>
    </button>
  );
}
