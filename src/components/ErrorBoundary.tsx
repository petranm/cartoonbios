import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Er is een onverwachte fout opgetreden.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B090A] text-[#F5EFE6] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg bg-[#161113] border border-[#E0B44C]/30 p-6 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#6B0F1A]/40 border border-[#E0B44C]/35 text-[#E0B44C]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-xl font-bold">
              Het theater ondervond een storing
            </h1>
            <p className="text-xs text-[#B7A99C] leading-relaxed">
              Herlaad de pagina om de voorstelling opnieuw te starten.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E0B44C] text-[#120E10] text-sm font-semibold hover:bg-[#ebbf5e] transition-colors cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Pagina herladen
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
