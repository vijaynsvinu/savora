import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
import { reportError } from '../services/reportError'; // the only function that talks to Sentry/Crashlytics

// Catches errors thrown while rendering. It does NOT catch async or event-handler errors,
// those are handled in the hook with try/catch/finally.
// Use one at the app root and one per navigator.

interface IErrorBoundaryProps {
  children: React.ReactNode;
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

  componentDidCatch(error: Error) {
    reportError(error);
  }

  handleTryAgain = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    // Plain styles here on purpose: the theme itself may be what crashed
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <Text>Something went wrong.</Text>
        <Pressable onPress={this.handleTryAgain}>
          <Text>Try again</Text>
        </Pressable>
      </View>
    );
  }
}

export default ErrorBoundary;
