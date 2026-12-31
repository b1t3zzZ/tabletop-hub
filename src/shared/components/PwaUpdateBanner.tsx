import { RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { applyAppUpdate, initPwaUpdater } from '../../core/pwa.ts';
import { useSession } from '../../engine/sessionStore.tsx';

export function PwaUpdateBanner() {
  const { activeSession } = useSession();
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const hasSessionRef = useRef(activeSession !== null);

  useEffect(() => {
    hasSessionRef.current = activeSession !== null;
  }, [activeSession]);

  useEffect(() => {
    return initPwaUpdater(() => {
      if (!hasSessionRef.current) {
        window.location.reload();
        return;
      }
      setUpdateAvailable(true);
    });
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
          void applyAppUpdate();
        }}
      >
        <RefreshCw size={15} aria-hidden="true" />
        <span>Обновить</span>
      </button>
    </div>
  );
}
