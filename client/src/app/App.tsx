import { healthResponseSchema } from '@gurihel/shared';
import { useEffect, useState } from 'react';

type ServerState = 'checking' | 'ok' | 'unavailable';

const MESSAGE: Record<ServerState, string> = {
  checking: 'Server-ka waa la hubinayaa…',
  ok: 'Server-ka iyo database-ku way shaqaynayaan.',
  unavailable: 'Server-ka lama gaari karo hadda.',
};

export function App() {
  const [server, setServer] = useState<ServerState>('checking');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/health/ready', { signal: controller.signal })
      .then(async (response) => healthResponseSchema.parse(await response.json()).data.status)
      .catch((): ServerState => 'unavailable')
      .then((state) => {
        if (!controller.signal.aborted) setServer(state);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>GuriHel</h1>
      <p>Suuqa hantida Soomaaliya. Dhismuhu wuu socdaa.</p>
      <p role="status">{MESSAGE[server]}</p>
    </main>
  );
}
