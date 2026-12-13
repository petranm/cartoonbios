import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop native install prompt
  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        title="Installeer op bureaublad of startscherm"
        aria-label="Installeer app op bureaublad"
        className={
          variant === 'settings'
            ? 'inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-xs font-semibold hover:bg-[#ebbf5e] transition-colors cursor-pointer'
            : 'inline-flex items-center justify-center gap-1.5 min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-md border border-[#E0B44C]/35 bg-[#191315] text-xs font-medium text-[#E0B44C] hover:bg-[#261D20] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className={variant === 'header' ? 'hidden sm:inline' : ''}>
          {variant === 'settings' ? 'Zet op bureaublad / installeer app' : 'Installeer'}
        </span>
      </button>
    );
  }

  // iOS Safari flow (beforeinstallprompt is not supported by WebKit)
  if (isIOS || variant === 'settings') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          title="Zet op bureaublad of beginscherm"
          aria-label="Zet app op bureaublad of beginscherm"
          className={
            variant === 'settings'
              ? 'inline-flex items-center gap-2 px-3.5 py-2 rounded-md border border-[#E0B44C]/35 bg-[#1D1619] text-xs font-medium text-[#F5EFE6] hover:bg-[#291F23] transition-colors cursor-pointer'
              : 'inline-flex items-center justify-center gap-1.5 min-h-[36px] sm:min-h-[38px] px-2.5 py-1.5 rounded-md border border-[#E0B44C]/25 bg-[#191315] text-xs font-medium text-[#D6C9BC] hover:text-[#E0B44C] hover:border-[#E0B44C]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
          }
        >
          <Download className="h-3.5 w-3.5 text-[#E0B44C] shrink-0" />
          <span className={variant === 'header' ? 'hidden sm:inline' : ''}>
            {variant === 'settings' ? 'Hoe zet ik dit op mijn bureaublad?' : 'Op beginscherm'}
          </span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
          >
            <div className="w-full max-w-sm rounded-lg border border-[#E0B44C]/30 bg-[#141012] p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/apple-touch-icon.png"
                    alt="Het Klassieke Cartoon Theater icoon"
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-xl border border-[#E0B44C]/30 shadow-md shrink-0"
                  />
                  <div>
                    <h3
                      id="pwa-install-guide-title"
                      className="font-display text-base font-bold text-[#F5EFE6]"
                    >
                      Zet op bureaublad
                    </h3>
                    <p className="text-xs text-[#B7A99C]">CartoonBios app-icoon</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-1 rounded-md text-[#B7A99C] hover:text-[#F5EFE6] hover:bg-white/5 cursor-pointer"
                  aria-label="Sluit instructies"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="mt-4 space-y-2 text-xs text-[#D6C9BC] leading-relaxed list-decimal list-inside">
                  <li>
                    Tik onderaan in Safari op de knop{' '}
                    <strong className="text-[#F5EFE6] inline-flex items-center gap-1">
                      <Share className="h-3 w-3 text-[#E0B44C]" /> Deel
                    </strong>
                    .
                  </li>
                  <li>
                    Kies{' '}
                    <strong className="text-[#F5EFE6]">Zet op beginscherm</strong>.
                  </li>
                  <li>
                    Tik op <strong className="text-[#F5EFE6]">Voeg toe</strong> — het gouden filmrol-icoon verschijnt direct op je scherm.
                  </li>
                </ol>
              ) : (
                <ol className="mt-4 space-y-2 text-xs text-[#D6C9BC] leading-relaxed list-decimal list-inside">
                  <li>
                    Klik in Chrome of Edge rechts in de adresbalk op het{' '}
                    <strong className="text-[#F5EFE6]">Installeer-icoon</strong> (of menu →{' '}
                    <strong className="text-[#F5EFE6]">Opslaan en delen → App installeren</strong>).
                  </li>
                  <li>
                    In Safari op Mac: kies{' '}
                    <strong className="text-[#F5EFE6]">Archief → Zet in Dock</strong>.
                  </li>
                  <li>
                    De bioscoop opent daarna als zelfstandige app met het gouden filmrol-icoon.
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 w-full rounded-md bg-[#E0B44C] py-2 text-xs font-semibold text-[#120E10] hover:bg-[#ebbf5e] transition-colors cursor-pointer"
              >
                Begrepen
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-md border border-[#E0B44C]/40 bg-[#191315]/95 px-3 py-1.5 text-xs font-medium text-[#E0B44C] shadow-lg backdrop-blur-sm">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline — opgeslagen catalogus wordt gebruikt</span>
    </div>
  );
};
