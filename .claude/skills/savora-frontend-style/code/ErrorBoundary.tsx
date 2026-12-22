import * as React from 'react';

// Catches errors thrown while rendering (a try/catch can't). It does NOT catch async or
// event-handler errors, those are handled in the hook with try/catch/finally.
// Use one at the app root and one around each route.

interface IErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface IErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends React.Component<
  IErrorBoundaryProps,
  IErrorBoundaryState
> {
  state: IErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): IErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // The one place render errors are logged (send to Sentry or similar here)
    console.error('Error in ErrorBoundary', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      this.props.fallback || (
        <div className="ErrorBoundaryMessage">
          <p>Something went wrong on this page.</p>
          <button onClick={() => window.location.reload()}>Reload</button>
        </div>
      )
    );
  }
}

export default ErrorBoundary;
