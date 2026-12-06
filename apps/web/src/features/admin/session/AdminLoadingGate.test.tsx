import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { useQuery } from '@tanstack/react-query';
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/render-with-providers';
import { AdminLoadingGate } from './AdminLoadingGate';
import {
  ADMIN_LOADING_DELAY_MS,
  ADMIN_LOADING_MAX_MS,
  ADMIN_LOADING_QUIET_MS,
} from './loading-timing';

function Page({ release }: { release: Promise<string> }) {
  const query = useQuery({
    queryKey: ['admin', 'page'],
    queryFn: () => release,
  });
  return <p data-testid="page">{query.data ?? 'skeleton'}</p>;
}

function content() {
  return screen.getByTestId('page').parentElement as HTMLElement;
}

function deferred() {
  let resolve: (value: string) => void = () => undefined;
  const promise = new Promise<string>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('AdminLoadingGate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the content hidden and announces the status before the delay', async () => {
    const { promise } = deferred();
    renderWithProviders(
      <AdminLoadingGate checking={false}>
        <Page release={promise} />
      </AdminLoadingGate>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ADMIN_LOADING_DELAY_MS - 1);
    });

    expect(content()).toHaveAttribute('inert');
    expect(screen.getByRole('status')).toHaveTextContent('Loading your data');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('shows one animated screen until the first data has loaded', async () => {
    const { promise, resolve } = deferred();
    renderWithProviders(
      <AdminLoadingGate checking={false}>
        <Page release={promise} />
      </AdminLoadingGate>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ADMIN_LOADING_DELAY_MS);
    });
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(content()).toHaveAttribute('inert');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(content()).toHaveAttribute('inert');

    await act(async () => {
      resolve('loaded');
      await vi.advanceTimersByTimeAsync(ADMIN_LOADING_QUIET_MS - 1);
    });
    expect(content()).toHaveAttribute('inert');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(content()).not.toHaveAttribute('inert');
    expect(screen.getByTestId('page')).toHaveTextContent('loaded');
  });

  it('never shows the screen again after the first load', async () => {
    const { promise, resolve } = deferred();
    const { queryClient } = renderWithProviders(
      <AdminLoadingGate checking={false}>
        <Page release={promise} />
      </AdminLoadingGate>,
    );
    await act(async () => {
      resolve('loaded');
      await vi.advanceTimersByTimeAsync(ADMIN_LOADING_QUIET_MS + 1);
    });
    await act(async () => {
      void queryClient.prefetchQuery({
        queryKey: ['admin', 'other'],
        queryFn: () => new Promise(() => undefined),
      });
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ADMIN_LOADING_DELAY_MS);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('stays up while the session is being checked', async () => {
    renderWithProviders(<AdminLoadingGate checking>{null}</AdminLoadingGate>);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ADMIN_LOADING_DELAY_MS + 5000);
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Checking your session',
    );
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('keeps the screen past the data limit until the session check ends', async () => {
    renderWithProviders(<AdminLoadingGate checking>{null}</AdminLoadingGate>);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ADMIN_LOADING_MAX_MS + 1000);
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Checking your session',
    );
  });

  it('starts the data limit only after a long session check', async () => {
    const { promise } = deferred();
    const { rerender } = renderWithProviders(
      <AdminLoadingGate checking>{null}</AdminLoadingGate>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ADMIN_LOADING_MAX_MS + 1000);
    });
    rerender(
      <AdminLoadingGate checking={false}>
        <Page release={promise} />
      </AdminLoadingGate>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Loading your data');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ADMIN_LOADING_MAX_MS);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('gives up on slow data after the limit', async () => {
    const { promise } = deferred();
    renderWithProviders(
      <AdminLoadingGate checking={false}>
        <Page release={promise} />
      </AdminLoadingGate>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ADMIN_LOADING_MAX_MS);
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(content()).not.toHaveAttribute('inert');
  });
});

describe('AdminLoadingGate styles', () => {
  it('turns the animation off with reduced motion', () => {
    const css = readFileSync(
      join(import.meta.dirname, 'AdminLoadingGate.module.css'),
      'utf8',
    );
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion'));
    expect(block).toContain('animation: none !important');
    expect(css.slice(0, css.indexOf('@media'))).not.toContain('!important');
  });
});
