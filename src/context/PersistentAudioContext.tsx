'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Disc3, Pause, Play, Volume2, VolumeX, X, ArrowRight } from 'lucide-react';
import { TARIFA_BASE_SOLISTA_EUR } from '@/lib/constants/ear-os-ssot';

export interface PersistentAudioTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  src: string;
  coverSrc?: string;
  bookingHref?: string;
  priceEur?: number;
}

interface PersistentAudioContextValue {
  currentTrack: PersistentAudioTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isMuted: boolean;
  playTrack: (track: PersistentAudioTrack) => void;
  togglePlay: () => void;
  toggleMute: () => void;
  seek: (timeSec: number) => void;
  closePlayer: () => void;
}

const PersistentAudioContext = createContext<PersistentAudioContextValue | null>(null);

export function usePersistentAudio(): PersistentAudioContextValue {
  const ctx = useContext(PersistentAudioContext);
  if (!ctx) {
    throw new Error('usePersistentAudio debe usarse dentro de PersistentAudioProvider');
  }
  return ctx;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function PersistentAudioProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTrack, setCurrentTrack] = useState<PersistentAudioTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioRef.current = audio;

    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onEnded = () => setIsPlaying(false);
    const onPause = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
      audioRef.current = null;
    };
  }, []);

  const playTrack = useCallback((track: PersistentAudioTrack) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (currentTrack?.id === track.id && audio.src) {
      if (audio.paused) {
        void audio.play().catch(() => {});
      } else {
        audio.pause();
      }
      return;
    }
    setCurrentTrack(track);
    setCurrentTime(0);
    setDuration(0);
    audio.src = track.src;
    audio.muted = isMuted;
    void audio.play().catch(() => {});
  }, [currentTrack?.id, isMuted]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused) {
      void audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [currentTrack]);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    setIsMuted((prev) => {
      const next = !prev;
      if (audio) audio.muted = next;
      return next;
    });
  }, []);

  const seek = useCallback((timeSec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, timeSec);
    setCurrentTime(audio.currentTime);
  }, []);

  const closePlayer = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    setCurrentTrack(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  return (
    <PersistentAudioContext.Provider
      value={{
        currentTrack,
        isPlaying,
        currentTime,
        duration,
        isMuted,
        playTrack,
        togglePlay,
        toggleMute,
        seek,
        closePlayer,
      }}
    >
      {children}
      <PersistentAudioBar />
    </PersistentAudioContext.Provider>
  );
}

function PersistentAudioBar(): React.JSX.Element | null {
  const pathname = usePathname();
  const router = useRouter();
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    isMuted,
    togglePlay,
    toggleMute,
    seek,
    closePlayer,
  } = usePersistentAudio();

  // A1: Oculto hasta que existan pistas oficiales reales en public/audio/edwin/
  const audioPlayerEnabled = false;

  if (
    !audioPlayerEnabled ||
    !currentTrack ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/panel') ||
    pathname.startsWith('/portal')
  ) {
    return null;
  }

  const pct = duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;

  return (
    <aside
      aria-label="Reproductor de audio persistente"
      className="fixed bottom-[calc(var(--ear-dock-h,5rem)+0.75rem)] lg:bottom-4 left-4 z-[80] w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[#FFEEC8]/35 bg-[#050507]/95 p-3 text-[#F4F1EA] shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#FFEEC8]/40 bg-[#FFEEC8]/10 text-[#FFEEC8]">
          <Disc3
            className={`h-5 w-5 ${isPlaying ? 'motion-safe:animate-spin' : ''}`}
            style={{ animationDuration: '5s' }}
            aria-hidden="true"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[#F4F1EA]">{currentTrack.title}</p>
          <p className="truncate text-[11px] text-[#8E8A80]">
            {currentTrack.artist} · {formatSec(currentTime)} / {formatSec(duration)}
          </p>
        </div>
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pausar audio' : 'Reproducir audio'}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFEEC8] text-black hover:bg-[#f6c83b]"
        >
          {isPlaying ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#F4F1EA]"
        >
          {isMuted ? <VolumeX className="h-3.5 w-3.5" aria-hidden="true" /> : <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={closePlayer}
          aria-label="Cerrar reproductor"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/70 hover:text-white"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2.5 flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={duration > 0 ? Math.floor(duration) : 100}
          value={Math.floor(currentTime)}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Progreso de reproducción"
          className="h-1 flex-1 cursor-pointer accent-[#FFEEC8]"
        />
        <span className="w-8 text-right text-[10px] tabular-nums text-[#8E8A80]">{pct}%</span>
        <button
          type="button"
          onClick={() => router.push(currentTrack.bookingHref ?? '/presupuesto')}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FFEEC8]/15 px-2.5 py-1 text-[11px] font-semibold text-[#FFEEC8] hover:bg-[#FFEEC8]/25"
        >
          <span>Reservar ({currentTrack.priceEur ?? TARIFA_BASE_SOLISTA_EUR} €)</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
