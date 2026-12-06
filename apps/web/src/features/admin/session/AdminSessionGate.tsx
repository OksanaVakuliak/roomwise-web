'use client';

import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef } from 'react';
import { ErrorState } from '@/components/system';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useAdminMe } from '@/lib/admin-api/auth';
import { toAdminError } from '@/lib/admin-api/errors';
import { adminKeys } from '@/lib/admin-api/keys';
import { AdminLoadingGate } from './AdminLoadingGate';
import { useAdminSession } from './context';

export function AdminSessionGate({ children }: { children: ReactNode }) {
  const { session, reauthing, declined, requestReauth } = useAdminSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const me = useAdminMe();
  const redirected = useRef(false);

  const anonymous = session.status === 'anonymous';
  const stale =
    me.isError &&
    me.data != null &&
    toAdminError(me.error).kind === 'unauthenticated';

  useEffect(() => {
    const leave = () => {
      if (redirected.current) return;
      redirected.current = true;
      queryClient.removeQueries({
        queryKey: adminKeys.all(),
        predicate: (query) => query.queryKey[1] !== 'me',
      });
      queryClient.setQueryData(adminKeys.me(), null);
      const next = `${pathname}${window.location.search}`;
      router.replace(`/admin/login?next=${encodeURIComponent(next)}`);
    };
    const onUnauthenticated = () => {
      if (!declined && queryClient.getQueryData(adminKeys.me())) {
        requestReauth().catch(() => undefined);
      } else {
        leave();
      }
    };
    if (reauthing) return;
    if (anonymous || declined) {
      leave();
      return;
    }
    if (stale) onUnauthenticated();
    return queryClient.getQueryCache().subscribe((event) => {
      if (
        event.type === 'updated' &&
        event.action.type === 'error' &&
        event.query.queryKey[0] === 'admin' &&
        toAdminError(event.action.error).kind === 'unauthenticated'
      ) {
        onUnauthenticated();
      }
    });
  }, [
    anonymous,
    declined,
    pathname,
    queryClient,
    reauthing,
    requestReauth,
    router,
    stale,
  ]);

  if (session.status === 'error') {
    return <ErrorState headingLevel={2} onRetry={session.retry} />;
  }
  if (anonymous) {
    return null;
  }
  return (
    <AdminLoadingGate checking={session.status === 'checking'}>
      {session.status === 'authenticated' ? children : null}
    </AdminLoadingGate>
  );
}
