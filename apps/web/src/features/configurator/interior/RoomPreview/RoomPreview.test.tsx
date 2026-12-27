import type { ElementCatalog } from '@roomwise/calc-engine';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { type MutableRefObject, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomCanvasProps } from '@/components/ui';
import { area, dimension } from '@/lib/format';
import type { RoomSceneController } from '@/lib/room-3d/engine/controller';
import type { SceneStatus } from '@/lib/room-3d/types';
import { usePreferences } from '@/stores/preferences';
import { blockingViolations } from '@/test/axe';
import { categoryIds, productIds } from '@/test/fixtures/catalog';
import { makeDraftRoom } from '@/test/fixtures/draft';
import {
  makeBedroomLayout,
  makeElementCatalog,
  withDefaultSwing,
} from '@/test/fixtures/elements';
import { renderWithProviders } from '@/test/render-with-providers';
import { setViewport } from '@/test/viewports';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import { RoomPreview } from './RoomPreview';

const controller = vi.hoisted(() => ({
  resetView: vi.fn(),
  topView: vi.fn(),
}));
const canvas = vi.hoisted(() => ({
  props: null as RoomCanvasProps | null,
}));
const support = vi.hoisted(() => ({ webGl: true }));
const lifecycle = vi.hoisted(() => ({ mounts: 0, unmounts: 0 }));

const elements = vi.hoisted(() => ({
  data: undefined as ElementCatalog | undefined,
}));

vi.mock('@/lib/api/elements', () => ({ useElementCatalog: () => elements }));

vi.mock('@/lib/room-3d/support', () => ({
  isWebGlSupported: () => support.webGl,
}));

vi.mock('@/components/ui', async (importActual) => {
  const actual = await importActual<typeof import('@/components/ui')>();
  function RoomCanvas(props: RoomCanvasProps) {
    canvas.props = props;
    const { controllerRef } = props;
    useEffect(() => {
      (controllerRef as MutableRefObject<RoomSceneController | null>).current =
        controller as unknown as RoomSceneController;
    }, [controllerRef]);
    useEffect(() => {
      lifecycle.mounts += 1;
      return () => {
        lifecycle.unmounts += 1;
      };
    }, []);
    return <div data-testid="canvas" />;
  }
  return { ...actual, RoomCanvas };
});

const first = makeDraftRoom({ clientId: 'room-a' });
const second = makeDraftRoom({ clientId: 'room-b', lengthM: 6, widthM: 3 });

const normalized = (text: string) => text.replace(/\s+/g, ' ');

function renderPreview(room = first, locale: 'en' | 'uk' = 'en') {
  return renderWithProviders(<RoomPreview room={room} name="Living room" />, {
    locale,
  });
}

function setStatus(status: SceneStatus) {
  act(() => canvas.props?.onStatus(status));
}

const originalMatchMedia = window.matchMedia;
const originalWidth = window.innerWidth;
const originalHeight = window.innerHeight;

function reduceMotion() {
  const base = window.matchMedia;
  window.matchMedia = ((query: string) => {
    const list = base(query);
    return query.includes('prefers-reduced-motion')
      ? { ...list, matches: true }
      : list;
  }) as typeof window.matchMedia;
}

function previewRoot() {
  return document.querySelector('[data-mode]') as HTMLElement;
}

beforeEach(() => {
  vi.clearAllMocks();
  canvas.props = null;
  lifecycle.mounts = 0;
  lifecycle.unmounts = 0;
  support.webGl = true;
  elements.data = undefined;
  usePreferences.setState({ scene3d: true });
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  window.innerWidth = originalWidth;
  window.innerHeight = originalHeight;
});

describe('RoomPreview', () => {
  it('builds the scene input from the room in metres', async () => {
    await act(async () => {
      renderPreview();
    });

    expect(canvas.props?.input).toMatchObject({
      roomKey: 'room-a',
      lengthM: first.lengthM,
      widthM: first.widthM,
      heightM: first.heightM,
      surfaces: {
        floor: expect.anything(),
        walls: expect.anything(),
        ceiling: expect.anything(),
      },
    });
    expect(canvas.props?.label).toBe('Living room in 3D');
    expect(canvas.props?.roleDescription).toBe('3D view');
  });

  it('passes the layout of the room once the element catalog is there', async () => {
    const bedroom = makeDraftRoom({
      clientId: 'bedroom',
      roomTypeCode: 'BEDROOM',
      lengthM: 4,
      widthM: 3.5,
      heightM: 2.7,
    });
    const { rerender } = renderPreview(bedroom);
    await act(async () => {});
    expect(canvas.props?.layout).toBeNull();

    elements.data = makeElementCatalog();
    await act(async () => {
      rerender(<RoomPreview room={{ ...bedroom }} name="Bedroom" />);
    });

    expect(canvas.props?.layout).toEqual(withDefaultSwing(makeBedroomLayout()));
  });

  it('describes the room dimensions to screen readers', async () => {
    await act(async () => {
      renderPreview();
    });

    const id = canvas.props?.describedBy as string;
    const description = document.getElementById(id);
    const lengthM = first.lengthM as number;
    const widthM = first.widthM as number;
    const heightM = first.heightM as number;
    expect(description).toHaveTextContent(
      normalized(
        `Living room, ${dimension(lengthM, 'en')} × ${dimension(widthM, 'en')}, height ${dimension(heightM, 'en')}, area ${area(lengthM * widthM, 'en')}`,
      ),
    );
  });

  const elementTexts = {
    en: [
      'Interior door 80 × 200 cm, on wall A, near the corner with wall D',
      'Window 140 × 150 cm, in the middle of wall B, window sill 85 cm above the floor',
      'Finishes: Floor skirting, Ceiling skirting, Casing, Window sill',
    ],
    uk: [
      'Міжкімнатні двері 80 × 200 см, на стіні А, біля кута зі стіною Г',
      'Вікно 140 × 150 см, посередині стіни Б, підвіконня на висоті 85 см',
      'Опорядження: Плінтус підлоговий, Плінтус стельовий, Наличник, Підвіконня',
    ],
  };
  const furnished = makeDraftRoom({
    roomTypeCode: 'BEDROOM',
    lengthM: 4,
    widthM: 3.5,
    heightM: 2.7,
  });

  describe.each(['en', 'uk'] as const)('element texts in %s', (locale) => {
    it.each([true, false])(
      'are in the scene description only with a catalog: %s',
      async (loaded) => {
        elements.data = loaded ? makeElementCatalog() : undefined;
        await act(async () => {
          renderPreview(furnished, locale);
        });

        const description = document.getElementById(
          canvas.props?.describedBy as string,
        );
        for (const line of elementTexts[locale]) {
          expect(description?.textContent?.includes(line)).toBe(loaded);
        }
      },
    );

    it.each([true, false])(
      'are in the fallback list only with a catalog: %s',
      async (loaded) => {
        support.webGl = false;
        elements.data = loaded ? makeElementCatalog() : undefined;
        await act(async () => {
          renderPreview(furnished, locale);
        });

        const items = screen
          .getAllByRole('listitem')
          .map((item) => item.textContent);
        expect(items.slice(3)).toEqual(loaded ? elementTexts[locale] : []);
      },
    );
  });

  it('calls the controller from the toolbar buttons', async () => {
    await act(async () => {
      renderPreview();
    });
    setStatus('ready');

    fireEvent.click(screen.getByRole('button', { name: en.RoomPreview.reset }));
    fireEvent.click(screen.getByRole('button', { name: en.RoomPreview.top }));

    expect(controller.resetView).toHaveBeenCalledTimes(1);
    expect(controller.topView).toHaveBeenCalledTimes(1);
  });

  it('keeps the toolbar disabled until the scene is ready', async () => {
    await act(async () => {
      renderPreview();
    });
    const reset = screen.getByRole('button', { name: en.RoomPreview.reset });
    const top = screen.getByRole('button', { name: en.RoomPreview.top });
    expect(reset).toBeDisabled();
    expect(top).toBeDisabled();

    setStatus('ready');

    expect(reset).toBeEnabled();
    expect(top).toBeEnabled();
  });

  it('gives the canvas a new room key when the room changes', async () => {
    let view!: ReturnType<typeof renderPreview>;
    await act(async () => {
      view = renderPreview();
    });
    expect(canvas.props?.input.roomKey).toBe('room-a');

    await act(async () => {
      view.rerender(<RoomPreview room={second} name="Living room" />);
    });

    expect(canvas.props?.input).toMatchObject({
      roomKey: 'room-b',
      lengthM: 6,
      widthM: 3,
    });
  });

  it('shows a skeleton while the engine loads and hides it when ready', async () => {
    await act(async () => {
      renderPreview();
    });

    expect(
      screen.getByRole('status', { name: en.RoomPreview.loading }),
    ).toBeInTheDocument();

    setStatus('ready');

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('renders nothing for a room without dimensions', async () => {
    await act(async () => {
      renderPreview(makeDraftRoom({ clientId: 'room-c', lengthM: null }));
    });

    expect(screen.queryByTestId('canvas')).not.toBeInTheDocument();
  });

  it('renders the canvas once dimensions appear after a first empty render', async () => {
    let view!: ReturnType<typeof renderPreview>;
    await act(async () => {
      view = renderPreview(
        makeDraftRoom({ clientId: 'room-a', lengthM: null }),
      );
    });
    expect(screen.queryByTestId('canvas')).not.toBeInTheDocument();

    await act(async () => {
      view.rerender(<RoomPreview room={first} name="Living room" />);
    });

    expect(screen.getByTestId('canvas')).toBeInTheDocument();
    expect(canvas.props?.colors).toEqual({
      background: expect.any(String),
      neutral: expect.any(String),
      edge: expect.any(String),
      elements: expect.any(Object),
    });
  });

  it('re-reads the colours when the theme changes', async () => {
    await act(async () => {
      renderPreview();
    });
    const before = canvas.props?.colors;
    const tokens: Record<string, string> = {
      '--paper': '#101010',
      '--paint': '#202020',
      '--line': '#303030',
      '--element-leaf': '#404040',
      '--element-frame': '#505050',
      '--element-glass': '#606060',
      '--element-skirting': '#707070',
    };
    const style = vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      getPropertyValue: (name: string) => tokens[name] ?? '',
    } as unknown as CSSStyleDeclaration);

    document.documentElement.setAttribute('data-theme', 'dark');

    try {
      await waitFor(() =>
        expect(canvas.props?.colors).toEqual({
          background: '#101010',
          neutral: '#202020',
          edge: '#303030',
          elements: {
            leaf: '#404040',
            frame: '#505050',
            glass: '#606060',
            skirting: '#707070',
          },
        }),
      );
      expect(canvas.props?.colors).not.toEqual(before);
    } finally {
      style.mockRestore();
      document.documentElement.removeAttribute('data-theme');
    }
  });

  it('localises the texts', async () => {
    await act(async () => {
      renderPreview(first, 'uk');
    });

    expect(
      screen.getByRole('button', { name: uk.RoomPreview.reset }),
    ).toBeInTheDocument();
    expect(canvas.props?.roleDescription).toBe(uk.RoomPreview.roleDescription);
  });

  it('draws the 2D room instead of the canvas when WebGL is unsupported', async () => {
    support.webGl = false;
    await act(async () => {
      renderPreview();
    });

    expect(screen.queryByTestId('canvas')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: en.RoomPreview.reset }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(
      expect.stringContaining('Living room'),
    );
  });

  it('draws the openings of the visible walls on the fallback diagram', async () => {
    support.webGl = false;
    elements.data = makeElementCatalog();
    await act(async () => {
      renderPreview(makeDraftRoom({ lengthM: 4, widthM: 3.5, heightM: 2.7 }));
    });

    const marks = [...document.querySelectorAll('svg [data-opening]')];
    expect(
      marks.map((mark) => [
        mark.getAttribute('data-opening'),
        mark.getAttribute('data-wall'),
      ]),
    ).toEqual(
      makeBedroomLayout().openings.map(({ kind, wall }) => [kind, wall]),
    );
    expect(document.querySelector('svg [data-skirting]')).toBeInTheDocument();
  });

  it('explains the fallback and lists the surfaces for screen readers when WebGL is unsupported', async () => {
    support.webGl = false;
    await act(async () => {
      renderPreview();
    });

    expect(
      screen.getByText(en.RoomPreview.fallback.unsupported, { selector: 'p' }),
    ).toBeVisible();
    expect(screen.getByText('Floor: not chosen')).toBeInTheDocument();
    expect(screen.getByText('Walls: not chosen')).toBeInTheDocument();
    expect(screen.getByText('Ceiling: not chosen')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: en.RoomPreview.enable }),
    ).not.toBeInTheDocument();
  });

  it('says a surface left out of the work is not included in the estimate', async () => {
    support.webGl = false;
    await act(async () => {
      renderPreview(
        makeDraftRoom({
          selections: {
            [categoryIds.floor]: {
              productId: productIds.tile,
              disabled: true,
              source: 'manual',
            },
          },
        }),
      );
    });

    expect(
      screen.getByText(`Floor: ${en.RoomPreview.surface.excluded}`),
    ).toBeInTheDocument();
    expect(screen.getByText('Walls: not chosen')).toBeInTheDocument();
  });

  it('localises the excluded surface text', async () => {
    support.webGl = false;
    await act(async () => {
      renderPreview(
        makeDraftRoom({
          selections: {
            [categoryIds.floor]: {
              productId: productIds.tile,
              disabled: true,
              source: 'manual',
            },
          },
        }),
        'uk',
      );
    });

    expect(
      screen.getByText(`Підлога: ${uk.RoomPreview.surface.excluded}`),
    ).toBeInTheDocument();
  });

  it('shows the manual fallback without mounting the canvas when 3D is off', async () => {
    usePreferences.setState({ scene3d: false });
    await act(async () => {
      renderPreview();
    });

    expect(screen.queryByTestId('canvas')).not.toBeInTheDocument();
    expect(screen.getByRole('img')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps the surfaces for screen readers only in the manual fallback', async () => {
    usePreferences.setState({ scene3d: false });
    await act(async () => {
      renderPreview();
    });

    const floor = screen.getByText('Floor: not chosen');
    expect(floor).toBeInTheDocument();
    expect(floor.closest('ul')?.parentElement?.className).toMatch(/root/);
  });

  it('turns 3D back on from the manual fallback', async () => {
    usePreferences.setState({ scene3d: false });
    await act(async () => {
      renderPreview();
    });

    fireEvent.click(
      screen.getByRole('button', { name: en.RoomPreview.enable }),
    );

    await waitFor(() =>
      expect(screen.getByTestId('canvas')).toBeInTheDocument(),
    );
    expect(usePreferences.getState().scene3d).toBe(true);
    expect(screen.queryByRole('status', { name: '' })).not.toBeInTheDocument();
  });

  it('puts the 3D toggle in the same row as the toolbar buttons', async () => {
    await act(async () => {
      renderPreview();
    });
    setStatus('ready');

    const reset = screen.getByRole('button', { name: en.RoomPreview.reset });
    const disable = screen.getByRole('button', {
      name: en.RoomPreview.disable,
    });
    expect(disable.parentElement).toBe(reset.parentElement);
  });

  it('turns 3D off from the 3D view and remembers it', async () => {
    await act(async () => {
      renderPreview();
    });
    setStatus('ready');

    fireEvent.click(
      screen.getByRole('button', { name: en.RoomPreview.disable }),
    );

    expect(usePreferences.getState().scene3d).toBe(false);
    expect(screen.queryByTestId('canvas')).not.toBeInTheDocument();
    expect(screen.queryByRole('status', { name: '' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: en.RoomPreview.enable }),
    ).toBeVisible();
  });

  it('moves focus to the enable button after turning 3D off', async () => {
    await act(async () => {
      renderPreview();
    });
    setStatus('ready');

    fireEvent.click(
      screen.getByRole('button', { name: en.RoomPreview.disable }),
    );

    expect(
      screen.getByRole('button', { name: en.RoomPreview.enable }),
    ).toHaveFocus();
  });

  it('moves focus to the disable button after turning 3D on', async () => {
    usePreferences.setState({ scene3d: false });
    await act(async () => {
      renderPreview();
    });

    fireEvent.click(
      screen.getByRole('button', { name: en.RoomPreview.enable }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: en.RoomPreview.disable }),
      ).toHaveFocus(),
    );
  });

  it('does not take focus on the first render', async () => {
    usePreferences.setState({ scene3d: false });
    await act(async () => {
      renderPreview();
    });

    expect(
      screen.getByRole('button', { name: en.RoomPreview.enable }),
    ).not.toHaveFocus();
  });

  it('keeps the preference when the canvas reports lost', async () => {
    await act(async () => {
      renderPreview();
    });

    setStatus('lost');

    expect(
      screen.getByText(en.RoomPreview.fallback.lost, { selector: 'p' }),
    ).toBeVisible();
    expect(usePreferences.getState().scene3d).toBe(true);
    expect(
      screen.queryByRole('button', { name: en.RoomPreview.enable }),
    ).not.toBeInTheDocument();
  });

  it('offers a retry in the lost fallback that remounts the canvas', async () => {
    await act(async () => {
      renderPreview();
    });
    expect(lifecycle.mounts).toBe(1);
    setStatus('lost');

    fireEvent.click(screen.getByRole('button', { name: en.RoomPreview.retry }));

    expect(screen.getByTestId('canvas')).toBeInTheDocument();
    expect(
      screen.queryByText(en.RoomPreview.fallback.lost, { selector: 'p' }),
    ).toBeNull();
    expect(lifecycle.mounts).toBe(2);
    expect(
      screen.getByRole('status', { name: en.RoomPreview.loading }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: en.RoomPreview.disable }),
    ).toHaveFocus();
  });

  it('localises the retry button', async () => {
    await act(async () => {
      renderPreview(first, 'uk');
    });
    setStatus('lost');

    expect(
      screen.getByRole('button', { name: uk.RoomPreview.retry }),
    ).toBeVisible();
  });

  it('offers no retry when WebGL is unsupported or the renderer failed', async () => {
    await act(async () => {
      renderPreview();
    });
    setStatus('error');

    expect(
      screen.getByText(en.RoomPreview.fallback.unsupported, { selector: 'p' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: en.RoomPreview.retry }),
    ).not.toBeInTheDocument();
  });

  it('tries 3D again when the room changes after the view was lost', async () => {
    let view!: ReturnType<typeof renderPreview>;
    await act(async () => {
      view = renderPreview();
    });
    setStatus('lost');
    expect(screen.queryByTestId('canvas')).not.toBeInTheDocument();

    await act(async () => {
      view.rerender(<RoomPreview room={second} name="Living room" />);
    });

    expect(screen.getByTestId('canvas')).toBeInTheDocument();
    expect(
      screen.queryByText(en.RoomPreview.fallback.lost, { selector: 'p' }),
    ).toBeNull();
  });

  it('keeps a ready scene when the room changes', async () => {
    let view!: ReturnType<typeof renderPreview>;
    await act(async () => {
      view = renderPreview();
    });
    setStatus('ready');

    await act(async () => {
      view.rerender(<RoomPreview room={second} name="Living room" />);
    });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('announces the fallback reason through a live region mounted before it', async () => {
    const { container } = await act(async () => renderPreview());
    const region = container.querySelector('[aria-live="polite"]');
    expect(region?.textContent).toBe('');

    setStatus('lost');

    expect(container.querySelector('[aria-live="polite"]')).toBe(region);
    expect(region?.textContent).toBe(en.RoomPreview.fallback.lost);
  });

  it('moves focus to retry when the view is lost while focus is inside it', async () => {
    await act(async () => {
      renderPreview();
    });
    setStatus('ready');
    screen.getByRole('button', { name: en.RoomPreview.disable }).focus();

    setStatus('lost');

    expect(
      screen.getByRole('button', { name: en.RoomPreview.retry }),
    ).toHaveFocus();
  });

  it('moves focus to the fallback when 3D becomes unsupported while focus is inside it', async () => {
    await act(async () => {
      renderPreview();
    });
    screen.getByRole('button', { name: en.RoomPreview.disable }).focus();

    setStatus('error');

    expect(
      screen.getByText(en.RoomPreview.fallback.unsupported, { selector: 'p' })
        .parentElement,
    ).toHaveFocus();
  });

  it('leaves focus alone when the view is lost while focus is elsewhere', async () => {
    await act(async () => {
      renderPreview();
    });
    setStatus('ready');
    screen.getByRole('button', { name: en.RoomPreview.disable }).blur();

    setStatus('lost');

    expect(
      screen.getByRole('button', { name: en.RoomPreview.retry }),
    ).not.toHaveFocus();
  });

  it('shows the skeleton again when 3D is switched off and on from outside', async () => {
    await act(async () => {
      renderPreview();
    });
    setStatus('ready');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    act(() => usePreferences.setState({ scene3d: false }));
    act(() => usePreferences.setState({ scene3d: true }));

    expect(
      screen.getByRole('status', { name: en.RoomPreview.loading }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: en.RoomPreview.reset }),
    ).toBeDisabled();
    setStatus('ready');
    expect(
      screen.getByRole('button', { name: en.RoomPreview.reset }),
    ).toBeEnabled();
  });

  it('localises the fallback texts', async () => {
    support.webGl = false;
    await act(async () => {
      renderPreview(first, 'uk');
    });

    expect(
      screen.getByText(uk.RoomPreview.fallback.unsupported, { selector: 'p' }),
    ).toBeVisible();
    expect(screen.getByText('Підлога: не обрано')).toBeInTheDocument();
  });

  it.each(['error', 'lost'] as const)(
    'falls back to the 2D room when the canvas reports %s',
    async (status) => {
      await act(async () => {
        renderPreview();
      });
      expect(screen.getByTestId('canvas')).toBeInTheDocument();

      setStatus(status);

      expect(screen.queryByTestId('canvas')).not.toBeInTheDocument();
      expect(screen.getByRole('img')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: en.RoomPreview.top }),
      ).not.toBeInTheDocument();
    },
  );

  describe('expanding over the side panels', () => {
    async function renderReady() {
      let view!: ReturnType<typeof renderPreview>;
      await act(async () => {
        view = renderPreview();
      });
      setStatus('ready');
      return view;
    }

    it('has an expand button on a phone', async () => {
      setViewport(390);
      await renderReady();

      expect(
        screen.getByRole('button', { name: en.RoomPreview.expand }),
      ).toBeInTheDocument();
    });

    it('fills the whole viewport on a phone and locks page scroll', async () => {
      setViewport(390);
      window.innerHeight = 800;
      await renderReady();
      const button = screen.getByRole('button', {
        name: en.RoomPreview.expand,
      });
      button.focus();

      fireEvent.click(button);

      const style = previewRoot().style;
      expect(style.getPropertyValue('--expand-left')).toBe('0px');
      expect(style.getPropertyValue('--expand-top')).toBe('0px');
      expect(style.getPropertyValue('--expand-width')).toBe('390px');
      expect(style.getPropertyValue('--expand-height')).toBe('800px');
      expect(document.body.style.overflow).toBe('hidden');

      fireEvent.click(button);
      fireEvent.transitionEnd(previewRoot());

      expect(document.body.style.overflow).toBe('');
      expect(previewRoot()).toHaveAttribute('data-mode', 'idle');
      expect(button).toHaveFocus();
    });

    it('collapses on Escape on a phone without remounting the canvas', async () => {
      setViewport(390);
      await renderReady();
      const button = screen.getByRole('button', {
        name: en.RoomPreview.expand,
      });
      button.focus();

      fireEvent.click(button);
      fireEvent.keyDown(document, { key: 'Escape' });
      fireEvent.transitionEnd(previewRoot());

      expect(previewRoot()).toHaveAttribute('data-mode', 'idle');
      expect(button).toHaveFocus();
      expect(lifecycle.mounts).toBe(1);
      expect(lifecycle.unmounts).toBe(0);
    });

    it('makes the rest of the page inert while expanded on a phone', async () => {
      setViewport(390);
      await renderReady();
      const header = document.createElement('header');
      document.body.prepend(header);

      fireEvent.click(
        screen.getByRole('button', { name: en.RoomPreview.expand }),
      );

      expect(header).toHaveAttribute('inert');

      fireEvent.keyDown(document, { key: 'Escape' });
      fireEvent.transitionEnd(previewRoot());

      expect(header).not.toHaveAttribute('inert');
      header.remove();
    });

    it('covers the page on a desktop without a step layout', async () => {
      setViewport(1280);
      await renderReady();
      const header = document.createElement('header');
      document.body.prepend(header);

      fireEvent.click(
        screen.getByRole('button', { name: en.RoomPreview.expand }),
      );

      expect(header).toHaveAttribute('inert');
      expect(document.body.style.overflow).toBe('hidden');

      fireEvent.keyDown(document, { key: 'Escape' });
      fireEvent.transitionEnd(previewRoot());

      expect(header).not.toHaveAttribute('inert');
      expect(document.body.style.overflow).toBe('');
      header.remove();
    });

    it('has an expand button from tablet width', async () => {
      setViewport(1024);
      await renderReady();

      expect(
        screen.getByRole('button', { name: en.RoomPreview.expand }),
      ).toBeInTheDocument();
      expect(previewRoot()).toHaveAttribute('data-expanded', 'false');
    });

    it('expands on click and returns after the transition ends', async () => {
      setViewport(1024);
      await renderReady();
      const button = screen.getByRole('button', {
        name: en.RoomPreview.expand,
      });
      button.focus();

      fireEvent.click(button);

      expect(previewRoot()).toHaveAttribute('data-expanded', 'true');
      expect(previewRoot()).toHaveAttribute('data-mode', 'open');
      expect(button).toHaveAccessibleName(en.RoomPreview.collapse);

      fireEvent.click(button);

      expect(previewRoot()).toHaveAttribute('data-expanded', 'false');
      expect(previewRoot()).toHaveAttribute('data-mode', 'leave');
      expect(button).toHaveAccessibleName(en.RoomPreview.expand);

      fireEvent.transitionEnd(previewRoot());

      expect(previewRoot()).toHaveAttribute('data-mode', 'idle');
      expect(button).toHaveFocus();
    });

    it('collapses on Escape', async () => {
      setViewport(1024);
      await renderReady();
      const button = screen.getByRole('button', {
        name: en.RoomPreview.expand,
      });
      button.focus();
      fireEvent.click(button);

      fireEvent.keyDown(document, { key: 'Escape' });
      fireEvent.transitionEnd(previewRoot());

      expect(previewRoot()).toHaveAttribute('data-mode', 'idle');
      expect(button).toHaveAccessibleName(en.RoomPreview.expand);
      expect(button).toHaveFocus();
    });

    it('switches instantly with reduced motion', async () => {
      setViewport(1024);
      reduceMotion();
      await renderReady();
      const button = screen.getByRole('button', {
        name: en.RoomPreview.expand,
      });

      fireEvent.click(button);

      expect(previewRoot()).toHaveAttribute('data-mode', 'open');

      fireEvent.click(button);

      expect(previewRoot()).toHaveAttribute('data-mode', 'idle');
    });

    it('collapses instantly when the viewport drops below tablet width', async () => {
      setViewport(1024);
      const view = await renderReady();
      fireEvent.click(
        screen.getByRole('button', { name: en.RoomPreview.expand }),
      );
      expect(previewRoot()).toHaveAttribute('data-mode', 'open');

      act(() => setViewport(600));
      await act(async () => {
        view.rerender(<RoomPreview room={first} name="Living room" />);
      });

      expect(previewRoot()).toHaveAttribute('data-mode', 'idle');
      expect(
        screen.queryByRole('button', { name: en.RoomPreview.collapse }),
      ).not.toBeInTheDocument();
    });

    it('collapses instantly when the viewport grows to tablet width', async () => {
      setViewport(600);
      const view = await renderReady();
      fireEvent.click(
        screen.getByRole('button', { name: en.RoomPreview.expand }),
      );
      expect(previewRoot()).toHaveAttribute('data-mode', 'open');
      expect(document.body.style.overflow).toBe('hidden');

      act(() => setViewport(1024));
      await act(async () => {
        view.rerender(<RoomPreview room={first} name="Living room" />);
      });

      expect(previewRoot()).toHaveAttribute('data-mode', 'idle');
      expect(document.body.style.overflow).toBe('');
    });
  });

  describe('expanding the fallback', () => {
    it('puts the expand button and the enable button in one row', async () => {
      usePreferences.setState({ scene3d: false });
      setViewport(1024);
      await act(async () => {
        renderPreview();
      });

      const expand = screen.getByRole('button', {
        name: en.RoomPreview.expand,
      });
      const enable = screen.getByRole('button', {
        name: en.RoomPreview.enable,
      });
      expect(expand.parentElement).toBe(enable.parentElement);
    });

    it('puts the expand button and retry in one row when the view is lost', async () => {
      setViewport(1024);
      await act(async () => {
        renderPreview();
      });
      setStatus('lost');

      const expand = screen.getByRole('button', {
        name: en.RoomPreview.expand,
      });
      const retry = screen.getByRole('button', { name: en.RoomPreview.retry });
      expect(expand.parentElement).toBe(retry.parentElement);
    });

    it('expands and collapses the scheme', async () => {
      usePreferences.setState({ scene3d: false });
      setViewport(1024);
      await act(async () => {
        renderPreview();
      });
      const button = screen.getByRole('button', {
        name: en.RoomPreview.expand,
      });
      button.focus();

      fireEvent.click(button);

      expect(previewRoot()).toHaveAttribute('data-mode', 'open');
      expect(button).toHaveAccessibleName(en.RoomPreview.collapse);
      expect(screen.getByRole('img')).toBeInTheDocument();

      fireEvent.keyDown(document, { key: 'Escape' });
      fireEvent.transitionEnd(previewRoot());

      expect(previewRoot()).toHaveAttribute('data-mode', 'idle');
      expect(button).toHaveAccessibleName(en.RoomPreview.expand);
      expect(button).toHaveFocus();
    });

    it('expands the scheme when WebGL is unsupported', async () => {
      support.webGl = false;
      setViewport(390);
      await act(async () => {
        renderPreview();
      });

      fireEvent.click(
        screen.getByRole('button', { name: en.RoomPreview.expand }),
      );

      expect(previewRoot()).toHaveAttribute('data-expanded', 'true');
    });

    it('keeps the view expanded when 3D falls back', async () => {
      setViewport(1024);
      await act(async () => {
        renderPreview();
      });
      setStatus('ready');
      fireEvent.click(
        screen.getByRole('button', { name: en.RoomPreview.expand }),
      );
      expect(previewRoot()).toHaveAttribute('data-mode', 'open');

      setStatus('lost');

      expect(previewRoot()).toHaveAttribute('data-mode', 'open');
      expect(
        screen.getByRole('button', { name: en.RoomPreview.collapse }),
      ).toBeInTheDocument();
    });
  });

  describe('accessibility', () => {
    const withFloor = (clientId?: string) =>
      makeDraftRoom({
        ...(clientId ? { clientId } : {}),
        selections: {
          [categoryIds.floor]: {
            productId: productIds.tile,
            disabled: false,
            source: 'manual',
          },
        },
      });

    it.each(['en', 'uk'] as const)(
      'passes formatted dimension labels to the canvas in %s',
      async (locale) => {
        await act(async () => {
          renderPreview(first, locale);
        });

        expect(canvas.props?.dimensionLabels).toEqual({
          length: dimension(first.lengthM as number, locale),
          width: dimension(first.widthM as number, locale),
          height: dimension(first.heightM as number, locale),
        });
      },
    );

    it.each([
      ['en', en],
      ['uk', uk],
    ] as const)(
      'describes the group with name, sizes, area and all surfaces in %s',
      async (locale, messages) => {
        await act(async () => {
          renderPreview(first, locale);
        });

        const id = canvas.props?.describedBy as string;
        const text = document.getElementById(id)?.textContent ?? '';
        const lengthM = first.lengthM as number;
        const widthM = first.widthM as number;
        const none = messages.RoomPreview.surface.none;
        expect(text).toContain('Living room');
        expect(text).toContain(dimension(lengthM, locale));
        expect(text).toContain(dimension(widthM, locale));
        expect(text).toContain(area(lengthM * widthM, locale));
        for (const key of ['floor', 'walls', 'ceiling'] as const) {
          expect(text).toContain(
            messages.RoomPreview.surface[key].replace('{material}', none),
          );
        }
        expect(canvas.props?.roleDescription).toBe(
          messages.RoomPreview.roleDescription,
        );
      },
    );

    it('lists the surfaces without the scene', async () => {
      support.webGl = false;
      await act(async () => {
        renderPreview(withFloor());
      });

      await waitFor(() =>
        expect(
          screen.getByText('Floor: Stone Grey Porcelain Tile'),
        ).toBeInTheDocument(),
      );
      expect(screen.getByText('Walls: not chosen')).toBeInTheDocument();
      expect(screen.getByText('Ceiling: not chosen')).toBeInTheDocument();
    });

    it.each([
      ['en', en],
      ['uk', uk],
    ] as const)(
      'announces only the changed surface in %s and leaves focus alone',
      async (locale, messages) => {
        let view!: ReturnType<typeof renderPreview>;
        await act(async () => {
          view = renderPreview(first, locale);
        });
        const region = view.container.querySelector('[aria-live="polite"]');
        const button = screen.getByRole('button', {
          name: messages.RoomPreview.disable,
        });
        button.focus();
        expect(region?.textContent).toBe('');

        await act(async () => {
          view.rerender(
            <RoomPreview room={withFloor('room-a')} name="Living room" />,
          );
        });

        await waitFor(() =>
          expect(region?.textContent).toBe(
            messages.RoomPreview.surface.floor.replace(
              '{material}',
              'Stone Grey Porcelain Tile',
            ),
          ),
        );
        expect(view.container.querySelector('[aria-live="polite"]')).toBe(
          region,
        );
        expect(button).toHaveFocus();
      },
    );

    it('does not announce when another room is shown', async () => {
      let view!: ReturnType<typeof renderPreview>;
      await act(async () => {
        view = renderPreview();
      });
      const region = view.container.querySelector('[aria-live="polite"]');

      await act(async () => {
        view.rerender(
          <RoomPreview room={withFloor('room-b')} name="Living room" />,
        );
      });

      expect(region?.textContent).toBe('');
    });

    it('passes reduced motion to the canvas', async () => {
      setViewport(1024);
      reduceMotion();
      await act(async () => {
        renderPreview();
      });

      expect(canvas.props?.reducedMotion).toBe(true);
    });

    it('shows a keyboard hint on a focusable button', async () => {
      await act(async () => {
        renderPreview();
      });

      const keys = screen.getByRole('button', { name: en.RoomPreview.keys });
      act(() => keys.focus());

      expect(screen.getByRole('tooltip')).toHaveTextContent(
        en.RoomPreview.keysHint,
      );
      expect(keys).toHaveAccessibleDescription(en.RoomPreview.keysHint);
    });

    it('has no blocking axe violations in 3D mode', async () => {
      let view!: ReturnType<typeof renderPreview>;
      await act(async () => {
        view = renderPreview();
      });

      expect(await blockingViolations(view.container)).toEqual([]);
    });

    it('has no blocking axe violations in the fallback', async () => {
      support.webGl = false;
      let view!: ReturnType<typeof renderPreview>;
      await act(async () => {
        view = renderPreview();
      });

      expect(await blockingViolations(view.container)).toEqual([]);
    });
  });
});
