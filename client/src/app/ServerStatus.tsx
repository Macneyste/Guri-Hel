import { healthResponseSchema } from '@gurihel/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../ui/Badge';

type ServerState = 'checking' | 'ok' | 'unavailable';
const TONE = { checking: 'neutral', ok: 'success', unavailable: 'danger' } as const;

export function ServerStatus() {
  const { t } = useTranslation();
  const [state, setState] = useState<ServerState>('checking');

  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      let next: ServerState = 'unavailable';
      try {
        const response = await fetch('/api/v1/health/ready', { signal: controller.signal });
        next = healthResponseSchema.parse(await response.json()).data.status;
      } catch {
        // A network failure or an unreadable answer both mean "unavailable".
      }
      if (!controller.signal.aborted) setState(next);
    }
    void check();
    return () => controller.abort();
  }, []);

  return (
    <p role="status">
      <Badge tone={TONE[state]}>{t(`server.${state}`)}</Badge>
    </p>
  );
}
