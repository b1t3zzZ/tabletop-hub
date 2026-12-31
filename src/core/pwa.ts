import { registerSW } from 'virtual:pwa-register';

export type UpdateCheckResult = 'updating' | 'up_to_date' | 'unsupported';

const FOREGROUND_CHECK_THROTTLE_MS = 30_000;

let initialized = false;
let registrationRef: ServiceWorkerRegistration | null = null;
let updateFnRef: ((reloadPage?: boolean) => Promise<void>) | null = null;
let lastCheckAt = 0;
let controllerChangeNotified = false;
const listeners = new Set<() => void>();

function notifyUpdateReady() {
  if (controllerChangeNotified) return;
  controllerChangeNotified = true;
  for (const listener of listeners) {
    listener();
  }
}

export function initPwaUpdater(onUpdateReady: () => void): () => void {
  listeners.add(onUpdateReady);

  if (!initialized && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    initialized = true;
    const hadController = Boolean(navigator.serviceWorker.controller);

    const handleControllerChange = () => {
      if (hadController) {
        notifyUpdateReady();
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    try {
      updateFnRef = registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
          if (!registration) return;
          registrationRef = registration;
          lastCheckAt = Date.now();

          const handleVisibility = () => {
            if (document.visibilityState !== 'visible') return;
            if (Date.now() - lastCheckAt < FOREGROUND_CHECK_THROTTLE_MS) return;
            lastCheckAt = Date.now();
            void registration.update().catch(() => {});
          };

          document.addEventListener('visibilitychange', handleVisibility);
        },
        onNeedRefresh() {
          notifyUpdateReady();
        },
        onRegisterError() {
          // Ignore registration errors in unsupported WebViews or dev mode
        },
      });
    } catch {
      // Safe fallback when SW registration fails
    }
  }

  return () => {
    listeners.delete(onUpdateReady);
  };
}

export async function applyAppUpdate(): Promise<void> {
  if (updateFnRef) {
    try {
      await updateFnRef(true);
      return;
    } catch {
      // Fall back to direct reload
    }
  }
  window.location.reload();
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }

  try {
    let reg = registrationRef;
    if (!reg) {
      reg = (await navigator.serviceWorker.getRegistration()) ?? null;
      registrationRef = reg;
    }
    if (!reg) {
      return 'unsupported';
    }

    lastCheckAt = Date.now();
    await reg.update();

    if (reg.installing || reg.waiting) {
      return 'updating';
    }

    return 'up_to_date';
  } catch {
    return 'unsupported';
  }
}
