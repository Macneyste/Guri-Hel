import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx } from './cx';
import { IconButton } from './IconButton';

interface DialogProps {
  open: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  /** A sheet rises from the bottom on phones and is a normal dialog on wider screens. */
  sheet?: boolean;
}

/** The native modal dialog traps focus, restores it on close and handles Escape. */
export function Dialog({ open, title, closeLabel, onClose, children, sheet = false }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className={cx(
        'max-h-[85dvh] w-full max-w-lg overflow-auto border border-line bg-surface p-4 text-ink shadow-float backdrop:bg-black/60',
        sheet
          ? 'mx-auto mt-auto mb-0 rounded-t-sheet pb-[max(1rem,env(safe-area-inset-bottom))] md:my-auto md:rounded-sheet'
          : 'm-auto rounded-sheet max-md:w-[calc(100%-2rem)]',
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 id={titleId} className="text-title">
          {title}
        </h2>
        <IconButton
          variant="ghost"
          label={closeLabel}
          icon={<X size={20} />}
          onClick={() => ref.current?.close()}
        />
      </div>
      {children}
    </dialog>
  );
}
