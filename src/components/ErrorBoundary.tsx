import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Neočekivana greška u aplikaciji.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        readable = `${parsed.operationType?.toUpperCase() || 'FIRESTORE'} (${parsed.path || 'unknown'}): ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0C0E] text-[#F4F5F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#14161A] border border-white/10 rounded-3xl p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-[#FF2D55]/15 text-[#FF2D55] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold font-display">OnceChat — Greška</h2>
              <p className="text-sm text-zinc-400 break-words">{this.state.message}</p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FFFC00] text-[#0B0C0E] font-semibold text-sm hover:brightness-95 transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Osvježi aplikaciju
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
