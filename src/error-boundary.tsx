import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="center"><section className="panel" role="alert">
      <h1>FitCore could not open this page</h1>
      <p>Reload the app to try again.</p>
      <button className="primary" onClick={() => window.location.reload()}>Reload FitCore</button>
    </section></main>;
  }
}
