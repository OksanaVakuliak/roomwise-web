import { act, fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearCardCostCache } from '@/lib/engine/card-cost';
import { clearEstimateCache, runEstimate } from '@/lib/engine/run-estimate';
import { installMemoryStorage } from '@/lib/theme/test-utils';
import { resetWarmup } from '@/lib/warmup/warmup';
import { useDraft } from '@/stores/draft';
import { makeEngineering } from '@/test/fixtures/catalog';
import type { DraftV1 } from '@/test/fixtures/draft';
import { makePricingData } from '@/test/fixtures/pricing-data';
import {
  createTestQueryClient,
  renderWithProviders,
  seedCatalog,
} from '@/test/render-with-providers';
import { setViewport } from '@/test/viewports';
import en from '../../../../../messages/en.json';
import {
  bedroomId,
  livingId,
  makeCatalog,
  makeDraft,
} from '../../interior/interior-step.helpers';
import { ConfiguratorShell } from '../../shell/ConfiguratorShell/ConfiguratorShell';
import { EngineeringStep } from './EngineeringStep';

const VENTILATION_ID = 'opt-room-ventilation';
const SPOTS_ID = 'opt-recessed-spots';
const VENTILATION = 'Room ventilation';
const SPOTS = 'Recessed light boxes';

const engineering = makeEngineering();
const textsWithNew = {
  ...engineering,
  options: [
    ...engineering.options,
    {
      ...engineering.options[0],
      id: VENTILATION_ID,
      name: VENTILATION,
      description: 'Extractor fan with ducting.',
      unit: 'ROOM' as const,
      perRoom: true,
      roomTypeCodes: [],
      minQuantity: null,
      maxQuantity: null,
    },
    {
      ...engineering.options[0],
      id: SPOTS_ID,
      name: SPOTS,
      description: 'Boxes for ceiling spotlights.',
      unit: 'PIECE' as const,
      perRoom: false,
      roomTypeCodes: ['LIVING_ROOM', 'BEDROOM'],
      minQuantity: 1,
      maxQuantity: 20,
    },
  ],
};

const base = makePricingData();
const pricing = makePricingData({
  options: [
    ...base.options,
    {
      ...base.options[0],
      id: VENTILATION_ID,
      unit: 'ROOM',
      roomTypeCodes: [],
      minQuantity: null,
      maxQuantity: null,
    },
    {
      ...base.options[0],
      id: SPOTS_ID,
      unit: 'PIECE',
      roomTypeCodes: ['LIVING_ROOM', 'BEDROOM'],
      minQuantity: 1,
      maxQuantity: 20,
    },
  ],
});

async function openRoom(name: string) {
  const plans = screen.getByRole('group', { name: en.ObjectStep.plan });
  await act(async () => {
    fireEvent.click(
      within(plans).getByRole('button', { name: new RegExp(`^${name}`) }),
    );
  });
}

async function renderEngineering(options: DraftV1['options'] = {}) {
  setViewport(1024);
  useDraft.setState({ ...makeDraft(), options, revision: 1 });
  const queryClient = createTestQueryClient();
  seedCatalog(queryClient, 'en');
  queryClient.setQueryData(['room-types', 'en'], makeCatalog());
  queryClient.setQueryData(['engineering', 'en'], textsWithNew);
  await act(async () => {
    renderWithProviders(
      <ConfiguratorShell>
        <EngineeringStep />
      </ConfiguratorShell>,
      {
        url: '/configurator/engineering',
        locale: 'en',
        catalog: false,
        queryClient,
        pricing,
      },
    );
  });
}

describe('engineering step new options', () => {
  beforeEach(() => {
    installMemoryStorage();
    clearEstimateCache();
    clearCardCostCache();
    resetWarmup();
  });

  it('renders the per-room and the piece option from pricing data', async () => {
    await renderEngineering();

    for (const room of ['Living room', 'Bedroom']) {
      await openRoom(room);
      expect(
        screen.getByRole('switch', { name: VENTILATION }),
      ).toBeInTheDocument();
      expect(screen.getByRole('switch', { name: SPOTS })).toBeInTheDocument();
    }
    await openRoom('Bathroom');
    expect(
      screen.getByRole('switch', { name: VENTILATION }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('switch', { name: SPOTS }),
    ).not.toBeInTheDocument();
  });

  function sectionOf(name: string) {
    return within(screen.getByRole('region', { name: new RegExp(`^${name}`) }));
  }

  async function switchOn(room: string) {
    await openRoom(room);
    await act(async () => {
      fireEvent.click(sectionOf(room).getByRole('switch', { name: SPOTS }));
    });
  }

  async function type(room: string, value: string) {
    await openRoom(room);
    const input = sectionOf(room).getByRole('spinbutton');
    await act(async () => {
      fireEvent.change(input, { target: { value } });
      fireEvent.blur(input);
    });
  }

  it('keeps independent quantities and adds up their price', async () => {
    await renderEngineering();
    await switchOn('Living room');
    await switchOn('Bedroom');
    await type('Living room', '2');
    await type('Bedroom', '5');

    expect(useDraft.getState().options[SPOTS_ID]).toEqual({
      quantity: 7,
      roomClientIds: [livingId, bedroomId],
      roomQuantities: { [livingId]: 2, [bedroomId]: 5 },
    });
    await openRoom('Living room');
    expect(sectionOf('Living room').getByRole('spinbutton')).toHaveValue(2);
    await openRoom('Bedroom');
    expect(sectionOf('Bedroom').getByRole('spinbutton')).toHaveValue(5);

    const draft = useDraft.getState();
    const { estimate } = runEstimate({
      draft,
      draftRevision: draft.revision,
      pricing,
      pricingVersion: pricing.version,
      currency: 'USD',
    });
    const spots = estimate?.lines.find(
      (line) => line.id === `ENGINEERING:option:${SPOTS_ID}`,
    );
    const unit = pricing.options.find((o) => o.id === SPOTS_ID)?.priceCents;
    expect(spots?.amountCents).toBe(7 * (unit ?? 0));
  });

  it('shares the apartment maximum between rooms', async () => {
    await renderEngineering();
    await switchOn('Living room');
    await type('Living room', '20');

    await openRoom('Bedroom');
    const other = sectionOf('Bedroom').getByRole('switch', { name: SPOTS });
    expect(other).toBeDisabled();
    expect(other).toHaveAccessibleDescription(/maximum of 20/);

    await type('Living room', '15');
    await switchOn('Bedroom');
    await type('Bedroom', '9');

    expect(sectionOf('Bedroom').getByRole('spinbutton')).toHaveValue(5);
  });

  it('shows an old apartment quantity split between rooms', async () => {
    await renderEngineering({ [SPOTS_ID]: { quantity: 2 } });

    for (const room of ['Living room', 'Bedroom']) {
      await openRoom(room);
      expect(sectionOf(room).getByRole('spinbutton')).toHaveValue(1);
    }
    expect(useDraft.getState().options[SPOTS_ID]).toEqual({ quantity: 2 });
  });

  it('switches off one room only', async () => {
    await renderEngineering({ [SPOTS_ID]: { quantity: 4 } });
    await switchOn('Living room');

    expect(useDraft.getState().options[SPOTS_ID]).toEqual({
      quantity: 2,
      roomClientIds: [bedroomId],
      roomQuantities: { [bedroomId]: 2 },
    });
  });

  it('blocks Next at the first room with an invalid quantity', async () => {
    await renderEngineering({
      [SPOTS_ID]: {
        quantity: 2.5,
        roomClientIds: [livingId, bedroomId],
        roomQuantities: { [livingId]: 1, [bedroomId]: 1.5 },
      },
    });

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: en.Configurator.next }),
      );
    });

    expect(
      document.getElementById(`option-quantity-${SPOTS_ID}-${bedroomId}`),
    ).toHaveFocus();
  });
});
