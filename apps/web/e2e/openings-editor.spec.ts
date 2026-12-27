import { expect, type Locator, type Page, test } from '@playwright/test';
import { DRAFT_VERSION } from '@/lib/draft/migrate';
import { DRAFT_STORAGE_KEY } from '@/stores/draft';
import { makeInteriorDraft } from '@/test/fixtures';
import { disableWebGl } from './fixtures/webgl';
import { catalogs, type Locale } from './keyboard';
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

const distanceField = (page: Page) => editor(page).getByRole('textbox');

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
    await expect(
      editor(page).getByText(
        messagesOf().OpeningsEditor.noSpaceHere.replace('{distance}', '120'),
      ),
    ).toBeVisible();
    expect(await placementOf(page, WINDOW)).toEqual(beside);
  });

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
