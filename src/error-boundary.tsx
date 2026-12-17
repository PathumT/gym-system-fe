import { Component, type ReactNode } from 'react';
import { Button } from './components/ui/button';
import { Card } from './components/ui/card';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="center"><Card as="section" role="alert">
      <h1>FitCore could not open this page</h1>
      <p>Reload the app to try again.</p>
      <Button onClick={() => window.location.reload()}>Reload FitCore</Button>
    </Card></main>;
  }
}
