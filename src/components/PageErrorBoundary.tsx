import React from 'react';

/**
 * Pages are downloaded on demand, so a dropped connection or a new deployment
 * can make one fail to load. Offer a reload instead of a blank screen.
 */
export class PageErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-slate-600 dark:text-slate-300 font-semibold">This page could not be loaded.</p>
        <button type="button" className="btn-brand text-sm" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}
