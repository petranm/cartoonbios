import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Database,
  Globe,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  getStorageMode,
  isFirebaseConfigured,
} from '../services/storageService';
import { CatalogSyncStats } from '../types/cartoon';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  totalCartoons: number;
  lastUpdated: number;
  syncStats: CatalogSyncStats | null;
  storageSource: 'firestore' | 'localStorage';
  isIndexing: boolean;
  curatorEmail: string | null;
  isCuratorAdmin: boolean;
  authBusy: boolean;
  syncFeedback: string | null;
  onClose: () => void;
  onSignInCurator: () => void;
  onSignOutCurator: () => void;
  onRefreshIndex: () => void;
  onClearCache: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  totalCartoons,
  lastUpdated,
  syncStats,
  storageSource,
  isIndexing,
  curatorEmail,
  isCuratorAdmin,
  authBusy,
  syncFeedback,
  onClose,
  onSignInCurator,
  onSignOutCurator,
  onRefreshIndex,
  onClearCache,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  const firebaseActive = isFirebaseConfigured();
  const storageMode = getStorageMode();

  useEffect(() => {
    if (isOpen || !curatorEmail || !isCuratorAdmin) {
      setConfirmClear(false);
    }
  }, [isOpen, curatorEmail, isCuratorAdmin]);

  if (!isOpen) return null;

  const canClearCatalog = Boolean(curatorEmail && isCuratorAdmin);

  const formatDate = (ts: number) =>
    ts > 0
      ? new Intl.DateTimeFormat('nl-NL', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(ts))
      : 'Nog niet uitgevoerd';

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
          {/* Firestore Curator Account & Central Sync */}
          {firebaseActive && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F5EFE6]">
                <ShieldCheck className="h-4 w-4 text-[#E0B44C]" />
                <span>Firestore-beheer &amp; automatische controle</span>
              </div>

              <div className="rounded-md bg-[#0E0B0C] border border-[#E0B44C]/22 p-3.5 space-y-3 text-xs">
                <p className="text-[#B7A99C] leading-relaxed">
                  Bezoekers kunnen direct kijken zonder in te loggen. Log als beheerder in met Google om de centrale Firestore-database automatisch elke 12 uur bij te werken, bestaande items te controleren/op te schonen en nieuwe cartoons op te slaan.
                </p>

                {curatorEmail ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <div className="min-w-0">
                      <p className="font-medium text-[#F5EFE6] truncate">
                        {curatorEmail}
                      </p>
                      <p className="text-[11px] text-emerald-400 flex items-center gap-1 mt-0.5">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        {isCuratorAdmin
                          ? 'Beheerder actief — wijzigingen worden in Firestore opgeslagen'
                          : 'Ingelogd als kijker (alleen-lezen voor Firestore)'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onSignOutCurator}
                      disabled={authBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-white/15 text-xs font-medium text-[#D6C9BC] hover:text-[#F5EFE6] hover:bg-white/5 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Uitloggen
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onSignInCurator}
                    disabled={authBusy}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-xs font-semibold hover:bg-[#ebbf5e] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    {authBusy ? 'Bezig met inloggen...' : 'Inloggen met Google (Beheerder)'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Database & Index Info */}
          <div className="pt-5 border-t border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5EFE6]">
              <Database className="h-4 w-4 text-[#E0B44C]" />
              <span>Firestore-opslag &amp; Catalogus</span>
            </div>

            <div className="rounded-md bg-[#0E0B0C] border border-white/10 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#B7A99C]">Database</span>
                <span className="font-medium text-[#F5EFE6]">
                  {firebaseActive && storageMode === 'firebase'
                    ? storageSource === 'firestore'
                      ? 'Firebase Firestore (gesynchroniseerd)'
                      : 'Firebase Firestore (wacht op eerste sync)'
                    : 'localStorage (lokale fallback)'}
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
                  {formatDate(lastUpdated)}
                </span>
              </div>
              {syncStats && (
                <>
                  <div className="flex items-center justify-between gap-4 pt-1.5 border-t border-white/8">
                    <span className="text-[#B7A99C]">Laatste controle</span>
                    <span className="font-mono-nums text-[#D6C9BC]">
                      {syncStats.verifiedCount} gecontroleerd · +{syncStats.addedCount} nieuw · {syncStats.removedCount} verwijderd
                    </span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between gap-4 pt-1.5 border-t border-white/8">
                <span className="text-[#B7A99C]">Automatisch bijwerken</span>
                <span className="text-[#D6C9BC]">Elke 12 uur + controle op dode links</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#B7A99C]">Favorieten &amp; afspeellijst</span>
                <span className="text-[#D6C9BC]">Lokaal in browser</span>
              </div>
            </div>

            {syncFeedback && (
              <p className="text-xs text-[#E0B44C] leading-relaxed">
                {syncFeedback}
              </p>
            )}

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
                {isIndexing
                  ? 'Controleren & indexeren...'
                  : 'Nu controleren & bijwerken'}
              </button>

              {canClearCatalog &&
                (!confirmClear ? (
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
                ))}
            </div>
          </div>

          {/* Open Sources Overview */}
          <div className="pt-5 border-t border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5EFE6]">
              <Globe className="h-4 w-4 text-[#E0B44C]" />
              <span>Open videobronnen (zonder API-sleutel)</span>
            </div>

            <div className="rounded-md bg-[#0E0B0C] border border-white/10 p-3.5 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-4">
                <span className="font-medium text-[#F5EFE6]">SuperCartoons</span>
                <span className="text-[#B7A99C] text-right">
                  Directe MP4-klassiekers (Disney, Looney Tunes, Tom &amp; Jerry, Pink Panther, Popeye)
                </span>
              </div>
              <div className="flex items-start justify-between gap-4 pt-2 border-t border-white/8">
                <span className="font-medium text-[#F5EFE6]">Internet Archive</span>
                <span className="text-[#B7A99C] text-right">
                  Classic Animation &amp; Cartoons, Prelinger Archives en publieke filmarchieven
                </span>
              </div>
              <div className="flex items-start justify-between gap-4 pt-2 border-t border-white/8">
                <span className="font-medium text-[#F5EFE6]">Wikimedia Commons</span>
                <span className="text-[#B7A99C] text-right">
                  Publiek domein klassiekers (o.a. Steamboat Willie, Betty Boop, Felix the Cat, Superman)
                </span>
              </div>
              <div className="flex items-start justify-between gap-4 pt-2 border-t border-white/8">
                <span className="font-medium text-[#F5EFE6]">PeerTube</span>
                <span className="text-[#B7A99C] text-right">
                  Open Fediverse-videonetwerk via SepiaSearch, zonder login of sleutels
                </span>
              </div>
              <div className="flex items-start justify-between gap-4 pt-2 border-t border-white/8">
                <span className="font-medium text-[#F5EFE6]">Vimeo</span>
                <span className="text-[#B7A99C] text-right">
                  Gecureerde korte animatiefilms uit Vimeo Animation &amp; Staff Picks
                </span>
              </div>
            </div>
          </div>
          {/* Desktop / Home Screen App Icon & Install */}
          <div className="pt-5 border-t border-white/10 space-y-3">
            <div className="flex items-center gap-3 rounded-md bg-[#0E0B0C] border border-white/10 p-3.5">
              <img
                src="/apple-touch-icon.png"
                alt="Het Klassieke Cartoon Theater app-icoon"
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-xl border border-[#E0B44C]/35 shadow-md shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-semibold text-[#F5EFE6]">
                  App-icoon voor bureaublad &amp; beginscherm
                </p>
                <p className="text-[11px] text-[#B7A99C] leading-relaxed">
                  Installeer het theater op je bureaublad, Dock of startscherm als zelfstandige app.
                </p>
                <div className="pt-1">
                  <PWAInstallButton variant="settings" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
