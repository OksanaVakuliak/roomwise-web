'use client';

import type { Announcements } from '@dnd-kit/core';
import { useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import {
  Button,
  ColorField,
  DataTable,
  type DataTableColumn,
  type DataTableSort,
  DemoBanner,
  DisabledReason,
  EmptyState,
  FilterBar,
  ImageUploader,
  type ImageUploaderItem,
  LocalizedField,
  type LocalizedValue,
  MoneyField,
  Pagination,
  SearchField,
  Select,
  SortableList,
  StatusBadge,
  type StatusBadgeStatus,
  TexturePreview,
  ToastRegion,
  type ToastRegionItem,
  type ToastVariant,
} from '@/components/ui';
import styles from './AdminUiSection.module.css';

const STATUSES: readonly StatusBadgeStatus[] = [
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED',
  'NEW',
  'IN_PROGRESS',
  'DONE',
  'REJECTED',
  'SPAM',
];

type MaterialRow = {
  id: string;
  name: 'oak' | 'vinyl' | 'tile';
  status: StatusBadgeStatus;
  priceCents: number;
};

const ROWS: readonly MaterialRow[] = [
  { id: 'oak', name: 'oak', status: 'PUBLISHED', priceCents: 1420 },
  { id: 'vinyl', name: 'vinyl', status: 'DRAFT', priceCents: 1980 },
  { id: 'tile', name: 'tile', status: 'ARCHIVED', priceCents: 2250 },
];

const TOAST_VARIANTS: readonly ToastVariant[] = ['info', 'success', 'error'];
const SORT_KEYS = ['a', 'b', 'c', 'd'] as const;
const RESET_AT = '2026-12-31T09:00:00Z';
const PAGE_COUNT = 12;

const SWATCHES = ['%23b98a4e', '%234e8ab9', '%238ab94e'];
const sample = (index: number) =>
  `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'><rect width='40' height='40' fill='${SWATCHES[index % SWATCHES.length]}'/><path d='M0 10H40M0 20H40M0 30H40' stroke='%231d2a31' stroke-width='1.5'/></svg>`;

const INITIAL_IMAGES: ImageUploaderItem[] = [
  {
    localId: 'one',
    previewUrl: sample(0),
    progress: 100,
    state: 'done',
    primary: true,
  },
  {
    localId: 'two',
    previewUrl: sample(1),
    progress: 45,
    state: 'uploading',
    primary: false,
  },
  {
    localId: 'three',
    previewUrl: sample(2),
    progress: 0,
    state: 'error',
    primary: false,
    errorText: 'error',
  },
];

const getRowKey = (row: MaterialRow) => row.id;
const getSortKey = (key: string) => key;
const BYTES_PER_MEGABYTE = 1_048_576;

function Cell({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <div className={styles.cell}>
      <p className={styles.caption}>{caption}</p>
      {children}
    </div>
  );
}

function TableDemo() {
  const t = useTranslations('ShowcaseAdminUi');
  const [sort, setSort] = useState<DataTableSort>({ key: 'name', dir: 'asc' });
  const [opened, setOpened] = useState<string | null>(null);

  const rows = useMemo(() => {
    const sorted = [...ROWS].sort((a, b) =>
      sort.key === 'price'
        ? a.priceCents - b.priceCents
        : t(`table.names.${a.name}`).localeCompare(t(`table.names.${b.name}`)),
    );
    return sort.dir === 'asc' ? sorted : sorted.reverse();
  }, [sort, t]);

  const columns: DataTableColumn<MaterialRow>[] = [
    {
      key: 'name',
      header: t('table.name'),
      label: t('table.name'),
      cell: (row) => t(`table.names.${row.name}`),
      rowHeader: true,
      sortable: true,
    },
    {
      key: 'status',
      header: t('table.status'),
      label: t('table.status'),
      cell: (row) => (
        <StatusBadge status={row.status} label={t(`statuses.${row.status}`)} />
      ),
    },
    {
      key: 'price',
      header: t('table.price'),
      label: t('table.price'),
      cell: (row) => (row.priceCents / 100).toFixed(2),
      numeric: true,
      sortable: true,
    },
  ];

  const handleRowClick = useCallback(
    (row: MaterialRow) => setOpened(t(`table.names.${row.name}`)),
    [t],
  );

  return (
    <div className={styles.stack}>
      <DataTable
        caption={t('table.caption')}
        columns={columns}
        rows={rows}
        getRowKey={getRowKey}
        layout="auto"
        sort={sort}
        onSortChange={setSort}
        onRowClick={handleRowClick}
      />
      <p aria-live="polite">
        {opened ? t('table.opened', { name: opened }) : ''}
      </p>
      <DataTable
        caption={t('table.captionEmpty')}
        columns={columns}
        rows={[]}
        getRowKey={getRowKey}
        layout="auto"
        empty={
          <EmptyState
            icon="info"
            title={t('table.emptyTitle')}
            text={t('table.emptyText')}
          />
        }
      />
    </div>
  );
}

function PaginationDemo() {
  const t = useTranslations('ShowcaseAdminUi');
  const [page, setPage] = useState(6);
  const [short, setShort] = useState(1);
  const getPageLabel = useCallback(
    (value: number) => t('pagination.page', { page: value }),
    [t],
  );

  return (
    <div className={styles.stack}>
      <Cell caption={t('pagination.many')}>
        <Pagination
          page={page}
          pageCount={PAGE_COUNT}
          onPageChange={setPage}
          label={t('pagination.label')}
          prevLabel={t('pagination.prev')}
          nextLabel={t('pagination.next')}
          getPageLabel={getPageLabel}
        />
      </Cell>
      <Cell caption={t('pagination.few')}>
        <Pagination
          page={short}
          pageCount={3}
          onPageChange={setShort}
          label={t('pagination.shortLabel')}
          prevLabel={t('pagination.prev')}
          nextLabel={t('pagination.next')}
          getPageLabel={getPageLabel}
        />
      </Cell>
    </div>
  );
}

function SearchDemo() {
  const t = useTranslations('ShowcaseAdminUi');
  const [query, setQuery] = useState('');
  const [floor, setFloor] = useState('');
  const reset = useCallback(() => setFloor(''), []);
  const changeFloor = useCallback(
    (event: { target: { value: string } }) => setFloor(event.target.value),
    [],
  );

  return (
    <div className={styles.stack}>
      <SearchField
        label={t('search.label')}
        placeholder={t('search.placeholder')}
        clearLabel={t('search.clear')}
        onSearch={setQuery}
      />
      <p aria-live="polite">{query ? t('search.result', { query }) : ''}</p>
      <FilterBar
        onReset={reset}
        resetLabel={t('filter.reset')}
        toggleLabel={t('filter.toggle')}
      >
        <Select
          label={t('filter.floor')}
          placeholder={t('filter.any')}
          value={floor}
          onChange={changeFloor}
        >
          <option value="oak">{t('table.names.oak')}</option>
          <option value="vinyl">{t('table.names.vinyl')}</option>
          <option value="tile">{t('table.names.tile')}</option>
        </Select>
      </FilterBar>
    </div>
  );
}

function ToastDemo() {
  const t = useTranslations('ShowcaseAdminUi');
  const [toasts, setToasts] = useState<readonly ToastRegionItem[]>([]);

  const show = useCallback(
    (variant: ToastVariant) =>
      setToasts((current) =>
        current.some((item) => item.id === variant)
          ? current
          : [
              ...current,
              { id: variant, variant, message: t(`toast.${variant}Text`) },
            ],
      ),
    [t],
  );
  const showInfo = useCallback(() => show('info'), [show]);
  const showSuccess = useCallback(() => show('success'), [show]);
  const showError = useCallback(() => show('error'), [show]);
  const handlers = {
    info: showInfo,
    success: showSuccess,
    error: showError,
  };
  const dismiss = useCallback(
    (id: string) =>
      setToasts((current) => current.filter((item) => item.id !== id)),
    [],
  );

  return (
    <div className={styles.toasts}>
      <p className={styles.row}>
        {TOAST_VARIANTS.map((variant) => (
          <Button key={variant} kind="outline" onClick={handlers[variant]}>
            {t(`toast.${variant}Button`)}
          </Button>
        ))}
      </p>
      <ToastRegion
        toasts={toasts}
        onDismiss={dismiss}
        label={t('toast.label')}
        dismissLabel={t('toast.dismiss')}
      />
    </div>
  );
}

function LocalizedDemo() {
  const t = useTranslations('ShowcaseAdminUi');
  const [name, setName] = useState<LocalizedValue>({
    en: t('localized.enValue'),
    uk: t('localized.ukValue'),
  });
  const [draft, setDraft] = useState<LocalizedValue>({
    en: t('localized.enValue'),
    uk: '',
  });
  const [note, setNote] = useState<LocalizedValue>({ en: '', uk: '' });
  const languageLabels = { en: t('localized.en'), uk: t('localized.uk') };
  const noop = useCallback(() => undefined, []);
  const requiredForPublishLabel = t('localized.requiredForPublish');

  return (
    <div className={styles.stack}>
      <Cell caption={t('states.filled')}>
        <LocalizedField
          label={t('localized.label')}
          value={name}
          onChange={setName}
          languageLabels={languageLabels}
          requiredForPublishLabel={requiredForPublishLabel}
        />
      </Cell>
      <Cell caption={t('localized.missing')}>
        <LocalizedField
          label={t('localized.label')}
          value={draft}
          onChange={setDraft}
          languageLabels={languageLabels}
          requiredForPublishLabel={requiredForPublishLabel}
          requiredForPublish
        />
      </Cell>
      <Cell caption={t('localized.multiline')}>
        <LocalizedField
          label={t('localized.description')}
          value={note}
          onChange={setNote}
          languageLabels={languageLabels}
          requiredForPublishLabel={requiredForPublishLabel}
          multiline
          rows={3}
        />
      </Cell>
      <Cell caption={t('states.error')}>
        <LocalizedField
          label={t('localized.label')}
          value={draft}
          onChange={noop}
          languageLabels={languageLabels}
          requiredForPublishLabel={requiredForPublishLabel}
          errors={{ uk: t('localized.error') }}
        />
      </Cell>
      <Cell caption={t('states.disabled')}>
        <LocalizedField
          label={t('localized.label')}
          value={name}
          onChange={noop}
          languageLabels={languageLabels}
          requiredForPublishLabel={requiredForPublishLabel}
          disabled
        />
      </Cell>
    </div>
  );
}

function MoneyColorDemo() {
  const t = useTranslations('ShowcaseAdminUi');
  const [cents, setCents] = useState<number | null>(1420);
  const [negative, setNegative] = useState<number | null>(-500);
  const [color, setColor] = useState('#b98a4e');
  const [invalid, setInvalid] = useState('#12');
  const noopMoney = useCallback(() => undefined, []);
  const noopColor = useCallback(() => undefined, []);

  return (
    <div className={styles.grid}>
      <Cell caption={t('states.filled')}>
        <MoneyField
          label={t('money.label')}
          hint={t('money.hint')}
          valueCents={cents}
          onChange={setCents}
          negativeMessage={t('money.negative')}
          invalidMessage={t('money.invalid')}
        />
      </Cell>
      <Cell caption={t('states.error')}>
        <MoneyField
          label={t('money.label')}
          valueCents={negative}
          onChange={setNegative}
          negativeMessage={t('money.negative')}
          invalidMessage={t('money.invalid')}
        />
      </Cell>
      <Cell caption={t('states.disabled')}>
        <MoneyField
          label={t('money.label')}
          valueCents={cents}
          onChange={noopMoney}
          negativeMessage={t('money.negative')}
          invalidMessage={t('money.invalid')}
          disabled
        />
      </Cell>
      <Cell caption={t('states.filled')}>
        <ColorField
          label={t('color.label')}
          hint={t('color.hint')}
          value={color}
          onChange={setColor}
          pickerLabel={t('color.picker')}
          invalidMessage={t('color.invalid')}
        />
      </Cell>
      <Cell caption={t('states.error')}>
        <ColorField
          label={t('color.label')}
          value={invalid}
          onChange={setInvalid}
          pickerLabel={t('color.picker')}
          invalidMessage={t('color.invalid')}
          error={t('color.invalid')}
        />
      </Cell>
      <Cell caption={t('states.disabled')}>
        <ColorField
          label={t('color.label')}
          value={color}
          onChange={noopColor}
          pickerLabel={t('color.picker')}
          invalidMessage={t('color.invalid')}
          disabled
        />
      </Cell>
    </div>
  );
}

function DisabledDemo() {
  const t = useTranslations('ShowcaseAdminUi');

  return (
    <p className={styles.row}>
      <Button kind="outline">{t('disabledReason.enabled')}</Button>
      <DisabledReason reason={t('disabledReason.reason')}>
        <Button kind="outline">{t('disabledReason.blocked')}</Button>
      </DisabledReason>
    </p>
  );
}

function useAnnouncements(scope: 'sortable' | 'uploader') {
  const t = useTranslations('ShowcaseAdminUi');

  return useMemo<Announcements>(
    () => ({
      onDragStart: () => t(`${scope}.announce.start`),
      onDragOver: ({ over }) =>
        over ? t(`${scope}.announce.over`) : undefined,
      onDragEnd: ({ over }) => (over ? t(`${scope}.announce.end`) : undefined),
      onDragCancel: () => t(`${scope}.announce.cancel`),
    }),
    [t, scope],
  );
}

function SortableDemo() {
  const t = useTranslations('ShowcaseAdminUi');
  const [items, setItems] =
    useState<readonly (typeof SORT_KEYS)[number][]>(SORT_KEYS);
  const announcements = useAnnouncements('sortable');
  const handleReorder = useCallback(
    (next: (typeof SORT_KEYS)[number][]) => setItems(next),
    [],
  );
  const renderItem = useCallback(
    (item: (typeof SORT_KEYS)[number]) => t(`sortable.items.${item}`),
    [t],
  );
  const dragLabel = useCallback(
    (item: (typeof SORT_KEYS)[number]) =>
      t('sortable.drag', { name: t(`sortable.items.${item}`) }),
    [t],
  );
  const moveUpLabel = useCallback(
    (item: (typeof SORT_KEYS)[number]) =>
      t('sortable.up', { name: t(`sortable.items.${item}`) }),
    [t],
  );
  const moveDownLabel = useCallback(
    (item: (typeof SORT_KEYS)[number]) =>
      t('sortable.down', { name: t(`sortable.items.${item}`) }),
    [t],
  );
  const isDisabled = useCallback(
    (item: (typeof SORT_KEYS)[number]) => item === 'd',
    [],
  );

  return (
    <SortableList
      items={[...items]}
      getKey={getSortKey}
      renderItem={renderItem}
      onReorder={handleReorder}
      label={t('sortable.label')}
      dragLabel={dragLabel}
      moveUpLabel={moveUpLabel}
      moveDownLabel={moveDownLabel}
      announcements={announcements}
      screenReaderInstructions={t('sortable.instructions')}
      isDisabled={isDisabled}
    />
  );
}

function UploaderCase({
  initial,
  done,
  caption,
}: {
  initial: ImageUploaderItem[];
  done: boolean;
  caption: string;
}) {
  const t = useTranslations('ShowcaseAdminUi');
  const [items, setItems] = useState(initial);
  const announcements = useAnnouncements('uploader');

  const add = useCallback(
    (files: File[]) =>
      setItems((current) => [
        ...current,
        ...files.map((file, index) => ({
          localId: `${file.name}-${current.length + index}`,
          previewUrl: sample(current.length + index),
          progress: done ? 100 : 0,
          state: done ? ('done' as const) : ('queued' as const),
          primary: done && current.length + index === 0,
        })),
      ]),
    [done],
  );
  const remove = useCallback(
    (localId: string) =>
      setItems((current) => current.filter((item) => item.localId !== localId)),
    [],
  );
  const choosePrimary = useCallback(
    (localId: string) =>
      setItems((current) =>
        current.map((item) => ({ ...item, primary: item.localId === localId })),
      ),
    [],
  );
  const position = useCallback(
    (item: ImageUploaderItem) =>
      items.findIndex((entry) => entry.localId === item.localId) + 1,
    [items],
  );
  const previewAlt = useCallback(
    (item: ImageUploaderItem) => t('uploader.preview', { n: position(item) }),
    [t, position],
  );
  const removeLabel = useCallback(
    (item: ImageUploaderItem) => t('uploader.remove', { n: position(item) }),
    [t, position],
  );
  const dragLabel = useCallback(
    (item: ImageUploaderItem) => t('uploader.drag', { n: position(item) }),
    [t, position],
  );
  const moveUpLabel = useCallback(
    (item: ImageUploaderItem) => t('uploader.up', { n: position(item) }),
    [t, position],
  );
  const moveDownLabel = useCallback(
    (item: ImageUploaderItem) => t('uploader.down', { n: position(item) }),
    [t, position],
  );
  const wrongType = useCallback(
    (name: string) => t('uploader.wrongType', { name }),
    [t],
  );
  const tooLarge = useCallback(
    (name: string) => t('uploader.tooLarge', { name }),
    [t],
  );

  return (
    <Cell caption={caption}>
      <ImageUploader
        items={items}
        onAdd={add}
        onRemove={remove}
        onReorder={setItems}
        onPrimary={choosePrimary}
        accept="image/png,image/jpeg,image/webp"
        maxBytes={5 * BYTES_PER_MEGABYTE}
        label={t('uploader.label')}
        addLabel={t('uploader.add')}
        emptyLabel={t('uploader.empty')}
        listLabel={t('uploader.list')}
        primaryLabel={t('uploader.primary')}
        progressLabel={t('uploader.progress')}
        previewAlt={previewAlt}
        removeLabel={removeLabel}
        wrongTypeMessage={wrongType}
        tooLargeMessage={tooLarge}
        dragLabel={dragLabel}
        moveUpLabel={moveUpLabel}
        moveDownLabel={moveDownLabel}
        announcements={announcements}
        screenReaderInstructions={t('uploader.instructions')}
      />
    </Cell>
  );
}

function UploaderDemo() {
  const t = useTranslations('ShowcaseAdminUi');
  const mixed = useMemo(
    () =>
      INITIAL_IMAGES.map((item) =>
        item.errorText ? { ...item, errorText: t('uploader.failed') } : item,
      ),
    [t],
  );

  return (
    <div className={styles.stack}>
      <UploaderCase
        initial={mixed}
        done={false}
        caption={t('uploader.mixed')}
      />
      <UploaderCase initial={[]} done caption={t('uploader.emptyCaption')} />
    </div>
  );
}

function TextureDemo() {
  const t = useTranslations('ShowcaseAdminUi');
  const textures = [
    { key: 'large', src: sample(0), width: 600, length: 600 },
    { key: 'plank', src: sample(1), width: 200, length: 1200 },
    { key: 'fallback', src: undefined, width: 600, length: 600 },
  ] as const;

  return (
    <div className={styles.textures}>
      {textures.map((texture) => (
        <Cell key={texture.key} caption={t(`texture.${texture.key}`)}>
          <TexturePreview
            className={styles.texture}
            src={texture.src}
            tileWidthMm={texture.width}
            tileLengthMm={texture.length}
            fallbackColor="#b98a4e"
            label={t(`texture.${texture.key}Label`)}
          />
        </Cell>
      ))}
    </div>
  );
}

export function AdminUiSection() {
  const t = useTranslations('ShowcaseAdminUi');

  return (
    <>
      <p>{t('note')}</p>

      <h3 className={styles.title}>{t('table.title')}</h3>
      <TableDemo />

      <h3 className={styles.title}>{t('statusTitle')}</h3>
      <p className={styles.row}>
        {STATUSES.map((status) => (
          <StatusBadge
            key={status}
            status={status}
            label={t(`statuses.${status}`)}
          />
        ))}
      </p>

      <h3 className={styles.title}>{t('pagination.title')}</h3>
      <PaginationDemo />

      <h3 className={styles.title}>{t('search.title')}</h3>
      <SearchDemo />

      <h3 className={styles.title}>{t('toast.title')}</h3>
      <ToastDemo />

      <h3 className={styles.title}>{t('localized.title')}</h3>
      <LocalizedDemo />

      <h3 className={styles.title}>{t('money.title')}</h3>
      <MoneyColorDemo />

      <h3 className={styles.title}>{t('demoBanner.title')}</h3>
      <DemoBanner resetAt={RESET_AT} label={t('demoBanner.label')} />

      <h3 className={styles.title}>{t('disabledReason.title')}</h3>
      <DisabledDemo />

      <h3 className={styles.title}>{t('sortable.title')}</h3>
      <SortableDemo />

      <h3 className={styles.title}>{t('uploader.title')}</h3>
      <UploaderDemo />

      <h3 className={styles.title}>{t('texture.title')}</h3>
      <p>{t('texture.note')}</p>
      <TextureDemo />
    </>
  );
}
