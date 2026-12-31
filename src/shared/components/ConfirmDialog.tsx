import { useEffect } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Отмена',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-body"
      onClick={onCancel}
    >
      <div className="dialog-panel" onClick={(e) => e.stopPropagation()}>
        <h2 className="dialog-title" id="confirm-dialog-title">
          {title}
        </h2>
        <p className="dialog-body" id="confirm-dialog-body">
          {description}
        </p>
        <div className="dialog-actions">
          <button
            type="button"
            id="confirm-dialog-cancel"
            className="btn btn-ghost btn-compact"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            id="confirm-dialog-accept"
            className={danger ? 'btn btn-danger-ghost btn-compact' : 'btn btn-primary btn-compact'}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
