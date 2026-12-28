import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { DRAFT_VERSION } from '@/lib/draft/migrate';
import { THEME_STORAGE_KEY } from '@/lib/theme/constants';
import { DRAFT_STORAGE_KEY } from '@/stores/draft';
import { makeInteriorDraft } from '@/test/fixtures';
import { disableWebGl } from './fixtures/webgl';
import { catalogs, type Locale, press, tabTo } from './keyboard';
import { installMockApi, isLive } from './mock-api';

const WINDOW = 'default:WINDOW:1';
const DOOR = 'default:DOOR_INTERIOR:1';
const ROOM = { roomTypeCode: 'BEDROOM', lengthM: 4, widthM: 3.5, heightM: 2.7 };

type Placement = { wall: string; offsetMm: number; bottomMm: number };
type Point = { x: number; y: number };

const messagesOf = () => catalogs[test.info().project.name as Locale];

async function seedBedroomOnce(page: Page) {
  const draft = makeInteriorDraft();
  const [first] = draft.rooms;
  await page.addInitScript(
    ([key, value]) => {
      if (window.localStorage.getItem(key) === null) {
        window.localStorage.setItem(key, value);
      }
    },
    [
      DRAFT_STORAGE_KEY,
      JSON.stringify({
        state: { ...draft, rooms: [{ ...first, ...ROOM, elements: null }] },
        version: DRAFT_VERSION,
      }),
    ] as const,
  );
}

const storedRoom = (page: Page) =>
  page.evaluate((key) => {
    const { state } = JSON.parse(window.localStorage.getItem(key) ?? '{}');
    return state.rooms[0];
  }, DRAFT_STORAGE_KEY);

async function placementOf(
  page: Page,
  clientId: string,
): Promise<Placement | undefined> {
  const { elements } = await storedRoom(page);
  return elements?.find(
    (element: { clientId: string }) => element.clientId === clientId,
  )?.placement;
}

const editor = (page: Page) =>
  page.getByRole('dialog', { name: messagesOf().OpeningsEditor.title });

const opening = (page: Page, clientId: string) =>
  editor(page).locator(`[data-opening-id="${clientId}"]`);

const distanceField = (page: Page) =>
  editor(page).getByRole('textbox', {
    name: messagesOf().OpeningsEditor.distance.split('{next}')[0],
  });

const sizeField = (page: Page, name: 'width' | 'height' | 'bottom') =>
  editor(page).getByRole('textbox', {
    name: messagesOf().OpeningsEditor[name],
  });

async function applySize(
  page: Page,
  name: 'width' | 'height' | 'bottom',
  value: string,
) {
  await sizeField(page, name).fill(value);
  await sizeField(page, name).press('Enter');
}

const status = (page: Page) => editor(page).getByRole('status');

async function pressTimes(page: Page, key: string, times: number) {
  for (let count = 0; count < times; count += 1) {
    await page.keyboard.press(key);
  }
}

const totalOf = (page: Page) =>
  page
    .getByText(messagesOf().Configurator.totalLabel, { exact: true })
    .filter({ visible: true })
    .first()
    .locator('xpath=following-sibling::b')
    .innerText();

async function setRoomSides(page: Page, lengthM: number, widthM: number) {
  await page.goto(`/${test.info().project.name}/configurator/object`);
  const { rooms } = messagesOf().ObjectStep;
  await page.getByLabel(rooms.length, { exact: true }).fill(String(lengthM));
  await page.getByLabel(rooms.width, { exact: true }).fill(String(widthM));
  await page.getByLabel(rooms.width, { exact: true }).blur();
  await expect
    .poll(async () => {
      const room = await storedRoom(page);
      return [room.lengthM, room.widthM];
    })
    .toEqual([lengthM, widthM]);
}

const openStep = (page: Page) =>
  page.goto(`/${test.info().project.name}/configurator/interior`);

const openElementsTab = (page: Page) =>
  page.getByRole('tab', { name: messagesOf().RoomElements.tab }).click();

async function openEditor(page: Page) {
  await page
    .getByRole('button', { name: messagesOf().RoomElements.arrange })
    .click();
  await expect(opening(page, WINDOW)).toBeVisible();
}

const closeEditor = (page: Page) =>
  editor(page)
    .getByRole('button', { name: messagesOf().OpeningsEditor.close })
    .click();

async function centreOf(target: Locator): Promise<Point> {
  const box = await target.boundingBox();
  if (!box) throw new Error('the element is not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function planPoint(page: Page, { x, y }: Point): Promise<Point> {
  const box = await editor(page).locator('[data-plan-area]').boundingBox();
  if (!box) throw new Error('the plan is not visible');
  return { x: box.x + box.width * x, y: box.y + box.height * y };
}

async function drag(page: Page, target: Locator, to: Point) {
  const from = await centreOf(target);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
}

async function touchDrag(page: Page, from: Point, to: Point) {
  const client = await page.context().newCDPSession(page);
  const steps = 10;
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [from],
  });
  for (let step = 1; step <= steps; step += 1) {
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          x: from.x + ((to.x - from.x) * step) / steps,
          y: from.y + ((to.y - from.y) * step) / steps,
        },
      ],
    });
  }
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
}

test.describe('arranging the openings', () => {
  test.skip(isLive(), 'relies on the mocked catalog');

  test.beforeEach(async ({ page }) => {
    await disableWebGl(page);
    await installMockApi(page.context());
    await seedBedroomOnce(page);
  });

  test('moves the window to another wall and keeps it after a reload', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openStep(page);
    await openElementsTab(page);
    const { selections } = await storedRoom(page);
    await openEditor(page);

    await drag(
      page,
      opening(page, WINDOW),
      await planPoint(page, { x: 1, y: 0.5 }),
    );
    await expect(opening(page, WINDOW)).toHaveAttribute('data-wall', 'C');
    expect(await placementOf(page, WINDOW)).toBeUndefined();
    await page.mouse.up();
    await expect
      .poll(async () => (await placementOf(page, WINDOW))?.wall)
      .toBe('C');

    await distanceField(page).fill('60');
    await distanceField(page).press('Enter');
    await expect
      .poll(() => placementOf(page, WINDOW))
      .toEqual({ wall: 'C', offsetMm: 600, bottomMm: 850 });
    expect(await placementOf(page, DOOR)).toEqual({
      wall: 'A',
      offsetMm: 100,
      bottomMm: 0,
    });

    await closeEditor(page);
    await expect(editor(page)).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: messagesOf().RoomElements.arrange }),
    ).toBeFocused();

    const place = messagesOf()
      .RoomPreview.elements.offset.replace(
        '{wall}',
        messagesOf().RoomPreview.walls.C,
      )
      .replace('{distance}', '60')
      .replace('{next}', messagesOf().RoomPreview.walls.B);
    const expectNewPlace = async () => {
      const plan = page.locator('button[aria-current="true"]');
      await expect(
        plan.locator('[data-opening="WINDOW"][data-wall="C"]'),
      ).toHaveCount(1);
      await expect(
        plan.locator('[data-opening="DOOR_INTERIOR"][data-wall="A"]'),
      ).toHaveCount(1);
      await expect(page.locator('body')).toContainText(place);
    };
    await expectNewPlace();

    await page.reload();
    await expectNewPlace();
    expect((await storedRoom(page)).selections).toEqual(selections);
  });

  test('stops the window beside the door and refuses a taken distance', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openStep(page);
    await openElementsTab(page);
    await openEditor(page);

    await drag(
      page,
      opening(page, WINDOW),
      await centreOf(opening(page, DOOR)),
    );
    await page.mouse.up();
    const beside = { wall: 'A', offsetMm: 1200, bottomMm: 850 };
    await expect.poll(() => placementOf(page, WINDOW)).toEqual(beside);

    await distanceField(page).fill('50');
    await distanceField(page).press('Enter');
    await expect(distanceField(page)).toHaveAccessibleDescription(
      new RegExp(
        messagesOf().OpeningsEditor.noSpaceHere.replace('{distance}', '120'),
      ),
    );
    expect(await placementOf(page, WINDOW)).toEqual(beside);
  });

  test('sizes the window and keeps the size through a smaller room', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openStep(page);
    await openElementsTab(page);
    const { selections } = await storedRoom(page);
    const total = await totalOf(page);
    expect(total).toMatch(/[1-9]/);
    await openEditor(page);
    await opening(page, WINDOW).click();

    await applySize(page, 'width', '180');
    await applySize(page, 'height', '140');
    await applySize(page, 'bottom', '80');
    const sized = {
      placement: { wall: 'B', offsetMm: 1100, bottomMm: 800 },
      size: { widthMm: 1800, heightMm: 1400 },
    };
    const storedWindow = async () =>
      (await storedRoom(page)).elements?.find(
        (element: { clientId: string }) => element.clientId === WINDOW,
      );
    await expect.poll(storedWindow).toMatchObject(sized);

    await applySize(page, 'width', '300');
    await expect(sizeField(page, 'width')).toHaveAccessibleDescription(
      new RegExp(
        messagesOf()
          .OpeningsEditor.outOfRange.replace('{min}', '60')
          .replace('{max}', '240'),
      ),
    );
    expect(await storedWindow()).toMatchObject(sized);

    await closeEditor(page);
    const sill = messagesOf().RoomPreview.elements.sill.replace(
      '{height}',
      '80',
    );
    await expect(page.locator('body')).toContainText('180 × 140');
    await expect(page.locator('body')).toContainText(sill);
    expect(await totalOf(page)).toBe(total);

    await setRoomSides(page, 1.5, 1.5);
    await openStep(page);
    await openElementsTab(page);
    await page
      .getByRole('button', { name: messagesOf().RoomElements.arrange })
      .click();
    const skipped = editor(page).getByRole('button', {
      name: messagesOf().RoomPreview.elements.reason.NO_SPACE,
    });
    await expect(skipped).toHaveCount(1);
    await expect(opening(page, WINDOW)).toHaveCount(0);
    expect(await storedWindow()).toMatchObject(sized);

    await setRoomSides(page, ROOM.lengthM, ROOM.widthM);
    await openStep(page);
    await openElementsTab(page);
    await openEditor(page);
    await expect(opening(page, WINDOW)).toHaveAttribute('data-wall', 'B');
    await opening(page, WINDOW).click();
    await expect(distanceField(page)).toHaveValue('110');
    await expect(sizeField(page, 'width')).toHaveValue('180');
    await closeEditor(page);
    await expect.poll(() => totalOf(page)).toBe(total);
    expect((await storedRoom(page)).selections).toEqual(selections);
  });

  test('arranges the door with the keyboard alone', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openStep(page);
    const { OpeningsEditor, RoomElements, RoomPreview } = messagesOf();
    const { walls } = RoomPreview;
    const elementsTab = page.getByRole('tab', { name: RoomElements.tab });
    await tabTo(page, page.getByRole('tab', { selected: true }).first());
    await expect(async () => {
      await page.keyboard.press('ArrowRight');
      await expect(elementsTab).toBeFocused({ timeout: 200 });
    }).toPass();
    await page.keyboard.press('Enter');
    await press(page, RoomElements.arrange);

    const door = opening(page, DOOR);
    await tabTo(page, door);
    await page.keyboard.press('Enter');
    await tabTo(
      page,
      editor(page).getByRole('combobox', { name: OpeningsEditor.wall }),
    );
    await page.keyboard.press('Space');
    await pressTimes(page, 'ArrowDown', 2);
    await page.keyboard.press('Enter');
    await expect(door).toHaveAttribute('data-wall', 'C');
    await expect(status(page)).toContainText(walls.C);

    await tabTo(page, door);
    await pressTimes(page, 'ArrowDown', 6);
    await page.keyboard.press('Shift+ArrowDown');
    await expect
      .poll(() => placementOf(page, DOOR))
      .toEqual({ wall: 'C', offsetMm: 410, bottomMm: 0 });
    const place = OpeningsEditor.opening
      .split('{name}')[1]
      .replace('{wall}', walls.C)
      .replace('{distance}', '41')
      .replace('{next}', walls.B);
    await expect(status(page)).toContainText(place);

    await pressTimes(page, 'ArrowUp', 8);
    await expect(
      status(page).getByText(
        OpeningsEditor.atCorner.replace('{next}', walls.B),
      ),
    ).toBeVisible();
    await expect(door).toBeFocused();
    await expect
      .poll(async () => (await placementOf(page, DOOR))?.offsetMm)
      .toBe(100);

    await page.keyboard.press('Escape');
    await expect(editor(page)).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: RoomElements.arrange }),
    ).toBeFocused();
  });

  for (const theme of ['light', 'dark'] as const) {
    for (const width of [390, 1280]) {
      test(`has no axe violations in ${theme} theme at ${width}px`, async ({
        page,
      }) => {
        await page.addInitScript(
          ([key, value]) => window.localStorage.setItem(key, value),
          [THEME_STORAGE_KEY, theme] as const,
        );
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width, height: 900 });
        await openStep(page);
        if (width < 768) {
          await page
            .getByRole('button', { name: messagesOf().ChosenList.openPicker })
            .click();
        }
        await openElementsTab(page);
        await openEditor(page);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await opening(page, DOOR).press('ArrowDown');
        await expect(status(page)).toHaveText(/./);

        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(
          violations.map(({ id, nodes }) => ({
            id,
            targets: nodes.map(({ target }) => target.join(' ')),
          })),
        ).toEqual([]);
      });
    }
  }

  test.describe('by touch', () => {
    test.use({ hasTouch: true });

    test('drags an opening and scrolls elsewhere', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 420 });
      await openStep(page);
      await page
        .getByRole('button', { name: messagesOf().ChosenList.openPicker })
        .click();
      await openElementsTab(page);
      await openEditor(page);
      await opening(page, WINDOW).click();
      await expect(distanceField(page)).toBeVisible();
      const scrolled = () =>
        editor(page).evaluate((dialog) =>
          Math.max(
            ...[...dialog.querySelectorAll('*')].map((item) => item.scrollTop),
          ),
        );
      expect(await scrolled()).toBe(0);

      await touchDrag(
        page,
        await centreOf(opening(page, WINDOW)),
        await planPoint(page, { x: 1, y: 0.5 }),
      );
      await expect
        .poll(async () => (await placementOf(page, WINDOW))?.wall)
        .toBe('C');
      expect(await scrolled()).toBe(0);
      const placed = await placementOf(page, WINDOW);

      const middle = await planPoint(page, { x: 0.5, y: 0.8 });
      await touchDrag(page, middle, { x: middle.x, y: middle.y - 120 });
      await expect.poll(scrolled).toBeGreaterThan(0);
      expect(await placementOf(page, WINDOW)).toEqual(placed);
    });
  });
});
