import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearCardCostCache } from '@/lib/engine/card-cost';
import { clearEstimateCache } from '@/lib/engine/run-estimate';
import { installMemoryStorage } from '@/lib/theme/test-utils';
import { useDraft } from '@/stores/draft';
import { axe } from '@/test/axe';
import { makeInteriorDraft } from '@/test/fixtures/draft';
import { renderWithProviders } from '@/test/render-with-providers';
import en from '../../../../../messages/en.json';
import { useRoomPricing } from '../../shell/use-room-pricing';
import { RoomOptions } from './RoomOptions';

const [livingId] = makeInteriorDraft().rooms.map((room) => room.clientId);
const optionName = 'Soundproofing';
function Harness({ clientId }: { clientId: string }) {
  const room = useDraft((state) =>
    state.rooms.find((item) => item.clientId === clientId),
  );
  const pricing = useRoomPricing();
  return room ? <RoomOptions room={room} pricing={pricing} /> : null;
}

async function renderOptions(locale: 'en' | 'uk' = 'en') {
  await act(async () => {
    renderWithProviders(<Harness clientId={livingId} />, { locale });
  });
}

describe('RoomOptions', () => {
  beforeEach(() => {
    installMemoryStorage();
    clearEstimateCache();
    clearCardCostCache();
    useDraft.setState({ ...makeInteriorDraft(), revision: 1 });
  });

  it('lists the per-room engineering options of the room type with their cost', async () => {
    await renderOptions();

    const toggle = screen.getByRole('switch', { name: optionName });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription(/\$/);
    expect(screen.getAllByRole('switch')).toHaveLength(2);
    expect(
      screen.getByRole('switch', { name: 'Air conditioner' }),
    ).toHaveAccessibleDescription(/per piece/);
    expect(
      screen.queryByRole('switch', { name: en.HeatedFloorSwitch.title }),
    ).not.toBeInTheDocument();
  });

  it('adds and removes the room in the draft', async () => {
    await renderOptions();
    const toggle = screen.getByRole('switch', { name: optionName });

    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(useDraft.getState().options['opt-soundproofing']).toEqual({
      roomClientIds: [livingId],
    });
    expect(toggle).toBeChecked();

    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(useDraft.getState().options).toEqual({});
  });

  it('turns pieces on with a stepper and shows the room total', async () => {
    await renderOptions();
    const toggle = screen.getByRole('switch', { name: 'Air conditioner' });

    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(useDraft.getState().options['opt-ac']).toEqual({
      quantity: 1,
      roomClientIds: [livingId],
      roomQuantities: { [livingId]: 1 },
    });
    expect(screen.getByRole('spinbutton')).toHaveValue(1);

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', {
          name: en.OptionList.increment.replace('{name}', 'Air conditioner'),
        }),
      );
    });
    expect(useDraft.getState().options['opt-ac']?.quantity).toBe(2);
    expect(toggle).not.toHaveAccessibleDescription(/per piece/);
    expect(toggle).toHaveAccessibleDescription(/\$900/);

    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(useDraft.getState().options).toEqual({});
  });

  it('rounds a typed fractional quantity', async () => {
    useDraft.setState({ options: { 'opt-ac': { quantity: 2 } } });
    await renderOptions();

    await act(async () => {
      fireEvent.change(screen.getByRole('spinbutton'), {
        target: { value: '2.5' },
      });
      fireEvent.blur(screen.getByRole('spinbutton'));
    });

    expect(
      Number.isInteger(useDraft.getState().options['opt-ac']?.quantity),
    ).toBe(true);
  });

  it('has no accessibility violations', async () => {
    useDraft.setState({ options: { 'opt-ac': { quantity: 2 } } });
    await renderOptions();

    expect(
      await axe(document.body, { rules: { region: { enabled: false } } }),
    ).toHaveNoViolations();
  });
});
