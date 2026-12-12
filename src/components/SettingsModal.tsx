import React, { useState, useEffect } from 'react';
import {
  Check,
  Database,
  KeyRound,
  RefreshCw,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import {
  getLocalDailymotionPlayerIdOverride,
  getLocalYouTubeKeyOverride,
  getStorageMode,
  isFirebaseConfigured,
} from '../services/storageService';

interface SettingsModalProps {
  isOpen: boolean;
  totalCartoons: number;
  lastUpdated: number;
  isIndexing: boolean;
  onClose: () => void;
  onSaveYouTubeKey: (key: string) => void;
  onSaveDailymotionPlayerId: (playerId: string) => void;
  onRefreshIndex: () => void;
  onClearCache: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  totalCartoons,
  lastUpdated,
  isIndexing,
  onClose,
  onSaveYouTubeKey,
  onSaveDailymotionPlayerId,
  onRefreshIndex,
  onClearCache,
}) => {
  const [ytKeyInput, setYtKeyInput] = useState('');
  const [dmPlayerIdInput, setDmPlayerIdInput] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [savedDmNotice, setSavedDmNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const hasEnvYtKey = Boolean(
    typeof import.meta.env.VITE_YOUTUBE_API_KEY === 'string' &&
      import.meta.env.VITE_YOUTUBE_API_KEY.trim().length > 0
  );
  const hasEnvDmPlayerId = Boolean(
    typeof import.meta.env.VITE_DAILYMOTION_PLAYER_ID === 'string' &&
      import.meta.env.VITE_DAILYMOTION_PLAYER_ID.trim().length > 0
  );
  const firebaseActive = isFirebaseConfigured();
  const storageMode = getStorageMode();

  useEffect(() => {
    if (isOpen) {
      setYtKeyInput(getLocalYouTubeKeyOverride());
      setDmPlayerIdInput(getLocalDailymotionPlayerIdOverride());
      setSavedNotice(false);
      setSavedDmNotice(false);
      setConfirmClear(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const formattedDate =
    lastUpdated > 0
      ? new Intl.DateTimeFormat('nl-NL', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(lastUpdated))
      : 'Nog niet geïndexeerd';

  const handleSaveYt = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveYouTubeKey(ytKeyInput);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleSaveDm = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveDailymotionPlayerId(dmPlayerIdInput);
    setSavedDmNotice(true);
    setTimeout(() => setSavedDmNotice(false), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-lg bg-[#141012] border border-[#E0B44C]/30 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E0B44C]/18 bg-[#191315] flex items-center justify-between shrink-0">
          <h2
            id="settings-modal-title"
            className="font-display text-xl font-bold text-[#F5EFE6]"
          >
            Theaterinstellingen
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#B7A99C] hover:text-[#F5EFE6] hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Sluit instellingen"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto overscroll-contain">
          {/* YouTube API Key Form */}
          <form onSubmit={handleSaveYt} className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5EFE6]">
              <KeyRound className="h-4 w-4 text-[#E0B44C]" />
              <span>YouTube Data API v3-sleutel (optioneel)</span>
            </div>

            <p className="text-xs text-[#B7A99C] leading-relaxed">
              Zonder API-sleutel slaat het theater YouTube geruisloos over.{' '}
              {hasEnvYtKey
                ? 'Er is al een sleutel via VITE_YOUTUBE_API_KEY ingesteld; je kunt die hier lokaal overschrijven.'
                : 'Vul hier een sleutel in om ook YouTube-klassiekers mee te indexeren (lokaal opgeslagen in je browser).'}
            </p>

            <input
              type="password"
              value={ytKeyInput}
              onChange={(e) => setYtKeyInput(e.target.value)}
              placeholder={
                hasEnvYtKey
                  ? 'Overschrijf omgevingsvariabele (optioneel)...'
                  : 'Plak je YouTube Data API v3-sleutel...'
              }
              className="w-full px-3.5 py-2.5 rounded-md bg-[#0B090A] border border-[#E0B44C]/25 text-sm text-[#F5EFE6] placeholder:text-[#7E7268] focus:outline-none focus:border-[#E0B44C]"
              autoComplete="off"
            />

            <div className="flex items-center justify-between gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-xs font-semibold hover:bg-[#ebbf5e] transition-colors cursor-pointer"
              >
                {savedNotice ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Sleutel opgeslagen
                  </>
                ) : (
                  'Sleutel opslaan'
                )}
              </button>

              {ytKeyInput && (
                <button
                  type="button"
                  onClick={() => {
                    setYtKeyInput('');
                    onSaveYouTubeKey('');
                    setSavedNotice(true);
                  }}
                  className="text-xs text-[#B7A99C] hover:text-[#F5EFE6] transition-colors cursor-pointer"
                >
                  Lokale sleutel wissen
                </button>
              )}
            </div>
          </form>

          {/* Dailymotion Player ID Form */}
          <form
            onSubmit={handleSaveDm}
            className="pt-5 border-t border-white/10 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5EFE6]">
              <Tv className="h-4 w-4 text-[#E0B44C]" />
              <span>Dailymotion Player ID (optioneel)</span>
            </div>

            <p className="text-xs text-[#B7A99C] leading-relaxed">
              Dailymotion vereist een eigen Player ID uit Dailymotion Studio om embeds zonder &ldquo;Forbidden&rdquo;-melding af te spelen. Zonder Player ID worden uitsluitend direct afspeelbare Internet Archive-klassiekers gebruikt.{' '}
              {hasEnvDmPlayerId
                ? 'Er is al een Player ID via VITE_DAILYMOTION_PLAYER_ID ingesteld.'
                : ''}
            </p>

            <input
              type="text"
              value={dmPlayerIdInput}
              onChange={(e) => setDmPlayerIdInput(e.target.value)}
              placeholder={
                hasEnvDmPlayerId
                  ? 'Overschrijf omgevingsvariabele (optioneel)...'
                  : 'Bijv. x8lr5 (uit Dailymotion Studio)...'
              }
              className="w-full px-3.5 py-2.5 rounded-md bg-[#0B090A] border border-[#E0B44C]/25 text-sm text-[#F5EFE6] placeholder:text-[#7E7268] focus:outline-none focus:border-[#E0B44C]"
              autoComplete="off"
            />

            <div className="flex items-center justify-between gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-xs font-semibold hover:bg-[#ebbf5e] transition-colors cursor-pointer"
              >
                {savedDmNotice ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Player ID opgeslagen
                  </>
                ) : (
                  'Player ID opslaan'
                )}
              </button>

              {dmPlayerIdInput && (
                <button
                  type="button"
                  onClick={() => {
                    setDmPlayerIdInput('');
                    onSaveDailymotionPlayerId('');
                    setSavedDmNotice(true);
                  }}
                  className="text-xs text-[#B7A99C] hover:text-[#F5EFE6] transition-colors cursor-pointer"
                >
                  Player ID wissen
                </button>
              )}
            </div>
          </form>

          {/* Database & Index Info */}
          <div className="pt-5 border-t border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5EFE6]">
              <Database className="h-4 w-4 text-[#E0B44C]" />
              <span>Opslag &amp; Catalogus</span>
            </div>

            <div className="rounded-md bg-[#0E0B0C] border border-white/10 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#B7A99C]">Opslagmodus</span>
                <span className="font-medium text-[#F5EFE6]">
                  {firebaseActive && storageMode === 'firebase'
                    ? 'Firebase Firestore (actief)'
                    : 'localStorage (automatische fallback)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#B7A99C]">Geïndexeerde cartoons</span>
                <span className="font-mono-nums font-medium text-[#F5EFE6]">
                  {totalCartoons}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#B7A99C]">Laatste update</span>
                <span className="font-mono-nums text-[#F5EFE6]">
                  {formattedDate}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#B7A99C]">Persoonlijke favorieten</span>
                <span className="text-[#D6C9BC]">Lokaal in browser</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={onRefreshIndex}
                disabled={isIndexing}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-[#E0B44C]/35 bg-[#1D1619] text-xs font-medium text-[#F5EFE6] hover:bg-[#291F23] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#E0B44C] ${
                    isIndexing ? 'animate-spin' : ''
                  }`}
                />
                {isIndexing ? 'Bezig met indexeren...' : 'Index nu bijwerken'}
              </button>

              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs text-[#C93B4B] hover:bg-[#6B0F1A]/20 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Catalogus legen
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearCache();
                      setConfirmClear(false);
                    }}
                    className="px-3 py-1.5 rounded bg-[#8C1624] text-xs font-semibold text-[#F5EFE6] hover:bg-[#a61c2d] cursor-pointer"
                  >
                    Bevestig legen
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1.5 rounded text-xs text-[#B7A99C] hover:text-[#F5EFE6] cursor-pointer"
                  >
                    Annuleer
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
