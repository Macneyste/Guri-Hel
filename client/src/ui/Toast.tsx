import { X } from 'lucide-react';
import { createContext, use, useCallback, useRef, useState, type ReactNode } from 'react';
import { cx } from './cx';
import { IconButton } from './IconButton';

type Tone = 'neutral' | 'success' | 'danger';
interface ToastMessage {
  id: number;
  text: string;
  tone: Tone;
}
type ShowToast = (text: string, tone?: Tone) => void;

const ToastContext = createContext<ShowToast | null>(null);
const BORDER = { neutral: 'border-line', success: 'border-success', danger: 'border-danger' };
const VISIBLE_MS = 6_000;

export function ToastProvider({
  dismissLabel,
  children,
}: {
  dismissLabel: string;
  children: ReactNode;
}) {
  const [messages, setMessages] = useState<ToastMessage[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setMessages((current) => current.filter((message) => message.id !== id));
  }, []);

  const show = useCallback<ShowToast>(
    (text, tone = 'neutral') => {
      const id = nextId.current++;
      setMessages((current) => [...current.slice(-2), { id, text, tone }]);
      // Errors stay until dismissed, so nobody misses one.
      if (tone !== 'danger') setTimeout(() => dismiss(id), VISIBLE_MS);
    },
    [dismiss],
  );

  return (
    <ToastContext value={show}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 grid justify-items-center gap-2 px-4 md:bottom-6"
      >
        {messages.map((message) => (
          <div
            key={message.id}
            className={cx(
              'pointer-events-auto flex w-full max-w-md items-center justify-between gap-2 rounded-control border bg-surface py-1 pr-1 pl-4 text-ink shadow-float',
              BORDER[message.tone],
            )}
          >
            {message.text}
            <IconButton
              variant="ghost"
              label={dismissLabel}
              icon={<X size={18} />}
              onClick={() => dismiss(message.id)}
            />
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export function useToast(): ShowToast {
  const show = use(ToastContext);
  if (!show) throw new Error('useToast needs a ToastProvider above it.');
  return show;
}
