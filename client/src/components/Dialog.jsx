import { useEffect, useId, useRef } from 'react';

// A minimal modal: overlay, title, Escape to close, focus moved inside.
function Dialog({ title, onClose, children }) {
  const titleId = useId();
  const panelRef = useRef(null);

  useEffect(() => {
    const first = panelRef.current?.querySelector('textarea, button:not([disabled])');
    first?.focus();

    const onKeyDown = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-slate-900/40 p-4">
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-lg">
        <h2 id={titleId} className="text-lg font-semibold text-slate-900">{title}</h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export default Dialog;
