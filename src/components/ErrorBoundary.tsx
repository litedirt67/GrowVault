import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isPermissionError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || 'Terjadi kesalahan tidak terduga.';
    let isPermissionError = false;
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string' && 'operationType' in parsed) {
        isPermissionError = parsed.error.toLowerCase().includes('permission');
        message = `Firestore ${parsed.operationType} ditolak pada "${parsed.path ?? 'unknown'}": ${parsed.error}`;
      }
    } catch {
      // Plain runtime error
    }
    return { hasError: true, message, isPermissionError };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#0E222E] text-[#F3EAD8] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#152F3E] border-2 border-[#08141C] shadow-[0_6px_0_#08141C] rounded-lg p-6 space-y-4">
            <h1 className="text-xl font-bold font-['Outfit'] text-[#FDE68A]">
              {this.state.isPermissionError ? 'Akses Database Ditolak' : 'Terjadi Kesalahan Aplikasi'}
            </h1>
            <p className="text-sm text-[#D6E2E8] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '', isPermissionError: false })}
              className="px-4 py-2 bg-[#10B981] hover:bg-[#059669] text-[#052117] font-semibold text-sm rounded border-2 border-[#06281C] shadow-[0_3px_0_#06281C] cursor-pointer"
            >
              Muat Ulang Tampilan
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
