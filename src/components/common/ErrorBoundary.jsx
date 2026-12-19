import React from 'react';

/**
 * Production-safe React ErrorBoundary.
 * Displays a recoverable fallback without exposing stack traces, file paths, or internals.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    const msg = String(error?.message || '');
    const isChunkError =
      error?.name === 'ChunkLoadError' ||
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('error loading dynamically imported module');
    return { hasError: true, isChunkError };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="w-full h-[var(--app-height)] bg-[#02040a] text-slate-200 flex items-center justify-center p-6 font-mono"
        >
          <div className="max-w-md w-full border border-amber-400/40 bg-[#060d1a] p-5 space-y-3 shadow-2xl">
            <div className="text-xs font-semibold tracking-widest text-amber-300 uppercase">
              ⚠ View Recovery Notice
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {this.state.isChunkError
                ? 'A newer version of Three-Body Dynamics was deployed. Click Reload App to fetch the latest simulator modules.'
                : 'Something went wrong while rendering this view. No simulation secrets were exposed. You can retry or reload the application safely.'}
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="px-3 py-1.5 border border-cyan-400/50 bg-cyan-400/15 text-cyan-200 text-xs hover:bg-cyan-400/25"
              >
                Retry View
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1.5 border border-white/20 text-slate-300 text-xs hover:text-white"
              >
                Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
