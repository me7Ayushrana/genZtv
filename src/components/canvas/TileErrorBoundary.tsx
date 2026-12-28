import React from 'react';
import { AlertTriangle, RotateCcw, X } from 'lucide-react';

interface TileErrorBoundaryProps {
  tileTitle: string;
  canClose: boolean;
  onClose?: () => void;
  children: React.ReactNode;
}

interface TileErrorBoundaryState {
  hasError: boolean;
  message: string;
  retryCount: number;
}

export class TileErrorBoundary extends React.Component<
  TileErrorBoundaryProps,
  TileErrorBoundaryState
> {
  state: TileErrorBoundaryState = {
    hasError: false,
    message: '',
    retryCount: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<TileErrorBoundaryState> {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error in this tile.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[genZtv] Tile "${this.props.tileTitle}" crashed:`, error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState((prev) => ({
      hasError: false,
      message: '',
      retryCount: prev.retryCount + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="w-full h-full flex items-center justify-center p-4 bg-aether-surface/95 text-aether-text select-text"
        >
          <div className="max-w-xs w-full rounded-xl border border-red-500/35 bg-red-500/10 p-4 text-center flex flex-col items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-red-400" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-aether-text">
                This tile hit an error
              </h3>
              <p className="text-xs text-aether-muted leading-relaxed">
                <strong className="text-aether-text">{this.props.tileTitle}</strong> stopped rendering. The rest of your workspace is safe.
              </p>
            </div>
            {this.state.message && (
              <details className="w-full text-left">
                <summary className="text-[11px] text-aether-muted hover:text-aether-text cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary rounded px-1">
                  Technical details
                </summary>
                <pre className="mt-1.5 p-2 rounded bg-black/40 border border-white/10 text-[10px] font-mono text-red-200 whitespace-pre-wrap break-words max-h-24 overflow-y-auto">
                  {this.state.message}
                </pre>
              </details>
            )}
            <div className="flex items-center gap-2 w-full">
              <button
                type="button"
                onClick={this.handleRetry}
                className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-aether-primary hover:bg-aether-primary-hover text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Retry
              </button>
              {this.props.canClose && this.props.onClose && (
                <button
                  type="button"
                  onClick={this.props.onClose}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-aether-border/40 text-xs font-semibold text-aether-text flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" /> Close
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <React.Fragment key={this.state.retryCount}>
        {this.props.children}
      </React.Fragment>
    );
  }
}
