import React, { useState, useEffect } from 'react';
import {
  Database,
  Globe,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  getStorageMode,
  isFirebaseConfigured,
} from '../services/storageService';

interface SettingsModalProps {
  isOpen: boolean;
  totalCartoons: number;
  lastUpdated: number;
  isIndexing: boolean;
  onClose: () => void;
  onRefreshIndex: () => void;
  onClearCache: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  totalCartoons,
  lastUpdated,
  isIndexing,
  onClose,
  onRefreshIndex,
  onClearCache,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  const firebaseActive = isFirebaseConfigured();
  const storageMode = getStorageMode();

  useEffect(() => {
    if (isOpen) {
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
          {/* Open Sources Overview */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5EFE6]">
              <Globe className="h-4 w-4 text-[#E0B44C]" />
              <span>Open videobronnen (zonder API-sleutel)</span>
            </div>

            <div className="rounded-md bg-[#0E0B0C] border border-white/10 p-3.5 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-4">
                <span className="font-medium text-[#F5EFE6]">Internet Archive</span>
                <span className="text-[#B7A99C] text-right">
                  Directe HTML5 MP4-streams uit het publieke filmarchief
                </span>
              </div>
              <div className="flex items-start justify-between gap-4 pt-2 border-t border-white/8">
                <span className="font-medium text-[#F5EFE6]">Wikimedia Commons</span>
                <span className="text-[#B7A99C] text-right">
                  Publiek domein klassiekers (o.a. Steamboat Willie, Betty Boop, Superman)
                </span>
              </div>
              <div className="flex items-start justify-between gap-4 pt-2 border-t border-white/8">
                <span className="font-medium text-[#F5EFE6]">PeerTube</span>
                <span className="text-[#B7A99C] text-right">
                  Open Fediverse-videonetwerk via SepiaSearch, zonder login of sleutels
                </span>
              </div>
            </div>
          </div>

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
                <span className="text-[#B7A99C]">Favorieten &amp; afspeellijst</span>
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
