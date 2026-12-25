import { requireOptionalNativeModule } from 'expo';

interface AppInstallerNative {
  /** The phone lets this app install APKs ("install unknown apps"). */
  canInstall(): boolean;
  /** Opens the phone's settings page of that permission. */
  openInstallSettings(): void;
  /** Installs the APK whose pieces are `paths`, in order, over this app. On success Android closes the app, so it only returns by throwing. */
  install(paths: string[]): Promise<void>;
}

export const appInstaller = (): AppInstallerNative | null => requireOptionalNativeModule<AppInstallerNative>('AppInstaller');
