import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminSessionProvider } from '@/features/admin/session';
import { api } from '@/lib/api/client';
import { resetWarmup, useWarmup } from '@/lib/warmup';
import { axe } from '@/test/axe';
import { makeAdminRoomTypes } from '@/test/fixtures/admin/catalog';
import { adminErrors } from '@/test/fixtures/admin/errors';
import { adminIds } from '@/test/fixtures/admin/ids';
import { makeAdminMe } from '@/test/fixtures/admin/me';
import {
  makeAdminProduct,
  makeAdminProductRow,
  makeArchivedProduct,
  makeProductInStyle,
} from '@/test/fixtures/admin/products';
import { makeAdminStyle } from '@/test/fixtures/admin/styles';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { setViewport } from '@/test/viewports';
import en from '../../../../../messages/en.json';
import uk from '../../../../../messages/uk.json';
import { DefaultMaterialsMatrix } from './DefaultMaterialsMatrix';

vi.setConfig({ testTimeout: 30_000 });

vi.mock('@/lib/api/client', () => ({
  api: {
    GET: vi.fn(),
    POST: vi.fn(),
    PATCH: vi.fn(),
    PUT: vi.fn(),
    DELETE: vi.fn(),
  },
}));

const get = vi.mocked(api.GET) as unknown as ReturnType<typeof vi.fn>;
const put = vi.mocked(api.PUT) as unknown as ReturnType<typeof vi.fn>;

const catalogs = { en, uk };
const ok = (data: unknown) => ({ data, response: { status: 200 } });
const putUrl = '/api/v1/admin/styles/{id}/default-materials';
const productsUrl = '/api/v1/admin/products';

const walnut = makeAdminProduct({
  id: adminIds.products.textured,
  name: { en: 'Walnut Plank', uk: 'Горіхова дошка' },
});
const productCatalog = [
  makeAdminProduct(),
  walnut,
  makeAdminProduct({
    id: adminIds.products.draftTile,
    name: { en: 'Draft Floor', uk: 'Чернетка підлоги' },
    status: 'DRAFT',
  }),
  makeArchivedProduct({ categoryId: adminIds.categories.flooring }),
  makeProductInStyle(),
];

type ProductsQuery = Record<string, string | undefined>;

function mockGets(extra = 0) {
  get.mockImplementation(
    (path: string, options?: { params?: { query?: ProductsQuery } }) => {
      if (path === '/api/v1/admin/room-types') {
        return Promise.resolve(ok(makeAdminRoomTypes()));
      }
      if (path === productsUrl) {
        const query = options?.params?.query ?? {};
        const needle = query.q?.toLowerCase();
        const items = productCatalog
          .filter(
            (product) =>
              (!query.categoryId || product.categoryId === query.categoryId) &&
              (!query.status || product.status === query.status) &&
              (!needle || product.name.en.toLowerCase().includes(needle)),
          )
          .map(makeAdminProductRow);
        return Promise.resolve(
          ok({ items, page: 1, pageSize: 100, total: items.length + extra }),
        );
      }
      return Promise.resolve(ok(makeAdminMe()));
    },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  resetWarmup();
  useWarmup.setState({ server: 'ready' });
});

describe.each(forEachLocale)('DefaultMaterialsMatrix (%s)', (locale) => {
  const lang = locale as 'en' | 'uk';
  const t = catalogs[lang].AdminStyles;
  const roomTypes = makeAdminRoomTypes().items;
  const livingName = roomTypes.find((item) => item.code === 'LIVING_ROOM')
    ?.name[lang] as string;
  const bedroomName = roomTypes.find((item) => item.code === 'BEDROOM')?.name[
    lang
  ] as string;
  const style = makeAdminStyle();
  const floorName = style.pairs[0].categoryName[lang];
  const ceilingName = style.pairs[2].categoryName[lang];

  const currentRevision = () => style.revision;

  const renderMatrix = (extra = 0) => {
    mockGets(extra);
    const onSaved = vi.fn();
    const onStale = vi.fn();
    const view = renderWithProviders(
      <AdminSessionProvider>
        <DefaultMaterialsMatrix
          styleId={style.id}
          revision={currentRevision}
          pairs={style.pairs}
          onSaved={onSaved}
          onStale={onStale}
        />
      </AdminSessionProvider>,
      { locale, url: `/admin/styles/${style.id}` },
    );
    return { ...view, onSaved, onStale };
  };
  const cell = (room: string, category: string) =>
    screen.findByRole('button', { name: new RegExp(`${room}, ${category}:`) });
  const openFloor = async () => {
    fireEvent.click(await cell(livingName, floorName));
    return screen.findByRole('dialog');
  };

  describe('wide screen', () => {
    beforeEach(() => setViewport(1280));

    it('shows the chosen products and Not set for empty cells, axe clean', async () => {
      const { container } = renderMatrix();
      expect(await cell(livingName, floorName)).toHaveTextContent(
        style.pairs[0].productName?.[lang] as string,
      );
      expect(await cell(livingName, ceilingName)).toHaveTextContent(
        t.matrix.notSet,
      );
      expect(screen.getByRole('table')).toBeInTheDocument();
      expect(await axe(container)).toHaveNoViolations();
    });

    it('warns about an archived or unpublished default product only', async () => {
      renderMatrix();
      expect(await cell(bedroomName, floorName)).toHaveTextContent(
        t.matrix.unavailable,
      );
      expect(await cell(livingName, floorName)).not.toHaveTextContent(
        t.matrix.unavailable,
      );
    });

    it('lists only published products of the category with thumbnails and search', async () => {
      renderMatrix();
      const dialog = await openFloor();
      await within(dialog).findByRole('button', {
        name: new RegExp(walnut.name[lang]),
      });
      expect(get).toHaveBeenCalledWith(productsUrl, {
        params: {
          query: {
            categoryId: adminIds.categories.flooring,
            status: 'PUBLISHED',
            pageSize: 100,
          },
        },
      });
      expect(
        within(dialog).queryByText(/Draft Floor|Чернетка підлоги/),
      ).not.toBeInTheDocument();
      expect(
        within(dialog).queryByText(/Retired Decor Panel|Знятий з виробництва/),
      ).not.toBeInTheDocument();
      expect(dialog.querySelectorAll('img').length).toBeGreaterThan(0);

      fireEvent.change(within(dialog).getByRole('searchbox'), {
        target: { value: 'walnut' },
      });
      await waitFor(() =>
        expect(get).toHaveBeenCalledWith(productsUrl, {
          params: {
            query: {
              categoryId: adminIds.categories.flooring,
              status: 'PUBLISHED',
              q: 'walnut',
              pageSize: 100,
            },
          },
        }),
      );
      await waitFor(() =>
        expect(
          within(dialog).queryByText(/Oak Natural Laminate|Ламінат Дуб/),
        ).not.toBeInTheDocument(),
      );
    });

    it('tells the admin when the category has more products than shown', async () => {
      renderMatrix(120);
      const dialog = await openFloor();
      const hint = t.picker.truncated
        .replace(/\./g, '\\.')
        .replace('{shown}', '\\d+')
        .replace('{total}', '12\\d');
      expect(
        await within(dialog).findByText(new RegExp(hint)),
      ).toBeInTheDocument();
    });

    it('saves the picked product with a PUT that carries the revision', async () => {
      put.mockResolvedValue(ok(makeAdminStyle({ revision: 'next-revision' })));
      const { onSaved } = renderMatrix();
      const dialog = await openFloor();
      fireEvent.click(
        await within(dialog).findByRole('button', {
          name: new RegExp(walnut.name[lang]),
        }),
      );
      await waitFor(() =>
        expect(put).toHaveBeenCalledWith(putUrl, {
          params: { path: { id: style.id } },
          body: {
            items: [
              {
                roomTypeId: adminIds.roomTypes.LIVING_ROOM,
                categoryId: adminIds.categories.flooring,
                productId: walnut.id,
              },
            ],
            revision: style.revision,
          },
        }),
      );
      await waitFor(() =>
        expect(onSaved).toHaveBeenCalledWith('next-revision', style.revision),
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
    });

    it('closes without saving when the current product is picked again', async () => {
      renderMatrix();
      const dialog = await openFloor();
      fireEvent.click(
        await within(dialog).findByRole('button', {
          name: new RegExp(style.pairs[0].productName?.[lang] as string),
        }),
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      expect(put).not.toHaveBeenCalled();
    });

    it('keeps another open picker when an earlier save finishes late', async () => {
      let finish: (value: unknown) => void = () => {};
      put.mockReturnValue(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      renderMatrix();
      const first = await openFloor();
      fireEvent.click(
        await within(first).findByRole('button', { name: t.picker.clear }),
      );
      await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
      fireEvent.click(
        within(first).getByRole('button', { name: t.picker.close }),
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
      fireEvent.click(await cell(livingName, ceilingName));
      await screen.findByRole('dialog');
      finish(ok(makeAdminStyle({ revision: 'late' })));
      await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('reports a failed save after the picker was closed', async () => {
      let fail: (value: unknown) => void = () => {};
      put.mockReturnValue(
        new Promise((resolve) => {
          fail = resolve;
        }),
      );
      renderMatrix();
      const dialog = await openFloor();
      fireEvent.click(
        await within(dialog).findByRole('button', { name: t.picker.clear }),
      );
      await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
      fireEvent.click(
        within(dialog).getByRole('button', { name: t.picker.close }),
      );
      const failure = adminErrors.staleRevision();
      fail({ error: failure.body, response: { status: failure.status } });
      expect(
        await screen.findByText(new RegExp(`${livingName}, ${floorName}:`), {
          selector: '[role="alert"] *, [role="alert"]',
        }),
      ).toBeInTheDocument();
    });

    it('sends one write when a product is clicked twice quickly', async () => {
      put.mockResolvedValue(ok(makeAdminStyle()));
      renderMatrix();
      const dialog = await openFloor();
      const option = await within(dialog).findByRole('button', {
        name: new RegExp(walnut.name[lang]),
      });
      fireEvent.click(option);
      fireEvent.click(option);
      await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(put).toHaveBeenCalledTimes(1);
    });

    it('clears a cell by sending a null product', async () => {
      put.mockResolvedValue(ok(makeAdminStyle()));
      renderMatrix();
      const dialog = await openFloor();
      fireEvent.click(
        await within(dialog).findByRole('button', { name: t.picker.clear }),
      );
      await waitFor(() =>
        expect(put).toHaveBeenCalledWith(putUrl, {
          params: { path: { id: style.id } },
          body: {
            items: [
              {
                roomTypeId: adminIds.roomTypes.LIVING_ROOM,
                categoryId: adminIds.categories.flooring,
                productId: null,
              },
            ],
            revision: style.revision,
          },
        }),
      );
    });

    it('keeps the panel open and reports a stale revision when the save is rejected', async () => {
      const failure = adminErrors.staleRevision();
      put.mockResolvedValue({
        error: failure.body,
        response: { status: failure.status },
      });
      const { onStale } = renderMatrix();
      const dialog = await openFloor();
      fireEvent.click(
        await within(dialog).findByRole('button', { name: t.picker.clear }),
      );
      expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(onStale).toHaveBeenCalledTimes(1);
    });
  });

  describe('phone', () => {
    beforeEach(() => setViewport(390));

    it('shows a room type select with the categories of the chosen room type', async () => {
      renderMatrix();
      const select = await screen.findByLabelText(t.matrix.roomType);
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(await cell(livingName, floorName)).toBeInTheDocument();
      expect(
        screen.queryByRole('button', {
          name: new RegExp(`${bedroomName}, ${floorName}:`),
        }),
      ).not.toBeInTheDocument();

      fireEvent.change(select, {
        target: { value: adminIds.roomTypes.BEDROOM },
      });
      expect(await cell(bedroomName, floorName)).toHaveTextContent(
        t.matrix.unavailable,
      );
      expect(
        screen.queryByRole('button', {
          name: new RegExp(`${livingName}, ${floorName}:`),
        }),
      ).not.toBeInTheDocument();
    });
  });
});
