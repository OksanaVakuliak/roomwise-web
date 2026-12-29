import { act, fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearCardCostCache } from '@/lib/engine/card-cost';
import { clearEstimateCache } from '@/lib/engine/run-estimate';
import { installMemoryStorage } from '@/lib/theme/test-utils';
import { resetWarmup } from '@/lib/warmup/warmup';
import { useDraft } from '@/stores/draft';
import { makeEngineering } from '@/test/fixtures/catalog';
import { makePricingData, withOptionLayer } from '@/test/fixtures/pricing-data';
import {
  createTestQueryClient,
  renderWithProviders,
  seedCatalog,
} from '@/test/render-with-providers';
import { setViewport } from '@/test/viewports';
import {
  bathroomId,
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
const pricingWithNew = makePricingData({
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

const pricing = withOptionLayer(pricingWithNew, SPOTS_ID);

async function renderEngineering() {
  setViewport(1024);
  useDraft.setState({ ...makeDraft(), revision: 1 });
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

    expect(screen.getAllByRole('switch', { name: VENTILATION })).toHaveLength(
      3,
    );
    expect(screen.getByRole('switch', { name: SPOTS })).toBeInTheDocument();
  });

  it('offers rooms only after the piece option is switched on', async () => {
    await renderEngineering();
    expect(
      screen.queryByRole('group', { name: 'Where installed' }),
    ).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: SPOTS }));
    });

    const group = within(
      screen.getByRole('group', { name: 'Where installed' }),
    );
    expect(group.getAllByRole('switch')).toHaveLength(2);
  });

  it('offers no rooms for a piece option that no cut shows', async () => {
    await renderEngineering();

    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: 'Air conditioner' }));
    });

    expect(screen.getByRole('spinbutton')).toHaveValue(1);
    expect(
      screen.queryByRole('group', { name: 'Where installed' }),
    ).not.toBeInTheDocument();
  });

  it('stores the chosen rooms next to the quantity and keeps them project-wide when cleared', async () => {
    await renderEngineering();
    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: SPOTS }));
    });
    const group = within(
      screen.getByRole('group', { name: 'Where installed' }),
    );
    const [living, bedroom] = group.getAllByRole('switch');

    await act(async () => {
      fireEvent.click(living as HTMLElement);
      fireEvent.click(bedroom as HTMLElement);
    });
    expect(useDraft.getState().options[SPOTS_ID]).toEqual({
      quantity: 1,
      roomClientIds: [livingId, bedroomId],
    });
    expect(useDraft.getState().options[SPOTS_ID]?.roomClientIds).not.toContain(
      bathroomId,
    );

    await act(async () => {
      fireEvent.click(living as HTMLElement);
      fireEvent.click(bedroom as HTMLElement);
    });
    expect(useDraft.getState().options[SPOTS_ID]).toEqual({ quantity: 1 });
  });
});
