import { act, fireEvent, screen, within } from '@testing-library/react';
import { createTranslator, type Locale } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultDraft, type DraftRoom } from '@/lib/draft/schema';
import { roomLayout } from '@/lib/elements/room-layout';
import { installMemoryStorage } from '@/lib/theme/test-utils';
import { resetWarmup } from '@/lib/warmup/warmup';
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
import { OpeningsEditor } from './OpeningsEditor';

const catalogs = { en, uk };
const catalog = makeElementCatalog();
const DOOR = 'default:DOOR_INTERIOR:1';
const WINDOW = 'default:WINDOW:1';

const translator = (locale: Locale = 'en') =>
  createTranslator({
    locale,
    messages: catalogs[locale],
    namespace: 'OpeningsEditor',
  });
const t = translator();

const nameOf = (kind: keyof typeof elementTypeIds, locale: Locale = 'en') =>
  catalog.types.find((type) => type.kind === kind)?.name[locale] ?? '';

const living = (overrides: Partial<DraftRoom> = {}) =>
  makeDraftRoom({
    roomTypeCode: 'LIVING_ROOM',
    lengthM: 5,
    widthM: 4,
    heightM: 2.7,
    ...overrides,
  });

const stranded = () =>
  living({
    widthM: 1,
    elements: [
      {
        clientId: DOOR,
        typeId: elementTypeIds.DOOR_INTERIOR,
        origin: 'DEFAULT',
      },
      {
        clientId: WINDOW,
        typeId: elementTypeIds.WINDOW,
        origin: 'DEFAULT',
        placement: { wall: 'A', offsetMm: 0, bottomMm: 850 },
      },
    ],
  });

const onClose = vi.fn();

function Harness() {
  const room = useDraft((state) => state.rooms[0]);
  return room ? <OpeningsEditor room={room} onClose={onClose} /> : null;
}

async function renderEditor({
  room = living(),
  locale = 'en' as Locale,
  seed = true,
} = {}) {
  useDraft.setState({ rooms: [room] });
  const queryClient = createTestQueryClient();
  if (seed) {
    queryClient.setQueryData(['elements'], { catalog, etag: null });
  }
  await act(async () => {
    renderWithProviders(<Harness />, { locale, queryClient });
  });
}

const stored = () => useDraft.getState().rooms[0];
const revision = () => useDraft.getState().revision;
const element = (clientId: string) =>
  stored().elements?.find((entry) => entry.clientId === clientId);
const layout = () => roomLayout(stored(), catalog);

const label = (
  kind: 'WINDOW' | 'DOOR_INTERIOR',
  wall: string,
  distance: number,
  next: string,
  locale: Locale = 'en',
) =>
  translator(locale)('opening', {
    name: nameOf(kind, locale),
    wall,
    distance: String(distance),
    next,
  });
const windowAt = (distance: number) => label('WINDOW', 'B', distance, 'A');
const opening = (name: string) => screen.getByRole('button', { name });
const wallSelect = () =>
  screen.getByRole('combobox', { name: t('wall') }) as HTMLSelectElement;
const distanceField = () =>
  screen.getByRole('textbox', {
    name: t('distance', { next: 'A' }),
  }) as HTMLInputElement;

const click = (target: HTMLElement) =>
  act(async () => {
    fireEvent.click(target);
  });
const selectWindow = () => click(opening(windowAt(180)));
const chooseWall = (wall: string) =>
  act(async () => {
    fireEvent.change(wallSelect(), { target: { value: wall } });
  });
const type = (value: string) =>
  act(async () => {
    fireEvent.change(distanceField(), { target: { value } });
  });
const blur = () =>
  act(async () => {
    fireEvent.blur(distanceField());
  });
const enter = () =>
  act(async () => {
    fireEvent.keyDown(distanceField(), { key: 'Enter' });
  });

type SizeName = 'width' | 'height' | 'bottom';
const sizeField = (name: SizeName) =>
  screen.getByRole('textbox', { name: t(name) }) as HTMLInputElement;
const anyDistanceField = () =>
  screen.queryByRole('textbox', { name: /^From the corner/ });
const enterSize = (name: SizeName, value: string) =>
  act(async () => {
    fireEvent.change(sizeField(name), { target: { value } });
    fireEvent.keyDown(sizeField(name), { key: 'Enter' });
  });
const range = (min: string, max: string) => t('range', { min, max });
const onlyWindow = (room: Partial<DraftRoom>, widthMm = 1400) =>
  living({
    elements: [
      {
        clientId: WINDOW,
        typeId: elementTypeIds.WINDOW,
        origin: 'DEFAULT',
        placement: { wall: 'A', offsetMm: 300, bottomMm: 850 },
        size: { widthMm, heightMm: 1500 },
      },
    ],
    ...room,
  });
const skippedWindow = (reason: 'NO_SPACE' | 'TOO_LOW') =>
  screen.getByRole('button', {
    name: `${nameOf('WINDOW')} — ${en.RoomPreview.elements.reason[reason]}`,
  });

const primary = { pointerId: 1, isPrimary: true, button: 0 };
const at = (clientX: number) => ({ ...primary, clientX, clientY: 0 });
const press = (target: HTMLElement) =>
  act(async () => {
    fireEvent.pointerDown(target, at(250));
  });
const moveTo = (target: HTMLElement, clientX: number) =>
  act(async () => {
    fireEvent.pointerMove(target, at(clientX));
  });
const release = (target: HTMLElement, clientX: number) =>
  act(async () => {
    fireEvent.pointerUp(target, at(clientX));
  });
const escape = () =>
  act(async () => {
    fireEvent.keyDown(document.body, { key: 'Escape' });
  });

describe('OpeningsEditor', () => {
  beforeEach(() => {
    installMemoryStorage();
    resetWarmup();
    onClose.mockReset();
    useDraft.setState({ ...createDefaultDraft(), revision: 0 });
    HTMLElement.prototype.setPointerCapture = vi.fn();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 500, 400),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is a full dialog with the plan and a hint until something is selected', async () => {
    await renderEditor();

    const dialog = screen.getByRole('dialog', { name: t('title') });
    expect(
      within(dialog).getByRole('group', { name: t('plan') }),
    ).toBeInTheDocument();
    expect(screen.getByText(t('hint'))).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(opening(label('DOOR_INTERIOR', 'A', 10, 'D'))).toBeInTheDocument();
    expect(screen.queryByText(t('skipped'))).not.toBeInTheDocument();
  });

  it('shows the fields of the selected opening', async () => {
    await renderEditor();

    await selectWindow();

    expect(
      screen.getByRole('heading', { name: nameOf('WINDOW') }),
    ).toBeInTheDocument();
    expect(wallSelect()).toHaveValue('B');
    expect(distanceField()).toHaveValue('180');
    expect(
      screen.getByText(t('other', { next: 'C', distance: '180' })),
    ).toBeInTheDocument();
    expect(screen.queryByText(t('hint'))).not.toBeInTheDocument();
    expect(revision()).toBe(0);
  });

  it('previews a drag without writing and writes once on release', async () => {
    await renderEditor();
    const rooms = useDraft.getState().rooms;
    const target = opening(windowAt(180));

    await press(target);
    await moveTo(target, 300);
    await moveTo(target, 320);

    expect(useDraft.getState().rooms).toBe(rooms);
    expect(revision()).toBe(0);
    expect(target).toHaveAccessibleName(windowAt(250));
    expect(distanceField()).toHaveValue('250');

    await release(target, 320);

    expect(revision()).toBe(1);
    expect(element(WINDOW)?.placement).toEqual({
      wall: 'B',
      offsetMm: 2500,
      bottomMm: 850,
    });
    expect(target).toHaveAccessibleName(windowAt(250));
  });

  it('restores the opening when a drag is cancelled', async () => {
    await renderEditor();
    const target = opening(windowAt(180));

    await press(target);
    await moveTo(target, 300);
    await act(async () => {
      fireEvent.pointerCancel(target, primary);
    });

    expect(target).toHaveAccessibleName(windowAt(180));
    expect(revision()).toBe(0);
    expect(stored().elements).toBeNull();
  });

  it('writes nothing for a tap or for a drag that ends where it started', async () => {
    await renderEditor();
    const target = opening(windowAt(180));

    await press(target);
    await release(target, 250);
    await press(target);
    await moveTo(target, 300);
    await moveTo(target, 250);
    await release(target, 250);

    expect(revision()).toBe(0);
    expect(stored().elements).toBeNull();
  });

  it('keeps the window open on Escape during a drag and closes it otherwise', async () => {
    await renderEditor();
    const target = opening(windowAt(180));

    await press(target);
    await moveTo(target, 300);
    await escape();

    expect(onClose).not.toHaveBeenCalled();
    expect(target).toHaveAccessibleName(windowAt(180));
    expect(revision()).toBe(0);

    await escape();

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes with the close button', async () => {
    await renderEditor();

    await click(screen.getByRole('button', { name: t('close') }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('moves an opening to the chosen wall', async () => {
    await renderEditor();
    await selectWindow();

    await chooseWall('C');

    expect(element(WINDOW)?.placement?.wall).toBe('C');
    expect(wallSelect()).toHaveValue('C');
    expect(revision()).toBe(1);
  });

  it('refuses a wall without space and keeps the old one', async () => {
    await renderEditor({ room: living({ widthM: 1 }) });
    await selectWindow();

    await chooseWall('C');

    expect(wallSelect()).toHaveValue('B');
    expect(wallSelect()).toHaveAccessibleDescription(
      t('noSpaceOnWall', { wall: 'C' }),
    );
    expect(revision()).toBe(0);
  });

  it('applies the distance on blur, rounded to a centimetre', async () => {
    await renderEditor();
    await selectWindow();

    await type('130,4');
    expect(revision()).toBe(0);
    await blur();

    expect(element(WINDOW)?.placement?.offsetMm).toBe(1300);
    expect(distanceField()).toHaveValue('130');
    expect(revision()).toBe(1);
  });

  it('applies the distance on Enter only once', async () => {
    await renderEditor();
    await selectWindow();

    await type('100.2');
    await enter();
    await blur();

    expect(element(WINDOW)?.placement?.offsetMm).toBe(1000);
    expect(revision()).toBe(1);
  });

  it('applies a typed distance when another opening is pressed', async () => {
    await renderEditor();
    await selectWindow();
    distanceField().focus();
    await type('100');

    await press(opening(label('DOOR_INTERIOR', 'A', 10, 'D')));

    expect(element(WINDOW)?.placement?.offsetMm).toBe(1000);
    expect(revision()).toBe(1);
  });

  it('writes nothing when the distance is not changed', async () => {
    await renderEditor();
    await selectWindow();

    await blur();
    await type('180,2');
    await enter();

    expect(distanceField()).toHaveValue('180');
    expect(revision()).toBe(0);
  });

  it('explains a distance that does not fit and names the nearest one', async () => {
    await renderEditor();
    await selectWindow();
    const message = t('noSpaceHere', { distance: '30' });

    await type('5');
    await enter();
    await blur();

    expect(distanceField()).toHaveValue('5');
    expect(distanceField()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getAllByText(message)).toHaveLength(1);
    expect(revision()).toBe(0);
    expect(stored().elements).toBeNull();
  });

  it.each(['', 'abc', '-20'])('rejects the distance "%s"', async (value) => {
    await renderEditor();
    await selectWindow();

    await type(value);
    await blur();

    expect(screen.getByText(t('notANumber'))).toBeInTheDocument();
    expect(distanceField()).toHaveValue(value);
    expect(revision()).toBe(0);
  });

  it('drops the error once the opening changes', async () => {
    await renderEditor();
    await selectWindow();
    await type('abc');
    await blur();

    await chooseWall('D');

    expect(screen.queryByText(t('notANumber'))).not.toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: t('distance', { next: 'C' }) }),
    ).not.toHaveValue('abc');
  });

  it('lists a skipped opening and puts it back on a wall with space', async () => {
    await renderEditor({ room: stranded() });
    const reason = en.RoomPreview.elements.reason.NO_SPACE;
    const item = screen.getByRole('button', {
      name: `${nameOf('WINDOW')} — ${reason}`,
    });
    expect(screen.getByText(t('skipped'))).toBeInTheDocument();
    expect(item).toHaveAttribute('aria-pressed', 'false');

    await click(item);

    expect(item).toHaveAttribute('aria-pressed', 'true');
    expect(wallSelect()).toHaveValue('A');
    expect(anyDistanceField()).not.toBeInTheDocument();

    await chooseWall('C');
    expect(wallSelect()).toHaveAccessibleDescription(
      t('noSpaceOnWall', { wall: 'C' }),
    );
    expect(revision()).toBe(0);

    await chooseWall('B');

    expect(layout()?.skipped).toEqual([]);
    expect(wallSelect()).toHaveValue('B');
    expect(distanceField()).toBeInTheDocument();
    expect(screen.queryByText(t('skipped'))).not.toBeInTheDocument();
  });

  it('shows a placeholder for a skipped opening without a place', async () => {
    await renderEditor({ room: living({ heightM: 1.8 }) });
    const reason = en.RoomPreview.elements.reason.TOO_LOW;

    await click(
      screen.getByRole('button', {
        name: `${nameOf('DOOR_INTERIOR')} — ${reason}`,
      }),
    );
    expect(wallSelect()).toHaveValue('');
    await chooseWall('B');

    expect(wallSelect()).toHaveAccessibleDescription(
      en.RoomElements.refusal.TOO_LOW,
    );
    expect(revision()).toBe(0);
  });

  it('shows the size of a window with the allowed ranges', async () => {
    await renderEditor();

    await selectWindow();

    expect(sizeField('width')).toHaveValue('140');
    expect(sizeField('height')).toHaveValue('150');
    expect(sizeField('bottom')).toHaveValue('85');
    expect(sizeField('width')).toHaveAccessibleDescription(
      expect.stringContaining(range('60', '240')),
    );
    expect(sizeField('height')).toHaveAccessibleDescription(
      expect.stringContaining(range('90', '180')),
    );
    expect(sizeField('bottom')).toHaveAccessibleDescription(
      expect.stringContaining(range('0', '110')),
    );
    expect(revision()).toBe(0);
  });

  it('has no bottom field for a door', async () => {
    await renderEditor();

    await click(opening(label('DOOR_INTERIOR', 'A', 10, 'D')));

    expect(sizeField('width')).toHaveValue('80');
    expect(sizeField('height')).toHaveValue('200');
    expect(
      screen.queryByRole('textbox', { name: t('bottom') }),
    ).not.toBeInTheDocument();
  });

  it.each(['Enter', 'blur'])('applies a size once on %s', async (how) => {
    await renderEditor();
    await selectWindow();

    await act(async () => {
      fireEvent.change(sizeField('width'), { target: { value: '180,2' } });
    });
    expect(revision()).toBe(0);
    if (how === 'Enter') {
      await act(async () => {
        fireEvent.keyDown(sizeField('width'), { key: 'Enter' });
      });
    }
    await act(async () => {
      fireEvent.blur(sizeField('width'));
    });

    expect(element(WINDOW)?.size).toEqual({ widthMm: 1800, heightMm: 1500 });
    expect(sizeField('width')).toHaveValue('180');
    expect(revision()).toBe(1);
  });

  it('changes the width, height and bottom of a window in turn', async () => {
    await renderEditor();
    const door = layout()?.openings.find(({ clientId }) => clientId === DOOR);
    await selectWindow();

    await enterSize('width', '180');
    await enterSize('height', '140');
    await enterSize('bottom', '80');

    expect(element(WINDOW)?.size).toEqual({ widthMm: 1800, heightMm: 1400 });
    expect(element(WINDOW)?.placement?.bottomMm).toBe(800);
    expect(revision()).toBe(3);
    expect(
      layout()?.openings.find(({ clientId }) => clientId === DOOR),
    ).toEqual(door);
  });

  it.each([
    ['width', '300', t('outOfRange', { min: '60', max: '240' })],
    ['height', '180', t('tooHigh', { height: '175' })],
    ['bottom', '120', t('bottomTooHigh', { bottom: '110' })],
    ['width', 'abc', t('sizeNotANumber')],
  ] as const)('refuses the %s "%s"', async (name, value, message) => {
    await renderEditor();
    await selectWindow();

    await enterSize(name, value);

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(sizeField(name)).toHaveValue(value);
    expect(sizeField(name)).toHaveAttribute('aria-invalid', 'true');
    expect(revision()).toBe(0);
    expect(stored().elements).toBeNull();
  });

  it('names the widest width that fits the wall', async () => {
    await renderEditor({ room: onlyWindow({ widthM: 1.6 }, 800) });
    await click(opening(label('WINDOW', 'A', 30, 'D')));

    await enterSize('width', '120');

    expect(screen.getByText(t('widest', { width: '100' }))).toBeInTheDocument();
    expect(revision()).toBe(0);
  });

  it('says when not even the smallest width fits', async () => {
    await renderEditor({ room: stranded() });
    await click(skippedWindow('NO_SPACE'));

    await enterSize('width', '80');

    expect(screen.getByText(t('noWidth'))).toBeInTheDocument();
    expect(revision()).toBe(0);
  });

  it('says when no wall has room for an opening without a place', async () => {
    await renderEditor({ room: living({ lengthM: 1, widthM: 1 }) });
    await click(skippedWindow('NO_SPACE'));

    await enterSize('width', '80');

    expect(screen.getByText(t('noWidthAnywhere'))).toBeInTheDocument();
    expect(revision()).toBe(0);
  });

  it('stops blaming the ceiling once the height fits', async () => {
    await renderEditor({ room: onlyWindow({ widthM: 1.6, heightM: 2.3 }) });
    await click(skippedWindow('TOO_LOW'));
    await chooseWall('C');
    expect(wallSelect()).toHaveAccessibleDescription(
      en.RoomElements.refusal.TOO_LOW,
    );

    await enterSize('height', '130');

    expect(skippedWindow('NO_SPACE')).toBeInTheDocument();
    expect(wallSelect()).not.toHaveAccessibleDescription(
      en.RoomElements.refusal.TOO_LOW,
    );
  });

  it('returns a skipped window to the plan when it gets narrower', async () => {
    await renderEditor({ room: onlyWindow({ widthM: 1.6 }) });
    await click(skippedWindow('NO_SPACE'));
    expect(sizeField('width')).toHaveValue('140');
    expect(sizeField('bottom')).toHaveValue('85');

    await enterSize('width', '80');

    expect(layout()?.skipped).toEqual([]);
    expect(sizeField('width')).toHaveValue('80');
    expect(screen.queryByText(t('skipped'))).not.toBeInTheDocument();
    expect(revision()).toBe(1);
  });

  it('explains a height and a bottom that leave no room at all', async () => {
    await renderEditor({ room: onlyWindow({ heightM: 1.5 }) });
    await click(skippedWindow('TOO_LOW'));

    await enterSize('height', '100');
    await enterSize('bottom', '10');

    expect(screen.getByText(t('noHeight'))).toBeInTheDocument();
    expect(screen.getByText(t('noBottom'))).toBeInTheDocument();
    expect(revision()).toBe(0);
  });

  it('explains a height that would push another opening away', async () => {
    const other = {
      clientId: 'added:WINDOW:1',
      typeId: elementTypeIds.WINDOW,
      origin: 'ADDED' as const,
      placement: { wall: 'A' as const, offsetMm: 900, bottomMm: 850 },
      size: { widthMm: 2200, heightMm: 1200 },
    };
    const room = onlyWindow({ heightM: 2.3 }, 600);
    await renderEditor({
      room: {
        ...room,
        elements: [
          ...(room.elements ?? []).map((entry) => ({
            ...entry,
            placement: { wall: 'A' as const, offsetMm: 1300, bottomMm: 850 },
          })),
          other,
        ],
      },
    });
    await click(skippedWindow('TOO_LOW'));

    await enterSize('height', '130');

    expect(screen.getByText(t('blocked'))).toBeInTheDocument();
    expect(revision()).toBe(0);
  });

  it('drags from the place a typed width has just moved the window to', async () => {
    await renderEditor();
    const target = opening(windowAt(180));
    await click(target);
    sizeField('width').focus();
    await act(async () => {
      fireEvent.change(sizeField('width'), { target: { value: '180' } });
    });

    await press(target);
    expect(element(WINDOW)?.placement?.offsetMm).toBe(1600);
    await moveTo(target, 260);
    await release(target, 260);

    expect(element(WINDOW)?.placement?.offsetMm).toBe(1700);
  });

  it('drops a size error once another size changes', async () => {
    await renderEditor();
    await selectWindow();
    await enterSize('width', '300');

    await enterSize('height', '140');

    expect(sizeField('width')).toHaveValue('140');
    expect(sizeField('width')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('forgets the selection when the opening is removed', async () => {
    await renderEditor();
    await selectWindow();

    await act(async () => {
      useDraft.getState().setRoomElements(stored().clientId, []);
    });

    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText(t('hint'))).toBeInTheDocument();
  });

  it('leaves the other openings and the rest of the draft alone', async () => {
    await renderEditor();
    const before = stored();
    const options = useDraft.getState().options;
    const door = layout()?.openings.find(({ clientId }) => clientId === DOOR);
    await selectWindow();

    await chooseWall('D');

    expect(
      layout()?.openings.find(({ clientId }) => clientId === DOOR),
    ).toEqual(door);
    expect({ ...stored(), elements: null }).toEqual(before);
    expect(useDraft.getState().options).toBe(options);
  });

  it('explains missing dimensions instead of the plan', async () => {
    await renderEditor({ room: living({ lengthM: null }) });

    expect(
      screen.getByText(en.RoomElements.refusal.NO_SIZE),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('group', { name: t('plan') }),
    ).not.toBeInTheDocument();
  });

  it('shows a busy state without the catalog', async () => {
    await renderEditor({ seed: false });

    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(
      screen.queryByRole('group', { name: t('plan') }),
    ).not.toBeInTheDocument();
  });

  it.each(forEachLocale)(
    'names the openings and has no accessibility violations in %s',
    async (locale) => {
      await renderEditor({ locale });
      const wall = catalogs[locale].RoomPreview.walls;
      const target = opening(label('WINDOW', wall.B, 180, wall.A, locale));

      await click(target);

      expect(
        screen.getByRole('combobox', { name: translator(locale)('wall') }),
      ).toBeInTheDocument();
      for (const name of ['width', 'height', 'bottom'] as const) {
        expect(
          screen.getByRole('textbox', { name: translator(locale)(name) }),
        ).toBeInTheDocument();
      }
      expect(await axe(document.body)).toHaveNoViolations();
    },
  );
});
