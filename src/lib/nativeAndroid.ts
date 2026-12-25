import { Capacitor } from '@capacitor/core';

interface CapPluginListenerHandle {
  remove: () => Promise<void>;
}

interface OptionalPlugins {
  App?: {
    exitApp?: () => Promise<void>;
    addListener?: (
      eventName: 'backButton',
      cb: (event: { canGoBack?: boolean }) => void
    ) => Promise<CapPluginListenerHandle>;
  };
  StatusBar?: {
    setOverlaysWebView?: (opts: { overlay: boolean }) => Promise<void>;
    setBackgroundColor?: (opts: { color: string }) => Promise<void>;
    setStyle?: (opts: { style: 'DARK' | 'LIGHT' }) => Promise<void>;
  };
  SplashScreen?: {
    hide?: (opts?: { fadeOutDuration?: number }) => Promise<void>;
  };
}

function getOptionalPlugins(): OptionalPlugins {
  try {
    return ((Capacitor as any)?.Plugins || {}) as OptionalPlugins;
  } catch {
    return {};
  }
}

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function syncNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  const isDark = theme === 'dark';
  const color = isDark ? '#070b16' : '#f3f6fb';

  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (meta) meta.setAttribute('content', color);
  }

  if (!isNativeApp()) return;
  try {
    const statusBar = getOptionalPlugins().StatusBar;
    if (!statusBar) return;
    await statusBar.setOverlaysWebView?.({ overlay: false });
    await statusBar.setBackgroundColor?.({ color });
    await statusBar.setStyle?.({ style: isDark ? 'DARK' : 'LIGHT' });
  } catch {
    // Ignore when StatusBar plugin is unavailable
  }
}

export async function hideNativeSplashScreen(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await getOptionalPlugins().SplashScreen?.hide?.({ fadeOutDuration: 260 });
  } catch {
    // Ignore if already hidden or unavailable
  }
}

export async function exitNativeApp(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await getOptionalPlugins().App?.exitApp?.();
  } catch {
    // Ignore
  }
}

export function registerAndroidBackButton(onBack: () => boolean | void): () => void {
  if (!isNativeApp()) {
    return () => {};
  }

  const appPlugin = getOptionalPlugins().App;
  if (!appPlugin?.addListener) {
    return () => {};
  }

  let removed = false;
  let listenerHandle: CapPluginListenerHandle | null = null;

  appPlugin
    .addListener('backButton', ({ canGoBack }) => {
      const handled = onBack();
      if (handled) return;
      if (canGoBack && window.history.length > 1) {
        window.history.back();
        return;
      }
      appPlugin.exitApp?.().catch(() => {});
    })
    .then((handle) => {
      if (removed) {
        handle.remove().catch(() => {});
      } else {
        listenerHandle = handle;
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    if (listenerHandle) {
      listenerHandle.remove().catch(() => {});
    }
  };
}

interface NativeAuthBridge {
  isAvailable?: () => boolean;
  openExternalBrowser?: (url: string) => boolean;
  savePkceSession?: (verifier: string, state: string, role: string) => boolean;
  consumePkceSession?: () => string;
  consumePendingAuthCallback?: () => string;
}

export interface NativePkceSession {
  codeVerifier: string;
  state: string;
  role: string;
}

export interface NativeAuthCallbackPayload {
  code?: string;
  state?: string;
  error?: string;
}

function getNativeAuthBridge(): NativeAuthBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as any).NativeAndroidAuth as NativeAuthBridge | undefined;
  return bridge && typeof bridge === 'object' ? bridge : null;
}

export function hasNativeAuthBridge(): boolean {
  try {
    const bridge = getNativeAuthBridge();
    if (!bridge) return false;
    return typeof bridge.isAvailable === 'function' ? Boolean(bridge.isAvailable()) : true;
  } catch {
    return false;
  }
}

export function openExternalBrowser(url: string): boolean {
  try {
    const bridge = getNativeAuthBridge();
    if (!bridge?.openExternalBrowser) return false;
    return Boolean(bridge.openExternalBrowser(url));
  } catch {
    return false;
  }
}

export function saveNativePkceSession(verifier: string, state: string, role: string): boolean {
  try {
    const bridge = getNativeAuthBridge();
    if (!bridge?.savePkceSession) return false;
    return Boolean(bridge.savePkceSession(verifier, state, role));
  } catch {
    return false;
  }
}

export function consumeNativePkceSession(): NativePkceSession | null {
  try {
    const bridge = getNativeAuthBridge();
    if (!bridge?.consumePkceSession) return null;
    const raw = bridge.consumePkceSession();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NativePkceSession>;
    if (!parsed.codeVerifier || !parsed.state) return null;
    return {
      codeVerifier: parsed.codeVerifier,
      state: parsed.state,
      role: parsed.role || 'STUDENT',
    };
  } catch {
    return null;
  }
}

export function consumePendingNativeAuthCallback(): NativeAuthCallbackPayload | null {
  try {
    const bridge = getNativeAuthBridge();
    if (!bridge?.consumePendingAuthCallback) return null;
    const raw = bridge.consumePendingAuthCallback();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as NativeAuthCallbackPayload;
    if (!parsed || (!parsed.code && !parsed.error)) return null;
    return parsed;
  } catch {
    return null;
  }
}
