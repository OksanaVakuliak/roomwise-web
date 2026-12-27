import { MAX_ROOM_ELEMENTS } from '@roomwise/calc-engine';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { createTranslator, type Locale } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultDraft, type DraftRoom } from '@/lib/draft/schema';
import { elementsOfKind } from '@/lib/elements/edit';
import { installMemoryStorage } from '@/lib/theme/test-utils';
import { resetWarmup, useWarmup } from '@/lib/warmup/warmup';
import { useDraft } from '@/stores/draft';
import { axe } from '@/test/axe';
import { makeDraftRoom } from '@/test/fixtures/draft';
import { elementTypeIds, makeElementCatalog } from '@/test/fixtures/elements';
import {
  createTestQueryClient,
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import { RoomElements } from './RoomElements';

const catalogs = { en, uk };
const catalog = makeElementCatalog();

function translator(locale: Locale = 'en') {
  return createTranslator({
    locale,
    messages: catalogs[locale],
    namespace: 'RoomElements',
  });
}

const nameOf = (kind: keyof typeof elementTypeIds, locale: Locale = 'en') =>
  catalog.types.find((type) => type.kind === kind)?.name[locale] ?? '';

function Harness() {
  const room = useDraft((state) => state.rooms[0]);
  return room ? <RoomElements room={room} /> : null;
}

const living = (overrides: Partial<DraftRoom> = {}) =>
  makeDraftRoom({
    roomTypeCode: 'LIVING_ROOM',
    lengthM: 5,
    widthM: 4,
    heightM: 2.7,
    ...overrides,
  });

async function renderElements({
  room = living(),
  locale = 'en' as Locale,
  seed = true,
} = {}) {
  useDraft.setState({ rooms: [room] });
  const queryClient = createTestQueryClient();
  if (seed) {
    queryClient.setQueryData(['elements'], { catalog, etag: null });
  }
  let result!: ReturnType<typeof renderWithProviders>;
  await act(async () => {
    result = renderWithProviders(<Harness />, { locale, queryClient });
  });
  return result;
}

const stored = () => useDraft.getState().rooms[0];
const countOf = (kind: keyof typeof elementTypeIds) =>
  elementsOfKind(stored(), kind, catalog).length;

const increase = (kind: keyof typeof elementTypeIds) =>
  screen.getByRole('button', {
    name: translator()('increase', { name: nameOf(kind) }),
  });
const decrease = (kind: keyof typeof elementTypeIds) =>
  screen.getByRole('button', {
    name: translator()('decrease', { name: nameOf(kind) }),
  });
const counter = (kind: keyof typeof elementTypeIds) =>
  screen.queryByRole('group', { name: nameOf(kind) });
const finish = (kind: keyof typeof elementTypeIds) =>
  screen.getByRole('switch', { name: nameOf(kind) });
const addSelect = () =>
  screen.getByRole('combobox', { name: translator()('add') });
const resetButton = () =>
  screen.getByRole('button', { name: translator()('reset') });

const click = (element: HTMLElement) =>
  act(async () => {
    fireEvent.click(element);
  });
const addButton = () =>
  screen.getByRole('button', { name: translator()('addConfirm') });
const pick = (kind: keyof typeof elementTypeIds) =>
  act(async () => {
    fireEvent.change(addSelect(), { target: { value: kind } });
  });
const choose = async (kind: keyof typeof elementTypeIds) => {
  await pick(kind);
  await click(addButton());
};

describe('RoomElements', () => {
  beforeEach(() => {
    installMemoryStorage();
    resetWarmup();
    useDraft.setState({ ...createDefaultDraft(), revision: 0 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows door and window counters and the finishes of the catalog', async () => {
    await renderElements();

    expect(counter('DOOR_INTERIOR')).toHaveTextContent('1');
    expect(counter('WINDOW')).toHaveTextContent('1');
    expect(counter('ARCH')).not.toBeInTheDocument();
    expect(
      screen.getAllByRole('switch').map((item) => item.ariaChecked),
    ).toEqual(['true', 'true', 'true', 'true']);
  });

  it('changes a counter in the store', async () => {
    await renderElements();

    await click(increase('WINDOW'));

    expect(countOf('WINDOW')).toBe(2);
    expect(stored().elements).not.toBeNull();
    expect(counter('WINDOW')).toHaveTextContent('2');
  });

  it('turns the ceiling skirting off', async () => {
    await renderElements();

    await click(finish('SKIRTING_CEILING'));

    expect(countOf('SKIRTING_CEILING')).toBe(0);
    expect(finish('SKIRTING_CEILING')).not.toBeChecked();
  });

  it('adds a balcony block and returns the select to the placeholder', async () => {
    await renderElements();

    await choose('BALCONY_BLOCK');

    expect(countOf('BALCONY_BLOCK')).toBe(1);
    expect(counter('BALCONY_BLOCK')).toHaveTextContent('1');
    expect(addSelect()).toHaveValue('');
    expect(
      screen.queryByRole('option', { name: nameOf('BALCONY_BLOCK') }),
    ).not.toBeInTheDocument();
  });

  it('adds nothing until the choice is confirmed', async () => {
    await renderElements();
    expect(addButton()).toHaveAttribute('aria-disabled', 'true');
    await click(addButton());

    await pick('DOOR_ENTRANCE');
    await pick('BALCONY_BLOCK');

    expect(stored().elements).toBeNull();
    expect(addSelect()).toHaveValue('BALCONY_BLOCK');
    expect(addButton()).not.toHaveAttribute('aria-disabled');
  });

  it('forgets the choice once it is added', async () => {
    await renderElements();
    await choose('ARCH');

    await click(decrease('ARCH'));

    expect(addSelect()).toHaveValue('');
    expect(countOf('ARCH')).toBe(0);
  });

  it('moves focus to the select when a row disappears', async () => {
    await renderElements();
    await choose('ARCH');

    decrease('ARCH').focus();
    await click(decrease('ARCH'));

    expect(counter('ARCH')).not.toBeInTheDocument();
    expect(addSelect()).toHaveFocus();
  });

  it('keeps the door row and its focus at zero', async () => {
    await renderElements();

    decrease('DOOR_INTERIOR').focus();
    await click(decrease('DOOR_INTERIOR'));

    expect(counter('DOOR_INTERIOR')).toHaveTextContent('0');
    expect(decrease('DOOR_INTERIOR')).toHaveFocus();
  });

  it('hides the select when nothing is left and keeps focus on the new row', async () => {
    await renderElements();
    await choose('DOOR_ENTRANCE');
    await choose('DOOR_SLIDING');
    await choose('ARCH');
    await pick('BALCONY_BLOCK');
    addButton().focus();

    await click(addButton());

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(increase('BALCONY_BLOCK')).toHaveFocus();
  });

  it('explains a refused counter without touching the store', async () => {
    await renderElements({ room: living({ lengthM: 0.7, widthM: 0.7 }) });

    await click(increase('DOOR_INTERIOR'));

    expect(stored().elements).toBeNull();
    expect(counter('DOOR_INTERIOR')).toHaveTextContent(
      translator()('refusal.NO_SPACE'),
    );
  });

  it('drops the refusal once the room changes, for good', async () => {
    await renderElements({ room: living({ lengthM: 0.7, widthM: 0.7 }) });
    await click(increase('DOOR_INTERIOR'));
    const text = translator()('refusal.NO_SPACE');

    await act(async () => {
      useDraft.getState().updateRoom(stored().clientId, { lengthM: 0.75 });
    });
    expect(screen.queryByText(text)).not.toBeInTheDocument();

    await act(async () => {
      useDraft.getState().updateRoom(stored().clientId, { lengthM: 0.7 });
    });
    expect(screen.queryByText(text)).not.toBeInTheDocument();
  });

  it('announces a refused addition and clears it after a success', async () => {
    await renderElements({ room: living({ heightM: 1.8 }) });
    const text = translator()('refusal.TOO_LOW');

    await choose('ARCH');

    expect(screen.getByText(text).closest('[role="status"]')).not.toBeNull();
    expect(stored().elements).toBeNull();
    expect(addSelect()).toHaveValue('ARCH');

    await click(finish('CASING'));
    expect(screen.queryByText(text)).not.toBeInTheDocument();
  });

  it('drops the refusal when another element is picked', async () => {
    await renderElements({ room: living({ heightM: 1.8 }) });
    const text = translator()('refusal.TOO_LOW');
    await choose('ARCH');
    expect(screen.getByText(text)).toBeInTheDocument();

    await pick('BALCONY_BLOCK');

    expect(screen.queryByText(text)).not.toBeInTheDocument();
  });

  it('shows the element limit next to the finishes', async () => {
    const elements = Array.from({ length: MAX_ROOM_ELEMENTS }, (_, index) => ({
      clientId: `added:DOOR_INTERIOR:${index + 1}`,
      typeId: elementTypeIds.DOOR_INTERIOR,
      origin: 'ADDED' as const,
    }));
    await renderElements({ room: living({ elements }) });

    await click(finish('CASING'));

    expect(
      screen
        .getByText(translator()('refusal.LIMIT', { max: MAX_ROOM_ELEMENTS }))
        .closest('[role="status"]'),
    ).not.toBeNull();
    expect(stored().elements).toHaveLength(MAX_ROOM_ELEMENTS);
  });

  it('resets to the default set and keeps focus on the button', async () => {
    await renderElements();
    expect(resetButton()).toHaveAttribute('aria-disabled', 'true');
    await choose('ARCH');
    expect(resetButton()).not.toHaveAttribute('aria-disabled');

    resetButton().focus();
    await click(resetButton());

    expect(stored().elements).toBeNull();
    expect(counter('ARCH')).not.toBeInTheDocument();
    expect(resetButton()).toHaveFocus();
    expect(resetButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows a busy state while the catalog is loading', async () => {
    await renderElements({ seed: false });

    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('offers a retry when the catalog fails', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    useWarmup.setState({ server: 'ready' });
    await renderElements({ seed: false });
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());

    await click(screen.getByRole('button', { name: en.SystemStates.retry }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('opens the arranging window and returns focus to its button', async () => {
    await renderElements();
    const arrange = screen.getByRole('button', {
      name: translator()('arrange'),
    });
    arrange.focus();

    await click(arrange);
    expect(
      screen.getByRole('dialog', { name: en.OpeningsEditor.title }),
    ).toBeInTheDocument();

    await click(screen.getByRole('button', { name: en.OpeningsEditor.close }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(arrange).toHaveFocus();
  });

  it('explains why arranging is unavailable without dimensions', async () => {
    await renderElements({ room: living({ lengthM: null }) });
    const arrange = screen.getByRole('button', {
      name: translator()('arrange'),
    });

    await click(arrange);

    expect(arrange).toHaveAttribute('aria-disabled', 'true');
    expect(arrange).toHaveAccessibleDescription(
      translator()('refusal.NO_SIZE'),
    );
    expect(screen.getByText(translator()('refusal.NO_SIZE'))).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each(forEachLocale)(
    'has no accessibility violations in %s',
    async (locale) => {
      const { container } = await renderElements({ locale });

      expect(
        screen.getByRole('group', {
          name: translator(locale)('openings'),
        }),
      ).toBeInTheDocument();
      expect(await axe(container)).toHaveNoViolations();
    },
  );
});
