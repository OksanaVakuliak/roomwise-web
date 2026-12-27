import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import {
  layoutRoom,
  type RoomElement,
  type RoomTypeCode,
  resolveRoomElements,
} from '@roomwise/calc-engine';
import { makeElementCatalog, makeInteriorDraft } from '@/test/fixtures';
import { elementTypeIds } from '@/test/fixtures/elements';
import { seedDraft } from './draft';
import { pinnedRoom } from './fixtures/elements';
import { allowSoftwareWebGl, disableWebGl } from './fixtures/webgl';
import {
  catalogs,
  escapeRegExp,
  type Locale,
  templateToRegExp,
} from './keyboard';
import { createMockStore, installMockApi, isLive } from './mock-api';

type Size = { lengthM: number; widthM: number; heightM: number };

const BEDROOM: Size = { lengthM: 4, widthM: 3.5, heightM: 2.7 };
const BATHROOM: Size = { lengthM: 2, widthM: 2, heightM: 2.5 };
const TIGHT: Size = { lengthM: 1, widthM: 1, heightM: 2.2 };

const ARCH_ELEMENTS: RoomElement[] = (
  ['ARCH', 'SKIRTING_FLOOR', 'CASING'] as const
).map((kind) => ({
  clientId: `added:${kind}:1`,
  typeId: elementTypeIds[kind],
  origin: 'ADDED',
}));

const BEDROOM_LINES: Record<Locale, string[]> = {
  en: [
    'Interior door 80 × 200 cm, on wall A, near the corner with wall D',
    'Window 140 × 150 cm, in the middle of wall B, window sill 85 cm above the floor',
  ],
  uk: [
    'Міжкімнатні двері 80 × 200 см, на стіні А, біля кута зі стіною Г',
    'Вікно 140 × 150 см, посередині стіни Б, підвіконня на висоті 85 см',
  ],
};

test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } });

const scene = (page: Page) => page.locator('[data-openings]').first();

type RoomSetup = {
  roomTypeCode?: RoomTypeCode;
  elements?: RoomElement[] | null;
};

async function seedRoom(
  page: Page,
  size: Size,
  { roomTypeCode = 'BEDROOM', elements = null }: RoomSetup = {},
) {
  const draft = makeInteriorDraft();
  const [first, ...rest] = draft.rooms;
  await seedDraft(page, {
    ...draft,
    rooms: [{ ...first, ...size, roomTypeCode, elements }, ...rest],
  });
}

async function openRoom(page: Page, size: Size, setup?: RoomSetup) {
  const locale = test.info().project.name as Locale;
  await seedRoom(page, size, setup);
  await allowSoftwareWebGl(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/${locale}/configurator/interior`);
  const messages = catalogs[locale];
  await expect(
    page.getByRole('button', { name: messages.RoomPreview.reset }),
  ).toBeEnabled();
  return messages;
}

test.describe('room elements in 3D', () => {
  test.skip(isLive(), 'relies on the mocked catalog');

  test('keeps the door and the window when the wall material changes', async ({
    page,
  }) => {
    await installMockApi(page.context());
    const messages = await openRoom(page, BEDROOM);
    await expect(scene(page)).toHaveAttribute('data-openings', '2');
    await expect(scene(page)).toHaveAttribute(
      'data-finishes',
      'SKIRTING_FLOOR SKIRTING_CEILING CASING WINDOW_SILL',
    );

    await page.getByRole('tab', { name: messages.Surface.WALLS }).click();
    await page
      .getByRole('button', {
        name: templateToRegExp(messages.ProductShowcase.chooseLabel),
        pressed: false,
      })
      .first()
      .click();

    await expect(scene(page)).toHaveAttribute('data-openings', '2');
    await expect(page.locator('canvas').first()).toBeVisible();
  });

  test('names the door and the window in the scene description', async ({
    page,
  }) => {
    await installMockApi(page.context());
    await openRoom(page, BEDROOM);

    for (const line of BEDROOM_LINES[test.info().project.name as Locale]) {
      await expect(scene(page)).toHaveAccessibleDescription(
        new RegExp(escapeRegExp(line)),
      );
    }
  });

  test('changes the view at once with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installMockApi(page.context());
    const messages = await openRoom(page, BEDROOM);
    await expect(
      page.locator('[data-dimension][data-visible="true"]').first(),
    ).toBeVisible();

    const { before, immediate, settled } = await page
      .getByRole('button', { name: messages.RoomPreview.top })
      .evaluate(async (button) => {
        const read = () =>
          [...document.querySelectorAll<HTMLElement>('[data-dimension]')].map(
            ({ dataset, style }) =>
              [
                dataset.dimension,
                dataset.visible,
                style.getPropertyValue('--x'),
                style.getPropertyValue('--y'),
              ].join(' '),
          );
        const before = read();
        (button as HTMLButtonElement).click();
        const immediate = read();
        await new Promise((resolve) => setTimeout(resolve, 700));
        return { before, immediate, settled: read() };
      });

    expect(immediate).not.toEqual(before);
    expect(settled).toEqual(immediate);
  });

  test('has no axe violations with the elements shown', async ({ page }) => {
    await installMockApi(page.context());
    await openRoom(page, BEDROOM);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(scene(page)).toHaveAttribute('data-openings', '2');

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target.join(' ')),
      })),
    ).toEqual([]);
  });

  test('frames the bathroom door without skirting', async ({ page }) => {
    await installMockApi(page.context());
    await openRoom(page, BATHROOM, { roomTypeCode: 'BATHROOM' });

    await expect(scene(page)).toHaveAttribute('data-openings', '1');
    await expect(scene(page)).toHaveAttribute('data-finishes', 'CASING');
  });

  test('breaks the floor skirting at an arch and leaves it uncased', async ({
    page,
  }) => {
    const catalog = makeElementCatalog();
    const { openings, skirting } = layoutRoom({
      room: BEDROOM,
      elements: ARCH_ELEMENTS,
      catalog,
    });
    const [arch] = openings;
    const runs = (skirting.floor?.runs ?? []).filter(
      ({ wall }) => wall === arch.wall,
    );
    const end = arch.offsetMm + arch.widthMm;
    expect(runs.some(({ toMm }) => toMm === arch.offsetMm)).toBe(true);
    expect(runs.some(({ fromMm }) => fromMm === end)).toBe(true);
    for (const { fromMm, toMm } of runs) {
      expect(toMm <= arch.offsetMm || fromMm >= end).toBe(true);
    }
    await installMockApi(page.context());
    await openRoom(page, BEDROOM, { elements: ARCH_ELEMENTS });

    await expect(scene(page)).toHaveAttribute('data-openings', '1');
    await expect(scene(page)).toHaveAttribute(
      'data-finishes',
      'SKIRTING_FLOOR',
    );
  });

  test('leaves out what does not fit a tight room', async ({ page }) => {
    const catalog = makeElementCatalog();
    const { openings, skipped } = layoutRoom({
      room: TIGHT,
      elements: resolveRoomElements({ roomTypeCode: 'BEDROOM' }, catalog),
      catalog,
    });
    expect(skipped.length).toBeGreaterThan(0);
    await installMockApi(page.context());
    await openRoom(page, TIGHT);

    await expect(scene(page)).toHaveAttribute(
      'data-openings',
      String(openings.length),
    );
  });

  test('shows a plain room and the estimate without the element catalog', async ({
    page,
  }) => {
    await installMockApi(page.context(), {
      ...createMockStore(),
      elements: 'error',
    });
    const failed = page.waitForResponse(
      (response) =>
        response.url().endsWith('/public/elements') &&
        response.status() === 500,
    );
    const messages = await openRoom(page, BEDROOM);
    await failed;

    await expect(scene(page)).toHaveAttribute('data-openings', '0');
    await expect(page.locator('canvas').first()).toBeVisible();
    await expect(
      page.getByRole('button', { name: messages.CostPanel.base }).first(),
    ).toBeVisible();
    await expect(page.getByText(messages.CostPanel.errorTitle)).toHaveCount(0);
  });
});

test.describe('room elements without 3D', () => {
  test.skip(isLive(), 'relies on the mocked catalog');

  for (const viewport of [
    { width: 360, height: 740 },
    { width: 1280, height: 900 },
  ]) {
    test(`draws the openings on the diagram and the plan at ${viewport.width}px`, async ({
      page,
    }) => {
      const locale = test.info().project.name as Locale;
      await installMockApi(page.context());
      await seedRoom(page, BEDROOM);
      await disableWebGl(page);
      await page.setViewportSize(viewport);
      await page.goto(`/${locale}/configurator/interior`);

      const diagram = page
        .getByRole('img')
        .filter({ has: page.locator('[data-skirting]') });
      const plan = page.locator('button[aria-current="true"]');
      for (const drawing of [diagram, plan]) {
        await expect(drawing.locator('[data-opening]')).toHaveCount(2);
        await expect(
          drawing.locator('[data-opening="DOOR_INTERIOR"][data-wall="A"]'),
        ).toBeVisible();
        await expect(
          drawing.locator('[data-opening="WINDOW"][data-wall="B"]'),
        ).toBeVisible();
      }
      for (const line of BEDROOM_LINES[locale]) {
        await expect(
          page.getByRole('listitem').filter({ hasText: line }),
        ).toHaveCount(1);
      }
    });
  }

  test('draws pinned openings on their own walls', async ({ page }) => {
    const locale = test.info().project.name as Locale;
    await installMockApi(page.context());
    await seedRoom(page, pinnedRoom.room, pinnedRoom);
    await disableWebGl(page);
    await page.goto(`/${locale}/configurator/interior`);

    const plan = page.locator('button[aria-current="true"]');
    await expect(plan.locator('[data-opening]')).toHaveCount(2);
    await expect(
      plan.locator('[data-opening="DOOR_INTERIOR"][data-wall="D"]'),
    ).toBeVisible();
    await expect(
      plan.locator('[data-opening="WINDOW"][data-wall="C"]'),
    ).toBeVisible();
  });
});
