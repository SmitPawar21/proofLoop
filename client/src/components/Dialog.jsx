import { useEffect, useId, useRef } from 'react';
import { Button } from './ui';

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled])';

// A modal: overlay, title, Escape or a click outside to close, focus kept
// inside while open and returned to the button that opened it afterwards.
function Dialog({ title, description, onClose, children }) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef(null);
  // Kept in a ref so a new onClose on every render doesn't re-run the effect.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement;
    const panel = panelRef.current;
    const first = panel?.querySelector('textarea, input, button[data-autofocus], button:not([disabled])');
    first?.focus();

    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
      }
      if (event.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll(FOCUSABLE)];
      if (items.length === 0) return;
      const [firstItem, lastItem] = [items[0], items[items.length - 1]];
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (opener instanceof HTMLElement && document.contains(opener)) opener.focus();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onMouseDown={(event) => event.target === event.currentTarget && onCloseRef.current()}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
        <h2 id={titleId} className="text-lg font-semibold text-slate-900">{title}</h2>
        {description && <p id={descriptionId} className="mt-2 text-sm text-slate-600">{description}</p>}
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

// "Are you sure?" for destructive actions. `onConfirm` may return a promise;
// the dialog stays open and shows the error if it fails.
export function ConfirmDialog({ title, description, confirmLabel, busy, error, onConfirm, onCancel }) {
  return (
    <Dialog title={title} description={description} onClose={busy ? () => {} : onCancel}>
      {error && <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={busy} data-autofocus>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm} busy={busy} disabled={busy}>
          {busy ? 'Working…' : confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

export default Dialog;
