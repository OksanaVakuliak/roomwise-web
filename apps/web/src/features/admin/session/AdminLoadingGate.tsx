'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { EmptyState, Progress, VisuallyHidden } from '@/components/ui';
import styles from './AdminLoadingGate.module.css';
import {
  ADMIN_LOADING_DELAY_MS,
  ADMIN_LOADING_MAX_MS,
  ADMIN_LOADING_QUIET_MS,
} from './loading-timing';

export type AdminLoadingGateProps = {
  checking: boolean;
  children: ReactNode;
};

function useFirstDataPending(): boolean {
  const queryClient = useQueryClient();
  const cache = queryClient.getQueryCache();
  const subscribe = useCallback(
    (notify: () => void) => cache.subscribe(notify),
    [cache],
  );
  const getSnapshot = useCallback(
    () =>
      cache.findAll({
        predicate: (query) =>
          query.queryKey[0] === 'admin' &&
          query.queryKey[1] !== 'me' &&
          query.state.data === undefined &&
          query.state.fetchStatus === 'fetching',
      }).length > 0,
    [cache],
  );
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

export function AdminLoadingGate({
  checking,
  children,
}: AdminLoadingGateProps) {
  const t = useTranslations('Admin.session');
  const pending = useFirstDataPending();
  const [settled, setSettled] = useState(false);
  const [delayPassed, setDelayPassed] = useState(false);

  useEffect(() => {
    const show = setTimeout(() => setDelayPassed(true), ADMIN_LOADING_DELAY_MS);
    const giveUp = setTimeout(() => setSettled(true), ADMIN_LOADING_MAX_MS);
    return () => {
      clearTimeout(show);
      clearTimeout(giveUp);
    };
  }, []);

  useEffect(() => {
    if (checking || pending || settled) return;
    const timer = setTimeout(() => setSettled(true), ADMIN_LOADING_QUIET_MS);
    return () => clearTimeout(timer);
  }, [checking, pending, settled]);

  const loading = !settled;
  const label = checking ? t('checking') : t('loadingData');

  return (
    <div className={styles.root}>
      <div className={loading ? styles.hidden : styles.content} inert={loading}>
        {children}
      </div>
      {loading ? (
        <div role="status" className={delayPassed ? styles.overlay : undefined}>
          {delayPassed ? (
            <div key={checking ? 'checking' : 'data'} className={styles.stage}>
              <EmptyState
                icon="info"
                title={label}
                action={
                  <div className={styles.progress}>
                    <Progress label={t('loadingProgress')} />
                  </div>
                }
              />
            </div>
          ) : (
            <VisuallyHidden>{label}</VisuallyHidden>
          )}
        </div>
      ) : null}
    </div>
  );
}
