import React from 'react';
import { Clapperboard, Heart, ListVideo, Settings, Shuffle } from 'lucide-react';

interface CinemaHallProps {
  isPlaying: boolean;
  isDrawerOpen: boolean;
  isTheaterFullscreen: boolean;
  isMarathonMode: boolean;
  favoritesCount: number;
  playlistCount: number;
  onToggleDrawer: () => void;
  onOpenPlaylist: () => void;
  onPlayRandom: () => void;
  onOpenSettings: () => void;
  onToggleMarathon: () => void;
  children: React.ReactNode;
}

export const CinemaHall: React.FC<CinemaHallProps> = ({
  isPlaying,
  isDrawerOpen,
  isTheaterFullscreen,
  isMarathonMode,
  favoritesCount,
  playlistCount,
  onToggleDrawer,
  onOpenPlaylist,
  onPlayRandom,
  onOpenSettings,
  onToggleMarathon,
  children,
}) => {
  // Lights dim smoothly when a cartoon plays AND the catalog drawer is closed
  const lightsDimmed = isPlaying && !isDrawerOpen && !isTheaterFullscreen;

  return (
    <div
      className={
        isTheaterFullscreen
          ? 'min-h-screen bg-black'
          : 'relative min-h-[100dvh] flex flex-col bg-[#0B090A] text-[#F5EFE6] overflow-x-hidden'
      }
    >
      {/* Top 3-Zone Header Bar (fits cleanly on 360px+ mobile screens without clipping) */}
      {!isTheaterFullscreen && (
        <header
          className={`relative z-30 border-b border-[#E0B44C]/15 bg-[#110D0E]/95 backdrop-blur-sm lights-transition transition-opacity duration-700 ${
            lightsDimmed ? 'opacity-35 hover:opacity-100' : 'opacity-100'
          }`}
        >
          <div className="mx-auto max-w-[1320px] px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
            {/* Zone 1: Brand Title (shrinkable on narrow mobile screens) */}
            <span className="font-display text-[15px] sm:text-xl font-bold tracking-tight text-[#F5EFE6] truncate min-w-0">
              Het Klassieke Cartoon Theater
            </span>

            {/* Zone 2: Concise single-line actions (desktop) */}
            <nav
              className="hidden md:flex items-center gap-6 text-sm font-medium text-[#D6C9BC]"
              aria-label="Hoofdnavigatie"
            >
              <button
                type="button"
                onClick={onToggleDrawer}
                className="hover:text-[#E0B44C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isDrawerOpen ? 'Verberg programma' : 'Programma'}
              </button>
              <button
                type="button"
                onClick={onOpenPlaylist}
                className="hover:text-[#E0B44C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="font-mono-nums">Afspeellijst ({playlistCount})</span>
              </button>
              <button
                type="button"
                onClick={onPlayRandom}
                className="hover:text-[#E0B44C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Willekeurig
              </button>
              <button
                type="button"
                onClick={onToggleMarathon}
                className={`hover:text-[#E0B44C] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isMarathonMode ? 'text-[#E0B44C]' : ''
                }`}
              >
                {isMarathonMode ? 'Marathon: Aan' : 'Marathon: Uit'}
              </button>
              <button
                type="button"
                onClick={onToggleDrawer}
                className="inline-flex items-center gap-1.5 hover:text-[#E0B44C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Heart className="h-3.5 w-3.5 text-[#C93B4B]" />
                <span className="font-mono-nums">Favorieten ({favoritesCount})</span>
              </button>
            </nav>

            {/* Zone 3: Primary Action + Settings Gear */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onToggleDrawer}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-xs sm:text-sm font-semibold hover:bg-[#ebbf5e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Clapperboard className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                <span className="sm:hidden">
                  {isDrawerOpen ? 'Sluit' : 'Programma'}
                </span>
                <span className="hidden sm:inline">
                  {isDrawerOpen ? 'Sluit gids' : 'Kies cartoon'}
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] p-2 rounded-md border border-[#E0B44C]/25 bg-[#191315] text-[#D6C9BC] hover:text-[#E0B44C] hover:border-[#E0B44C]/50 transition-colors shrink-0 cursor-pointer"
                aria-label="Instellingen"
                title="Instellingen"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Auditorium Stage Area */}
      <main
        className={
          isTheaterFullscreen
            ? ''
            : 'relative flex-1 flex flex-col items-center justify-between'
        }
      >
        {/* Ambient Hall Light Overlay (dims smoothly during playback) */}
        {!isTheaterFullscreen && (
          <div
            aria-hidden="true"
            className={`pointer-events-none fixed inset-0 z-10 lights-transition transition-opacity duration-700 ${
              lightsDimmed ? 'opacity-80 bg-black' : 'opacity-0 bg-black'
            }`}
          />
        )}

        {/* Warm Theater Wall Sconces (soft golden glow when hall lights are on) */}
        {!isTheaterFullscreen && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 top-0 h-[480px] lights-transition transition-opacity duration-700 ${
              lightsDimmed ? 'opacity-10' : 'opacity-100'
            }`}
          >
            <div className="absolute left-6 top-20 h-64 w-36 rounded-full bg-[#E0B44C]/10 blur-3xl" />
            <div className="absolute right-6 top-20 h-64 w-36 rounded-full bg-[#E0B44C]/10 blur-3xl" />
            <div className="absolute left-1/2 -translate-x-1/2 top-0 h-52 w-[620px] rounded-full bg-[#8C1624]/18 blur-3xl" />
          </div>
        )}

        {/* Screen Stage Container */}
        <div
          className={
            isTheaterFullscreen
              ? ''
              : 'relative z-20 w-full max-w-[1260px] mx-auto px-3 sm:px-8 pt-3.5 sm:pt-6 pb-4 sm:pb-8'
          }
        >
          {/* Central Silver Screen & Video Player (keeps constant React depth across fullscreen toggle) */}
          <div className={isTheaterFullscreen ? '' : 'relative z-10'}>
            {children}
          </div>

          {/* Mobile Quick Controls Bar */}
          {!isTheaterFullscreen && (
            <div className="mt-3 flex md:hidden flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onPlayRandom}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-md bg-[#191315] border border-[#E0B44C]/25 text-xs font-medium text-[#F5EFE6] cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5 text-[#E0B44C]" />
                Willekeurig
              </button>
              <button
                type="button"
                onClick={onOpenPlaylist}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-md bg-[#191315] border border-[#E0B44C]/25 text-xs font-medium text-[#F5EFE6] cursor-pointer"
              >
                <ListVideo className="h-3.5 w-3.5 text-[#E0B44C]" />
                <span className="font-mono-nums">Lijst ({playlistCount})</span>
              </button>
              <button
                type="button"
                onClick={onToggleMarathon}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-md border text-xs font-medium cursor-pointer ${
                  isMarathonMode
                    ? 'bg-[#E0B44C]/15 border-[#E0B44C] text-[#E0B44C]'
                    : 'bg-[#191315] border-[#E0B44C]/25 text-[#D6C9BC]'
                }`}
              >
                {isMarathonMode ? 'Marathon: Aan' : 'Marathon: Uit'}
              </button>
            </div>
          )}
        </div>

        {/* 2 Rows of Vintage Cinema Seats Silhouette at the Bottom */}
        {!isTheaterFullscreen && (
          <div
            aria-hidden="true"
            className={`pointer-events-none relative z-20 w-full mt-auto pt-2 lights-transition transition-opacity duration-700 ${
              lightsDimmed ? 'opacity-20' : 'opacity-85'
            }`}
          >
            <svg
              viewBox="0 0 1440 112"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="w-full h-14 sm:h-24 block"
              preserveAspectRatio="none"
            >
              {/* Back Row of Seats */}
              <g fill="#1A0C10" stroke="#4D1924" strokeWidth="1">
                {Array.from({ length: 18 }).map((_, i) => {
                  const x = 35 + i * 77;
                  return (
                    <path
                      key={`back-${i}`}
                      d={`M${x} 70 C${x} 46, ${x + 56} 46, ${x + 56} 70 L${x + 58} 96 L${x - 2} 96 Z`}
                    />
                  );
                })}
              </g>
              {/* Front Row of Seats */}
              <g fill="#0E0608" stroke="#6B1D2B" strokeWidth="1.2">
                {Array.from({ length: 16 }).map((_, i) => {
                  const x = 15 + i * 89;
                  return (
                    <g key={`front-${i}`}>
                      <path
                        d={`M${x} 82 C${x} 54, ${x + 68} 54, ${x + 68} 82 L${x + 70} 112 L${x - 2} 112 Z`}
                      />
                      <rect
                        x={x - 4}
                        y={86}
                        width="8"
                        height="26"
                        rx="3"
                        fill="#1B0A0F"
                      />
                      <rect
                        x={x + 64}
                        y={86}
                        width="8"
                        height="26"
                        rx="3"
                        fill="#1B0A0F"
                      />
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
        )}
      </main>
    </div>
  );
};
