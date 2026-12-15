import React from 'react';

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
      message: error?.message || 'Unexpected application error.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = `${parsed.error} (${parsed.operationType || 'db'} · ${parsed.path || ''})`;
        }
      } catch {
        // non-JSON error
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
          <div className="max-w-lg w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] rounded-lg p-8 space-y-4">
            <p className="font-mono-tabular text-xs tracking-wider uppercase text-[var(--text-muted)]">
              System Notice
            </p>
            <h1 className="font-display text-3xl font-semibold">
              Terjadi kendala pada sesi aplikasi
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed break-words">
              {friendly}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium rounded-md bg-[var(--accent-bg)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity"
            >
              Muat Ulang / Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
