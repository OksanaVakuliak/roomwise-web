import { act, fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCardCostCache } from '@/lib/engine/card-cost';
import { clearEstimateCache } from '@/lib/engine/run-estimate';
import { installMemoryStorage } from '@/lib/theme/test-utils';
import { resetWarmup } from '@/lib/warmup/warmup';
import { useDraft } from '@/stores/draft';
import { usePricingData } from '@/stores/pricing-data';
import { axe } from '@/test/axe';
import { makeEngineering } from '@/test/fixtures/catalog';
import { makePartialDraft } from '@/test/fixtures/draft';
import {
  createTestQueryClient,
  forEachLocale,
  renderWithProviders,
  seedCatalog,
} from '@/test/render-with-providers';
import { setViewport } from '@/test/viewports';
import {
  bathroomId,
  bedroomId,
  catalogs,
  currentDraft,
  makeCatalog,
  makeDraft,
  noLandmarkRule,
} from '../interior/interior-step.helpers';
import { ConfiguratorShell } from '../shell/ConfiguratorShell/ConfiguratorShell';
import { EngineeringStep } from './EngineeringStep/EngineeringStep';

const SOUNDPROOFING = 'Soundproofing';

type RenderOptions = {
  engineering?: ReturnType<typeof makeEngineering>;
  pricing?: false;
  bare?: boolean;
  width?: number;
};

async function renderEngineering(
  locale: 'en' | 'uk' = 'en',
  draft = makeDraft(),
  { engineering, pricing, bare, width = 1024 }: RenderOptions = {},
) {
  setViewport(width);
  useDraft.setState({ ...draft, revision: 1 });
  const queryClient = createTestQueryClient();
  seedCatalog(queryClient, locale);
  queryClient.setQueryData(['room-types', locale], makeCatalog());
  if (engineering) {
    queryClient.setQueryData(['engineering', locale], engineering);
  }
  let result!: ReturnType<typeof renderWithProviders>;
  await act(async () => {
    result = renderWithProviders(
      bare ? (
        <EngineeringStep />
      ) : (
        <ConfiguratorShell>
          <EngineeringStep />
        </ConfiguratorShell>
      ),
      {
        url: '/configurator/engineering',
        locale,
        catalog: false,
        queryClient,
        pricing,
      },
    );
  });
  return result;
}

function sectionOf(name: string) {
  return within(screen.getByRole('region', { name: new RegExp(name) }));
}

async function openRoom(name: string, locale: 'en' | 'uk' = 'en') {
  const plans = screen.getByRole('group', {
    name: catalogs[locale].ObjectStep.plan,
  });
  await act(async () => {
    fireEvent.click(
      within(plans).getByRole('button', { name: new RegExp(`^${name}`) }),
    );
  });
}

function planOf(name: string) {
  return within(
    screen.getByRole('group', { name: catalogs.en.ObjectStep.plan }),
  ).getByRole('button', { name: new RegExp(`^${name}`) });
}

const ROOMS = ['Living room', 'Bathroom', 'Bedroom'];

describe('engineering step rooms', () => {
  beforeEach(() => {
    installMemoryStorage();
    clearEstimateCache();
    clearCardCostCache();
    resetWarmup();
  });

  it('renders only the first room until another plan is chosen', async () => {
    await renderEngineering();

    expect(
      screen.getByRole('region', { name: /^Living room/ }),
    ).toBeInTheDocument();
    for (const name of ['Bathroom', 'Bedroom']) {
      expect(
        screen.queryByRole('region', { name: new RegExp(`^${name}`) }),
      ).not.toBeInTheDocument();
    }
    expect(screen.getAllByRole('switch', { name: SOUNDPROOFING })).toHaveLength(
      1,
    );
    expect(planOf('Living room')).toHaveAttribute('aria-current', 'true');
  });

  it('switches the room by its plan and keeps focus on it', async () => {
    await renderEngineering();
    planOf('Bedroom').focus();

    await openRoom('Bedroom');

    expect(
      screen.getByRole('region', { name: /^Bedroom/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: /^Living room/ }),
    ).not.toBeInTheDocument();
    expect(planOf('Bedroom')).toHaveAttribute('aria-current', 'true');
    expect(planOf('Living room')).not.toHaveAttribute('aria-current');
    expect(planOf('Bedroom')).toHaveFocus();
  });

  it('scrolls the room heading into view only when it is off screen', async () => {
    await renderEngineering();
    const scroll = vi.fn();
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ top: 10, bottom: 40 } as DOMRect);
    HTMLElement.prototype.scrollIntoView = scroll;

    await openRoom('Bedroom');
    expect(scroll).not.toHaveBeenCalled();

    rect.mockReturnValue({ top: -200, bottom: -170 } as DOMRect);
    await openRoom('Bathroom');
    expect(scroll).toHaveBeenCalledWith({ block: 'start' });
    rect.mockRestore();
  });

  it('shows how many options a room has on its plan', async () => {
    await renderEngineering('en', {
      ...makeDraft(),
      options: {
        'opt-soundproofing': { roomClientIds: [bathroomId] },
        'opt-ac': {
          quantity: 3,
          roomClientIds: [bedroomId],
          roomQuantities: { [bedroomId]: 3 },
        },
      },
    });

    expect(planOf('Bathroom')).toHaveTextContent('chosen: 2');
    expect(planOf('Bedroom')).toHaveTextContent('chosen: 1');
    expect(planOf('Living room')).not.toHaveTextContent('chosen');
  });

  it('keeps quantities per room after switching back and forth', async () => {
    await renderEngineering();
    const ac = 'Air conditioner';

    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: ac }));
    });
    await openRoom('Bedroom');
    expect(screen.getByRole('switch', { name: ac })).not.toBeChecked();
    await act(async () => {
      fireEvent.click(screen.getByRole('switch', { name: ac }));
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: `Increase quantity: ${ac}` }),
      );
    });
    await openRoom('Living room');
    expect(screen.getByRole('spinbutton')).toHaveValue(1);
    await openRoom('Bedroom');
    expect(screen.getByRole('spinbutton')).toHaveValue(2);
  });

  it('falls back to the first room when the shown one is deleted', async () => {
    await renderEngineering();
    await openRoom('Bedroom');

    await act(async () => {
      useDraft.getState().removeRoom(bedroomId);
    });

    expect(
      screen.getByRole('region', { name: /^Living room/ }),
    ).toBeInTheDocument();
    expect(planOf('Living room')).toHaveAttribute('aria-current', 'true');
  });

  it('shows the plan of a single room', async () => {
    const draft = makeDraft();
    await renderEngineering('en', { ...draft, rooms: draft.rooms.slice(0, 1) });

    expect(planOf('Living room')).toBeInTheDocument();
  });

  it.each([390, 768, 1440])(
    'renders the plans exactly once at %i px',
    async (width) => {
      await renderEngineering('en', makeDraft(), { width });
      const plans = screen.getByRole('group', {
        name: catalogs.en.ObjectStep.plan,
      });
      const showcase = screen.getByRole('region', {
        name: catalogs.en.StepLayout.showcase,
      });

      expect(showcase.contains(plans)).toBe(width >= 768);
      expect(within(plans).getAllByRole('button')).toHaveLength(3);
      expect(
        screen.queryByRole('heading', { name: catalogs.en.ObjectStep.plan }) !==
          null,
      ).toBe(width >= 768);
    },
  );

  it.each(forEachLocale)(
    'has no accessibility violations on a narrow screen in %s',
    async (locale) => {
      const { container } = await renderEngineering(locale, makeDraft(), {
        width: 390,
      });
      expect(await axe(container, noLandmarkRule)).toHaveNoViolations();
    },
  );

  it('offers the heated floor only in room types the option allows', async () => {
    await renderEngineering();
    const title = catalogs.en.HeatedFloorSwitch.title;

    for (const name of ['Living room', 'Bedroom']) {
      await openRoom(name);
      expect(
        sectionOf(name).queryByRole('switch', { name: title }),
      ).not.toBeInTheDocument();
    }
    await openRoom('Bathroom');
    expect(
      sectionOf('Bathroom').getByRole('switch', { name: title }),
    ).toBeChecked();
  });

  it('lists the room options of every room', async () => {
    await renderEngineering();

    for (const name of ROOMS) {
      await openRoom(name);
      expect(
        sectionOf(name).getByRole('switch', { name: SOUNDPROOFING }),
      ).not.toBeChecked();
    }
  });

  it('turns the heated floor of its room off and on', async () => {
    await renderEngineering();
    await openRoom('Bathroom');
    const revision = useDraft.getState().revision;
    const toggle = sectionOf('Bathroom').getByRole('switch', {
      name: catalogs.en.HeatedFloorSwitch.title,
    });

    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(currentDraft().rooms[1].heatedFloor).toBe(false);
    expect(useDraft.getState().revision).toBe(revision + 1);
    expect(toggle).not.toBeChecked();

    await act(async () => {
      fireEvent.click(toggle);
    });
    expect(currentDraft().rooms[1].heatedFloor).toBe(true);
  });

  it('adds a room option only to its own room', async () => {
    await renderEngineering();
    await openRoom('Bedroom');

    await act(async () => {
      fireEvent.click(
        sectionOf('Bedroom').getByRole('switch', { name: SOUNDPROOFING }),
      );
    });

    expect(currentDraft().options['opt-soundproofing']).toEqual({
      roomClientIds: [bedroomId],
    });
    expect(
      sectionOf('Bedroom').getByRole('switch', { name: SOUNDPROOFING }),
    ).toBeChecked();
    await openRoom('Living room');
    expect(
      sectionOf('Living room').getByRole('switch', { name: SOUNDPROOFING }),
    ).not.toBeChecked();
  });

  it('shows the heated floor price of the room', async () => {
    await renderEngineering();
    await openRoom('Bathroom');

    expect(
      sectionOf('Bathroom').getByRole('switch', {
        name: catalogs.en.HeatedFloorSwitch.title,
      }),
    ).toHaveAccessibleDescription(/\$\d/);
  });

  it('prices the heated floor of a room that has it turned off', async () => {
    const draft = makeDraft();
    await renderEngineering('en', {
      ...draft,
      rooms: draft.rooms.map((room) =>
        room.clientId === bathroomId ? { ...room, heatedFloor: false } : room,
      ),
    });
    await openRoom('Bathroom');

    expect(
      sectionOf('Bathroom').getByRole('switch', {
        name: catalogs.en.HeatedFloorSwitch.title,
      }),
    ).toHaveAccessibleDescription(/\$\d/);
  });

  it('shows a loading status while the prices are not loaded', async () => {
    await renderEngineering('en', makeDraft(), { pricing: false, bare: true });

    expect(
      screen.getByRole('status', {
        name: catalogs.en.ZoneStates.loading.engineering,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('offers a retry when the prices fail to load', async () => {
    await renderEngineering('en', makeDraft(), { pricing: false, bare: true });

    await act(async () => {
      usePricingData.setState({ status: 'error' });
    });

    expect(
      screen.getByRole('heading', {
        name: catalogs.en.SystemStates.errorTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: catalogs.en.SystemStates.retry }),
    ).toBeInTheDocument();
  });

  it('says so when a room has no engineering to offer', async () => {
    await renderEngineering('en', makeDraft(), {
      engineering: makeEngineering({ options: [] }),
    });
    const empty = catalogs.en.RoomEngineering.empty;

    expect(sectionOf('Living room').getByText(empty)).toBeInTheDocument();
    await openRoom('Bedroom');
    expect(sectionOf('Bedroom').getByText(empty)).toBeInTheDocument();
    await openRoom('Bathroom');
    expect(sectionOf('Bathroom').queryByText(empty)).not.toBeInTheDocument();
    expect(
      sectionOf('Bathroom').getByRole('switch', {
        name: catalogs.en.HeatedFloorSwitch.title,
      }),
    ).toBeInTheDocument();
  });

  it('keeps the options list when a room has options', async () => {
    await renderEngineering();

    expect(
      screen.queryByText(catalogs.en.RoomEngineering.empty),
    ).not.toBeInTheDocument();
  });

  it.each(forEachLocale)(
    'renders in %s with no axe violations',
    async (locale) => {
      const { container } = await renderEngineering(locale);
      const text = catalogs[locale];
      await openRoom('Bathroom', locale);

      expect(
        sectionOf('Bathroom').getByRole('switch', {
          name: text.HeatedFloorSwitch.title,
        }),
      ).toBeInTheDocument();
      expect(await axe(container, noLandmarkRule)).toHaveNoViolations();
    },
  );
});

describe('engineering step at partial scope', () => {
  const ELECTRICS = 'Replace wiring in the room';
  const PIPES = 'Replace pipes in the room';

  function partialDraft() {
    return { ...makeDraft(), object: makePartialDraft().object };
  }

  beforeEach(() => {
    installMemoryStorage();
    clearEstimateCache();
    clearCardCostCache();
    resetWarmup();
  });

  it('offers the wiring replacement in every room with a room-area price', async () => {
    await renderEngineering('en', partialDraft());

    for (const name of ROOMS) {
      await openRoom(name);
      expect(
        sectionOf(name).getByRole('switch', { name: ELECTRICS }),
      ).toBeInTheDocument();
    }
  });

  it('offers the pipe replacement in wet rooms only', async () => {
    await renderEngineering('en', partialDraft());

    await openRoom('Bathroom');
    expect(
      sectionOf('Bathroom').getByRole('switch', { name: PIPES }),
    ).toBeInTheDocument();
    for (const name of ['Living room', 'Bedroom']) {
      await openRoom(name);
      expect(
        sectionOf(name).queryByRole('switch', { name: PIPES }),
      ).not.toBeInTheDocument();
    }
  });

  it('prices the wiring replacement by the area of the room', async () => {
    await renderEngineering('en', partialDraft());
    const costOf = async (room: string) => {
      await openRoom(room);
      return sectionOf(room)
        .getByRole('switch', { name: ELECTRICS })
        .closest('li')?.textContent;
    };
    const livingCost = await costOf('Living room');
    const bedroomCost = await costOf('Bedroom');

    expect(livingCost).toMatch(/\d/);
    expect(bedroomCost).toMatch(/\d/);
    expect(livingCost).not.toBe(bedroomCost);
  });

  it('hides the whole package for separate works', async () => {
    await renderEngineering('en', partialDraft());

    expect(
      screen.queryByRole('region', { name: catalogs.en.PackageList.title }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Ventilation' }),
    ).not.toBeInTheDocument();
  });

  it.each(forEachLocale)(
    'has no accessibility violations with priced options in %s',
    async (locale) => {
      const { container } = await renderEngineering(locale, partialDraft());
      expect(await axe(container, noLandmarkRule)).toHaveNoViolations();

      await act(async () => {
        fireEvent.click(
          sectionOf('Living room').getByRole('switch', {
            name: ELECTRICS,
          }),
        );
      });
      expect(await axe(container, noLandmarkRule)).toHaveNoViolations();
    },
  );

  it('does not offer the replacement options at full scope', async () => {
    await renderEngineering();

    for (const name of ROOMS) {
      await openRoom(name);
      for (const option of [ELECTRICS, PIPES]) {
        expect(
          sectionOf(name).queryByRole('switch', { name: option }),
        ).not.toBeInTheDocument();
      }
    }
    expect(
      screen.getAllByText(catalogs.en.PackageList.included),
    ).not.toHaveLength(0);
  });
});
