import { act, fireEvent, screen } from '@testing-library/react';
import { createTranslator, type Locale } from 'next-intl';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultDraft } from '@/lib/draft/schema';
import { installMemoryStorage } from '@/lib/theme/test-utils';
import { useDraft } from '@/stores/draft';
import { axe } from '@/test/axe';
import { makeRoomTypes } from '@/test/fixtures/catalog';
import { makeDraftRoom } from '@/test/fixtures/draft';
import { makeElementCatalog } from '@/test/fixtures/elements';
import {
  createTestQueryClient,
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import { RoomEditor, type RoomEditorProps } from './RoomEditor';
import { roomFieldDomId } from './room-field';

const catalogs = { en, uk };
const noop = () => undefined;
const roomTypes = makeRoomTypes().items.map(({ code, name }) => ({
  code,
  name,
}));

function translator(locale: Locale) {
  return createTranslator({
    locale,
    messages: catalogs[locale],
    namespace: 'ObjectStep.rooms',
  });
}

async function renderEditor(
  props: Partial<RoomEditorProps> = {},
  locale: Locale = 'en',
) {
  const room = props.room ?? makeDraftRoom({ roomTypeCode: 'BEDROOM' });
  useDraft.setState({ rooms: [room] });
  let result!: ReturnType<typeof renderWithProviders>;
  await act(async () => {
    result = renderWithProviders(
      <RoomEditor
        room={room}
        rooms={[room]}
        roomTypes={roomTypes}
        onDelete={noop}
        {...props}
      />,
      { locale },
    );
  });
  return { ...result, room };
}

describe('RoomEditor', () => {
  beforeEach(() => {
    installMemoryStorage();
    useDraft.setState({ ...createDefaultDraft(), revision: 0 });
  });

  it.each(forEachLocale)(
    'shows the area of 4 × 3.5 as 14 in %s',
    async (locale) => {
      const t = translator(locale);
      await renderEditor(
        {
          room: makeDraftRoom({
            roomTypeCode: 'BEDROOM',
            lengthM: 4,
            widthM: 3.5,
            heightM: 2.7,
          }),
        },
        locale,
      );

      expect(
        screen.getByText(t('areaValue', { value: '14' })),
      ).toBeInTheDocument();
    },
  );

  it('shows a dash instead of the area until both sides are set', async () => {
    await renderEditor({
      room: makeDraftRoom({
        roomTypeCode: 'BEDROOM',
        lengthM: 4,
        widthM: null,
      }),
    });

    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('writes type, dimensions and name to the draft', async () => {
    const t = translator('en');
    const { room } = await renderEditor();

    fireEvent.change(screen.getByRole('combobox', { name: t('type') }), {
      target: { value: 'KITCHEN' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: t('length') }), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: t('name') }), {
      target: { value: ' Guest room ' },
    });

    expect(useDraft.getState().rooms[0]).toMatchObject({
      clientId: room.clientId,
      roomTypeCode: 'KITCHEN',
      lengthM: 5,
      name: 'Guest room',
    });
  });

  it('turns the heated floor off when the type no longer allows it', async () => {
    const t = translator('en');
    await renderEditor({
      room: makeDraftRoom({ roomTypeCode: 'BATHROOM', heatedFloor: true }),
    });

    fireEvent.change(screen.getByRole('combobox', { name: t('type') }), {
      target: { value: 'KITCHEN' },
    });
    expect(useDraft.getState().rooms[0]?.heatedFloor).toBe(true);
    expect(useDraft.getState().heatedFloorReset).toBe(false);

    fireEvent.change(screen.getByRole('combobox', { name: t('type') }), {
      target: { value: 'BEDROOM' },
    });
    expect(useDraft.getState().rooms[0]?.heatedFloor).toBe(false);
    expect(useDraft.getState().heatedFloorReset).toBe(true);
  });

  it('clears a dimension when the field is emptied', async () => {
    const t = translator('en');
    await renderEditor({
      room: makeDraftRoom({ roomTypeCode: 'BEDROOM', lengthM: 4 }),
    });

    fireEvent.change(screen.getByRole('textbox', { name: t('length') }), {
      target: { value: '' },
    });

    expect(useDraft.getState().rooms[0].lengthM).toBeNull();
  });

  it('accepts a comma as the decimal separator', async () => {
    const t = translator('en');
    await renderEditor();

    fireEvent.change(screen.getByRole('textbox', { name: t('length') }), {
      target: { value: '3,5' },
    });
    expect(useDraft.getState().rooms[0].lengthM).toBe(3.5);
  });

  it('keeps invalid text and clears the stored value', async () => {
    const t = translator('en');
    await renderEditor({
      room: makeDraftRoom({ roomTypeCode: 'BEDROOM', lengthM: 4 }),
    });
    const length = screen.getByRole('textbox', { name: t('length') });

    fireEvent.change(length, { target: { value: '4x' } });

    expect(length).toHaveValue('4x');
    expect(useDraft.getState().rooms[0].lengthM).toBeNull();
  });

  it('offers every room type', async () => {
    const t = translator('en');
    await renderEditor();

    const options = screen
      .getAllByRole('option')
      .map((option) => option.getAttribute('value'));
    expect(options).toEqual(
      expect.arrayContaining(roomTypes.map((type) => type.code)),
    );
    expect(screen.getByRole('combobox', { name: t('type') })).toHaveValue(
      'BEDROOM',
    );
  });

  it('marks fields from the errors prop invalid and describes them', async () => {
    const t = translator('en');
    await renderEditor({ errors: { heightM: 'Enter a value' } });

    const height = screen.getByRole('textbox', { name: t('height') });
    expect(height).toHaveAttribute('aria-invalid', 'true');
    expect(height).toHaveAccessibleDescription(/Enter a value/);
  });

  it('exposes stable DOM ids for focusing', async () => {
    const { room } = await renderEditor();

    expect(
      document.getElementById(roomFieldDomId(room.clientId, 'heightM')),
    ).toBe(screen.getByRole('textbox', { name: translator('en')('height') }));
  });

  it.each(forEachLocale)(
    'has no accessibility violations in %s',
    async (locale) => {
      const { container } = await renderEditor(
        {
          room: makeDraftRoom({ roomTypeCode: 'LIVING_ROOM' }),
          errors: { heightM: 'x' },
        },
        locale,
      );

      expect(await axe(container)).toHaveNoViolations();
    },
  );
});

const elementCatalog = makeElementCatalog();

function StoreEditor() {
  const room = useDraft((state) => state.rooms[0]);
  return (
    <RoomEditor
      room={room}
      rooms={[room]}
      roomTypes={roomTypes}
      onDelete={noop}
    />
  );
}

async function renderCounters(
  overrides: Parameters<typeof makeDraftRoom>[0] = {},
  locale: Locale = 'en',
  seed = true,
) {
  useDraft.setState({
    rooms: [
      makeDraftRoom({
        roomTypeCode: 'BEDROOM',
        lengthM: 4,
        widthM: 3.5,
        heightM: 2.7,
        ...overrides,
      }),
    ],
  });
  const queryClient = createTestQueryClient();
  if (seed) {
    queryClient.setQueryData(['elements'], {
      catalog: elementCatalog,
      etag: null,
    });
  }
  let result!: ReturnType<typeof renderWithProviders>;
  await act(async () => {
    result = renderWithProviders(<StoreEditor />, { locale, queryClient });
  });
  return result;
}

const elementName = (kind: 'DOOR_INTERIOR' | 'WINDOW', locale: Locale = 'en') =>
  elementCatalog.types.find((type) => type.kind === kind)?.name[locale] ?? '';

const increaseButton = (kind: 'DOOR_INTERIOR' | 'WINDOW') =>
  screen.getByRole('button', {
    name: en.RoomElements.increase.replace('{name}', elementName(kind)),
  });

describe('RoomEditor element counters', () => {
  beforeEach(() => {
    installMemoryStorage();
    useDraft.setState({ ...createDefaultDraft(), revision: 0 });
  });

  it('raises a counter from 1 to 2 and materialises the set', async () => {
    await renderCounters();
    const windows = screen.getByRole('group', { name: elementName('WINDOW') });
    expect(windows).toHaveTextContent('1');

    fireEvent.click(increaseButton('WINDOW'));

    expect(windows).toHaveTextContent('2');
    const elements = useDraft.getState().rooms[0].elements ?? [];
    expect(elements.length).toBeGreaterThan(2);
    expect(
      elements.filter(({ clientId }) => clientId.includes(':WINDOW:')),
    ).toHaveLength(2);
  });

  it('keeps the set and explains why when there is no space', async () => {
    await renderCounters({ lengthM: 0.7, widthM: 0.7 });

    fireEvent.click(increaseButton('DOOR_INTERIOR'));

    expect(useDraft.getState().rooms[0].elements).toBeNull();
    expect(
      screen.getByRole('group', { name: elementName('DOOR_INTERIOR') }),
    ).toHaveTextContent(en.RoomElements.refusal.NO_SPACE);
  });

  it('shows no counters without the element catalog', async () => {
    await renderCounters({}, 'en', false);

    expect(
      screen.queryByRole('group', { name: en.RoomElements.counters }),
    ).not.toBeInTheDocument();
  });

  it('shows no counters until the room has a type', async () => {
    await renderCounters({ roomTypeCode: null });

    expect(
      screen.queryByRole('group', { name: en.RoomElements.counters }),
    ).not.toBeInTheDocument();
  });

  it.each(forEachLocale)(
    'has no accessibility violations with counters in %s',
    async (locale) => {
      const { container } = await renderCounters({}, locale);

      expect(
        screen.getByRole('group', {
          name: catalogs[locale].RoomElements.counters,
        }),
      ).toBeInTheDocument();
      expect(await axe(container)).toHaveNoViolations();
    },
  );
});
