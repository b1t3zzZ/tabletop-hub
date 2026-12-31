import { RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export function PwaUpdateBanner() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    try {
      const updateSW = registerSW({
        immediate: false,
        onNeedRefresh() {
          setUpdateAvailable(true);
        },
        onRegisterError() {
          // Ignore registration errors in dev or unsupported WebViews
        },
      });
      updateSwRef.current = updateSW;
    } catch {
      // Safe fallback when SW API is unavailable
    }
  }, []);

  if (!updateAvailable) return null;

  return (
    <div className="pwa-update-banner" id="pwa-update-banner" role="status">
      <span>Доступна новая версия приложения</span>
      <button
        type="button"
        id="pwa-update-btn"
        className="btn btn-primary btn-compact"
        onClick={() => {
          void updateSwRef.current?.(true);
        }}
      >
        <RefreshCw size={15} aria-hidden="true" />
        <span>Обновить</span>
      </button>
    </div>
  );
}
