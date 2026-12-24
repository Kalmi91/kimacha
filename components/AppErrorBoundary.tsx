import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import TroubleScreen from '@/components/TroubleScreen';
import { logError } from '@/lib/appDiagnostics';
import { t } from '@/lib/i18n';

// Kept outside the providers so failures during their startup are recorded too.
// `plain`: the guard around the error screen itself. If that breaks as well, one line of bare text is left.
export default class AppErrorBoundary extends Component<{ children: ReactNode; plain?: boolean }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logError('render-error', error, info.componentStack);
    void SplashScreen.hideAsync().catch(() => {});
  }

  // On the web a reload also brings a fresh bundle; on the phone the app's tree is built again.
  retry = () => {
    if (Platform.OS === 'web') window.location.reload();
    else this.setState({ failed: false });
  };

  render() {
    if (!this.state.failed) return this.props.children;
    if (!this.props.plain) {
      return (
        <AppErrorBoundary plain>
          <TroubleScreen onRetry={this.retry} />
        </AppErrorBoundary>
      );
    }
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text accessibilityRole="alert" style={{ fontSize: 16, textAlign: 'center' }}>{`${t().trouble.title} ${t().settings.diagnostics.renderError}`}</Text>
      </View>
    );
  }
}
