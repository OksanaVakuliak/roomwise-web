import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { DRAFT_VERSION } from '@/lib/draft/migrate';
import { DRAFT_STORAGE_KEY } from '@/stores/draft';
import { makeElementCatalog, makeInteriorDraft } from '@/test/fixtures';
import { allowSoftwareWebGl, disableWebGl } from './fixtures/webgl';
import { catalogs, type Locale } from './keyboard';
import { installMockApi, isLive } from './mock-api';
import { overflowOf } from './overflow';

const DEFAULT_FINISHES =
  'SKIRTING_FLOOR SKIRTING_CEILING CASING WINDOW_SILL' as const;

type Kind = 'DOOR_INTERIOR' | 'WINDOW' | 'BALCONY_BLOCK' | 'SKIRTING_CEILING';

test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader'] } });

const currentLocale = () => test.info().project.name as Locale;

const messagesOf = () => catalogs[currentLocale()];

const nameOf = (kind: Kind) => {
  const type = makeElementCatalog().types.find((item) => item.kind === kind);
  if (!type) throw new Error(`no element type ${kind}`);
  return type.name[currentLocale()];
};

async function seedRoomOnce(page: Page) {
  const draft = makeInteriorDraft();
  const [first] = draft.rooms;
  const room = {
    ...first,
    roomTypeCode: 'LIVING_ROOM',
    lengthM: 5,
    widthM: 4,
    heightM: 2.7,
    elements: null,
  };
  await page.addInitScript(
    ([key, value]) => {
      if (window.localStorage.getItem(key) === null) {
        window.localStorage.setItem(key, value);
      }
    },
    [
      DRAFT_STORAGE_KEY,
      JSON.stringify({
        state: { ...draft, rooms: [room] },
        version: DRAFT_VERSION,
      }),
    ] as const,
  );
}

const scene = (page: Page) => page.locator('[data-openings]').first();

const counter = (page: Page, kind: Kind) =>
  page.getByRole('group', { name: nameOf(kind), exact: true });

const countOf = (page: Page, kind: Kind) =>
  counter(page, kind).locator('output');

const stepButton = (
  page: Page,
  kind: Kind,
  direction: 'increase' | 'decrease',
) =>
  page.getByRole('button', {
    name: messagesOf().RoomElements[direction].replace('{name}', nameOf(kind)),
    exact: true,
  });

const ceilingSwitch = (page: Page) =>
  page.getByRole('switch', { name: nameOf('SKIRTING_CEILING'), exact: true });

const resetButton = (page: Page) =>
  page.getByRole('button', { name: messagesOf().RoomElements.reset });

const openElementsTab = (page: Page) =>
  page.getByRole('tab', { name: messagesOf().RoomElements.tab }).click();

const openObjectStep = (page: Page) =>
  page.goto(`/${currentLocale()}/configurator/object`);

const openInteriorStep = (page: Page) =>
  page.goto(`/${currentLocale()}/configurator/interior`);

const planOpenings = (plan: Locator) =>
  plan.locator('[data-opening]').evaluateAll((openings) =>
    openings.map((opening) =>
      JSON.stringify({
        kind: opening.getAttribute('data-opening'),
        wall: opening.getAttribute('data-wall'),
        shapes: [...opening.querySelectorAll('*')].map((shape) =>
          ['d', 'points', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height']
            .map((name) => shape.getAttribute(name) ?? '')
            .join(' '),
        ),
      }),
    ),
  );

test.describe('editing the room elements', () => {
  test.skip(isLive(), 'relies on the mocked catalog');

  test.beforeEach(async ({ page }) => {
    await installMockApi(page.context());
    await seedRoomOnce(page);
  });

  test('shares the window count between the object and interior steps', async ({
    page,
  }) => {
    await allowSoftwareWebGl(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await openObjectStep(page);
    await expect(countOf(page, 'WINDOW')).toHaveText('1');

    await stepButton(page, 'WINDOW', 'increase').click();
    await expect(countOf(page, 'WINDOW')).toHaveText('2');

    await openInteriorStep(page);
    await openElementsTab(page);
    await expect(countOf(page, 'WINDOW')).toHaveText('2');
    await expect(scene(page)).toHaveAttribute('data-openings', '3');

    await stepButton(page, 'WINDOW', 'decrease').click();
    await expect(countOf(page, 'WINDOW')).toHaveText('1');
    await expect(scene(page)).toHaveAttribute('data-openings', '2');

    await openObjectStep(page);
    await expect(countOf(page, 'WINDOW')).toHaveText('1');
  });

  test('turns the ceiling skirting off and adds a balcony block', async ({
    page,
  }) => {
    await allowSoftwareWebGl(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await openInteriorStep(page);
    await openElementsTab(page);
    await expect(scene(page)).toHaveAttribute(
      'data-finishes',
      DEFAULT_FINISHES,
    );
    await expect(scene(page)).toHaveAttribute('data-openings', '2');

    await ceilingSwitch(page).click();
    await expect(ceilingSwitch(page)).not.toBeChecked();
    await expect(scene(page)).toHaveAttribute(
      'data-finishes',
      'SKIRTING_FLOOR CASING WINDOW_SILL',
    );

    await expect(counter(page, 'BALCONY_BLOCK')).toHaveCount(0);
    await page
      .getByRole('combobox', { name: messagesOf().RoomElements.add })
      .selectOption({ label: nameOf('BALCONY_BLOCK') });
    await expect(counter(page, 'BALCONY_BLOCK')).toHaveCount(0);
    await page
      .getByRole('button', {
        name: messagesOf().RoomElements.addConfirm,
        exact: true,
      })
      .click();
    await expect(countOf(page, 'BALCONY_BLOCK')).toHaveText('1');
    await expect(scene(page)).toHaveAttribute('data-openings', '3');
  });

  test('refuses a window without space and keeps the placed openings', async ({
    page,
  }) => {
    await disableWebGl(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await openInteriorStep(page);
    await openElementsTab(page);
    const plan = page.locator('button[aria-current="true"]');
    await expect(plan.locator('[data-opening]')).toHaveCount(2);
    const initial = await planOpenings(plan);

    const refusal = counter(page, 'WINDOW').getByText(
      messagesOf().RoomElements.refusal.NO_SPACE,
    );
    let count = 1;
    let placed = initial;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await stepButton(page, 'WINDOW', 'increase').click();
      await expect
        .poll(
          async () =>
            (await refusal.isVisible()) ||
            (await countOf(page, 'WINDOW').textContent()) === String(count + 1),
        )
        .toBe(true);
      if (await refusal.isVisible()) break;
      count += 1;
      await expect(plan.locator('[data-opening]')).toHaveCount(count + 1);
      const next = await planOpenings(plan);
      expect(next).toEqual(expect.arrayContaining(placed));
      placed = next;
    }

    await expect(refusal).toBeVisible();
    expect(count).toBeGreaterThan(1);
    await expect(countOf(page, 'WINDOW')).toHaveText(String(count));
    await expect(plan.locator('[data-opening]')).toHaveCount(count + 1);
    expect(await planOpenings(plan)).toEqual(placed);
    expect(placed).toEqual(expect.arrayContaining(initial));
  });

  test('keeps the changed set and the reset across reloads', async ({
    page,
  }) => {
    await allowSoftwareWebGl(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await openInteriorStep(page);
    await openElementsTab(page);
    await stepButton(page, 'WINDOW', 'increase').click();
    await expect(countOf(page, 'WINDOW')).toHaveText('2');
    await stepButton(page, 'DOOR_INTERIOR', 'decrease').click();
    await expect(countOf(page, 'DOOR_INTERIOR')).toHaveText('0');
    await ceilingSwitch(page).click();
    await expect(ceilingSwitch(page)).not.toBeChecked();

    await page.reload();
    await expect(countOf(page, 'WINDOW')).toHaveText('2');
    await expect(countOf(page, 'DOOR_INTERIOR')).toHaveText('0');
    await expect(ceilingSwitch(page)).not.toBeChecked();
    await expect(scene(page)).toHaveAttribute('data-openings', '2');
    await expect(scene(page)).not.toHaveAttribute(
      'data-finishes',
      /SKIRTING_CEILING/,
    );

    const expectDefaults = async () => {
      await expect(countOf(page, 'WINDOW')).toHaveText('1');
      await expect(countOf(page, 'DOOR_INTERIOR')).toHaveText('1');
      await expect(ceilingSwitch(page)).toBeChecked();
      await expect(scene(page)).toHaveAttribute('data-openings', '2');
      await expect(scene(page)).toHaveAttribute(
        'data-finishes',
        DEFAULT_FINISHES,
      );
      await expect(resetButton(page)).toHaveAttribute('aria-disabled', 'true');
    };

    await resetButton(page).click();
    await expectDefaults();

    await page.reload();
    await expectDefaults();
  });

  test('has no axe violations and no overflow on a phone', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await openInteriorStep(page);
    await page
      .getByRole('button', { name: messagesOf().ChosenList.openPicker })
      .click();
    const sheet = page.getByRole('dialog');
    await openElementsTab(page);
    await expect(
      sheet.getByRole('button', { name: messagesOf().RoomElements.reset }),
    ).toBeVisible();
    await expect(countOf(page, 'WINDOW')).toHaveText('1');

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target.join(' ')),
      })),
    ).toEqual([]);

    const expectPanelFits = () =>
      expect
        .poll(() =>
          sheet
            .getByRole('tabpanel')
            .evaluate((panel) =>
              [panel, ...panel.querySelectorAll('*')]
                .filter(
                  (element) =>
                    element.getBoundingClientRect().right >
                    document.documentElement.clientWidth + 0.5,
                )
                .map((element) => element.outerHTML.slice(0, 80)),
            ),
        )
        .toEqual([]);

    await page.setViewportSize({ width: 360, height: 740 });
    await expect(countOf(page, 'WINDOW')).toBeVisible();
    await expect
      .poll(async () => {
        const { scrollWidth, clientWidth, offenders } = await overflowOf(page);
        return { extra: Math.max(scrollWidth - clientWidth, 0), offenders };
      })
      .toEqual({ extra: 0, offenders: [] });
    await expectPanelFits();

    await page.setViewportSize({ width: 320, height: 740 });
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await expect(page.locator('html')).toHaveCSS('font-size', '32px');
    await expectPanelFits();
  });
});
