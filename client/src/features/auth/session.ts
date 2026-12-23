import {
  mfaSetupResponseSchema,
  recoveryCodesResponseSchema,
  sessionsResponseSchema,
  userResponseSchema,
  webLoginResponseSchema,
  type User,
} from '@gurihel/shared';
import { queryOptions, useQueryClient } from '@tanstack/react-query';
import { ApiError, forgetCsrf, getPrivate, sendPrivate, sendPublic } from '../../lib/http';

const SIGNED_OUT = new Set(['UNAUTHENTICATED', 'SESSION_EXPIRED', 'ACCOUNT_SUSPENDED']);

/** The signed-in person, or null for a guest. */
export const meQuery = queryOptions({
  queryKey: ['private', 'me'],
  queryFn: async ({ signal }): Promise<User | null> => {
    try {
      return (await getPrivate(userResponseSchema, '/auth/me', { signal })).data;
    } catch (error) {
      if (error instanceof ApiError && SIGNED_OUT.has(error.code)) return null;
      throw error;
    }
  },
});

export const sessionsQuery = queryOptions({
  queryKey: ['private', 'sessions'],
  queryFn: async ({ signal }) =>
    (await getPrivate(sessionsResponseSchema, '/auth/sessions', { signal })).data,
});

export function useAuth() {
  const client = useQueryClient();

  function become(user: User | null) {
    forgetCsrf();
    // Nothing of one person may stay on the screen of the next.
    client.removeQueries({
      queryKey: ['private'],
      predicate: ({ queryKey }) => queryKey[1] !== 'me',
    });
    client.setQueryData(meQuery.queryKey, user);
  }

  async function finish(path: string, input: unknown): Promise<'done' | 'code needed'> {
    const { data } = webLoginResponseSchema.parse(await sendPublic(path, input));
    if ('mfaRequired' in data) return 'code needed';
    become(data.user);
    return 'done';
  }

  return {
    login: (input: { email: string; password: string }) => finish('/auth/login', input),
    enterCode: (code: string) => finish('/auth/mfa', { code }),
    async logout() {
      try {
        await sendPrivate('POST', '/auth/logout');
      } catch (error) {
        if (!(error instanceof ApiError && SIGNED_OUT.has(error.code))) throw error;
      }
      become(null);
    },
    async endSession(id?: string) {
      await sendPrivate('DELETE', id ? `/auth/sessions/${id}` : '/auth/sessions');
      await client.invalidateQueries({ queryKey: sessionsQuery.queryKey });
    },
    async startMfa() {
      return mfaSetupResponseSchema.parse(await sendPrivate('POST', '/auth/mfa/setup')).data;
    },
    async enableMfa(code: string) {
      const answer = await sendPrivate('POST', '/auth/mfa/enable', { code });
      forgetCsrf();
      return recoveryCodesResponseSchema.parse(answer).data.recoveryCodes;
    },
    async disableMfa() {
      await sendPrivate('POST', '/auth/mfa/disable');
      await client.invalidateQueries({ queryKey: ['private'] });
    },
    refreshMe: () => client.invalidateQueries({ queryKey: ['private'] }),
  };
}
