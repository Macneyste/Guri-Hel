import { z } from 'zod';

// Zod otherwise tries to compile code from text, which the browser security policy forbids.
z.config({ jitless: true });
