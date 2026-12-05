'use client';

import { usePathname } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { useEffect } from 'react';
import { Button } from '@/components/ui';
import { routing } from '@/i18n/routing';
import { captureException } from '@/lib/monitoring/client';
import { themeInitScript } from '@/lib/theme';
import catalogs from '../../messages/global-error.json';
import '../styles/global.css';
import { commissioner, tektur } from './fonts';
import styles from './global-error.module.css';

function reload() {
  window.location.reload();
}

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  const segment = usePathname()?.split('/')[1];
  const locale = hasLocale(routing.locales, segment)
    ? segment
    : routing.defaultLocale;
  const t = catalogs[locale];

  useEffect(() => {
    captureException(error);
  }, [error]);

  return (
    <html
      lang={locale}
      className={`${tektur.variable} ${commissioner.variable}`}
      suppressHydrationWarning
    >
      <head>
        <title>{t.title}</title>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: static script built from theme constants */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={styles.body}>
        <main className={styles.root}>
          <h1>{t.title}</h1>
          <p className={styles.message}>{t.message}</p>
          <Button kind="fill" onClick={reload}>
            {t.reload}
          </Button>
        </main>
      </body>
    </html>
  );
}
