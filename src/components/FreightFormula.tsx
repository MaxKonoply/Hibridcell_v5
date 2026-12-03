import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';

export function FreightFormula({ label, children }: { label: string; children: ReactNode }) {
  const titleId = useId();
  const popoverId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hover, setHover] = useState<{ left: number; top: number; above: boolean } | null>(null);
  const [open, setOpen] = useState(false);

  const clearTimer = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  const delayClose = () => {
    clearTimer();
    timer.current = setTimeout(() => setHover(null), 120);
  };
  const preview = () => {
    clearTimer();
    if (dialog.current?.open || !trigger.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const width = Math.min(344, innerWidth - 24);
    const above = innerHeight - rect.bottom < 270 && rect.top > innerHeight / 2;
    setHover({
      left: Math.max(12, Math.min(innerWidth - width - 12, rect.left + rect.width / 2 - width / 2)),
      top: above ? rect.top - 4 : rect.bottom + 4,
      above,
    });
  };
  const showDialog = () => {
    clearTimer();
    setHover(null);
    dialog.current?.showModal();
    setOpen(true);
  };
  useEffect(() => {
    if (!hover) return;
    const dismiss = (event?: Event) => {
      if (event?.target instanceof Element && event.target.closest('.fe-popover')) return;
      setHover(null);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') dismiss(); };
    window.addEventListener('keydown', escape);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', dismiss, true);
    return () => {
      window.removeEventListener('keydown', escape);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', dismiss, true);
    };
  }, [hover]);
  useEffect(() => clearTimer, []);
  useEffect(() => { if (open) closeButton.current?.focus({ preventScroll: true }); }, [open]);

  const portal = document.fullscreenElement ?? document.body;
  return <>
    <button ref={trigger} className="fe-info" type="button" aria-label={'Формула: ' + label}
      aria-haspopup="dialog" aria-expanded={open} aria-describedby={hover ? popoverId : undefined}
      onPointerEnter={event => {
        if (event.pointerType === 'mouse' && matchMedia('(hover: hover)').matches) preview();
      }}
      onPointerLeave={delayClose} onClick={showDialog}>
      <Info size={15} aria-hidden="true"/>
    </button>
    {hover && createPortal(
      <div id={popoverId} role="tooltip" className={'fe-popover' + (hover.above ? ' fe-popover-above' : '')}
        style={{ left: hover.left, top: hover.top }}
        onPointerEnter={clearTimer} onPointerLeave={delayClose}>
        <strong>{label}</strong>
        <div className="fe-formula-body">{children}</div>
      </div>, portal)}
    {createPortal(
      <dialog ref={dialog} className="fe-dialog" aria-labelledby={titleId}
        onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={event => {
          if (event.target !== event.currentTarget) return;
          const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
          if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
            event.currentTarget.close();
          }
        }}>
        {open && <>
          <div className="fe-dialog-head">
            <h2 id={titleId}>{label}</h2>
            <button ref={closeButton} type="button" className="fe-info" aria-label="Закрыть формулу" onClick={() => dialog.current?.close()}>
              <X size={20} aria-hidden="true"/>
            </button>
          </div>
          <div className="fe-formula-body" tabIndex={0}>{children}</div>
        </>}
      </dialog>, portal)}
  </>;
}
