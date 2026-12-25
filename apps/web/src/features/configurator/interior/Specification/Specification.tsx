'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useId, useMemo, useState } from 'react';
import {
  Banner,
  EmptyState,
  SectionHeader,
  SegmentedControl,
  Select,
  Tab,
  TabPanel,
  Tabs,
} from '@/components/ui';
import { catalogRoots } from '@/lib/api/catalog';
import type { DraftRoom } from '@/lib/draft/schema';
import { isSharedCovering } from '@/lib/draft/shares';
import {
  enabledCategoryOf,
  groupCategories,
  surfaceSiblings,
} from '@/lib/draft/surfaces';
import type { RoomPricing } from '../../shell/use-room-pricing';
import { ELEMENTS_TAB } from '../elements-tab';
import { FillFromStyle } from '../FillFromStyle/FillFromStyle';
import {
  ProductShowcase,
  type SortOrder,
} from '../ProductShowcase/ProductShowcase';
import { RoomElements } from '../RoomElements/RoomElements';
import styles from './Specification.module.css';

const SORT_ORDERS: readonly SortOrder[] = ['server', 'asc', 'desc'];

export type SpecificationCategory = {
  id: string;
  name: string;
  productCount: number;
  surface: 'FLOOR' | 'WALLS' | 'CEILING' | 'NONE';
};

export type SpecificationProps = {
  room: DraftRoom;
  pricing: RoomPricing | null;
  categories: readonly SpecificationCategory[];
  activeCategoryId: string | null;
  elementsOpen: boolean;
  size: 'mobile' | 'desktop';
  hideTitle?: boolean;
  onCategoryChange: (categoryId: string | null) => void;
  onChosen?: () => void;
  onOpenDetail: (productId: string) => void;
};

export function Specification({
  room,
  pricing,
  categories,
  activeCategoryId,
  elementsOpen,
  size,
  hideTitle = false,
  onCategoryChange,
  onChosen,
  onOpenDetail,
}: SpecificationProps) {
  const t = useTranslations('Specification');
  const format = useFormatter();
  const tSurface = useTranslations('Surface');
  const tShowcase = useTranslations('ProductShowcase');
  const tElements = useTranslations('RoomElements');
  const headingId = useId();
  const tabsId = useId();
  const queryClient = useQueryClient();
  const [unavailable, setUnavailable] = useState(false);
  const [order, setOrder] = useState<SortOrder>('server');
  const changeOrder = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setOrder(event.target.value as SortOrder),
    [],
  );

  const dismiss = useCallback(() => setUnavailable(false), []);
  const handleUnavailable = useCallback(() => {
    setUnavailable(true);
    void queryClient.invalidateQueries({ queryKey: [catalogRoots.roomTypes] });
    void queryClient.invalidateQueries({ queryKey: [catalogRoots.products] });
    onCategoryChange(null);
  }, [onCategoryChange, queryClient]);

  const sort = (
    <Select
      label={tShowcase('sortLabel')}
      hideLabel
      value={order}
      onChange={changeOrder}
      className={styles.sort}
    >
      {SORT_ORDERS.map((value) => (
        <option key={value} value={value}>
          {tShowcase(`sort.${value}`)}
        </option>
      ))}
    </Select>
  );
  const active = categories.find(
    (category) => category.id === activeCategoryId,
  );
  const activeId = active?.id;
  const groups = useMemo(
    () =>
      groupCategories(
        categories.filter(
          (category) => category.productCount > 0 || category.id === activeId,
        ),
      ),
    [categories, activeId],
  );
  const activeGroup = groups.find((group) =>
    group.categories.some((category) => category.id === active?.id),
  );
  const changeGroup = useCallback(
    (key: string) => {
      if (key === ELEMENTS_TAB) {
        onCategoryChange(ELEMENTS_TAB);
        return;
      }
      const group = groups.find((item) => item.key === key);
      if (group) {
        const target =
          enabledCategoryOf(group, room.selections) ?? group.categories[0];
        onCategoryChange(target.id);
      }
    },
    [groups, onCategoryChange, room.selections],
  );
  const groupLabel = (group: (typeof groups)[number]) =>
    group.surface === 'NONE'
      ? (group.categories[0]?.name ?? '')
      : tSurface(group.surface);
  const surfaceKey = activeGroup?.surface ?? 'NONE';
  const replaced =
    activeGroup && surfaceKey !== 'NONE'
      ? enabledCategoryOf(activeGroup, room.selections)
      : undefined;
  const sharedNames = activeGroup
    ? activeGroup.categories
        .filter((category) => isSharedCovering(room.selections[category.id]))
        .map((category) => category.name)
    : [];
  const replaces =
    replaced &&
    surfaceKey !== 'NONE' &&
    replaced.id !== active?.id &&
    !isSharedCovering(active ? room.selections[active.id] : undefined)
      ? {
          surface: tSurface(`for.${surfaceKey}`),
          name:
            sharedNames.length >= 2 ? format.list(sharedNames) : replaced.name,
        }
      : undefined;

  const sortable =
    !elementsOpen && active !== undefined && active.productCount > 0;

  return (
    <section
      className={styles.root}
      aria-labelledby={hideTitle ? undefined : headingId}
      aria-label={hideTitle ? t('title') : undefined}
    >
      {hideTitle ? null : (
        <SectionHeader
          id={headingId}
          size="mobile"
          title={t('title')}
          note={sortable ? sort : undefined}
        />
      )}
      {hideTitle && sortable ? sort : null}
      <FillFromStyle />
      {unavailable ? (
        <Banner
          variant="warning"
          onDismiss={dismiss}
          dismissLabel={t('dismiss')}
        >
          {t('categoryGone')}
        </Banner>
      ) : null}
      <Tabs
        id={tabsId}
        label={t('tabsLabel')}
        size={size}
        value={elementsOpen ? ELEMENTS_TAB : (activeGroup?.key ?? '')}
        onValueChange={changeGroup}
      >
        {groups.map((group) => (
          <Tab key={group.key} value={group.key}>
            {groupLabel(group)}
          </Tab>
        ))}
        <Tab value={ELEMENTS_TAB}>{tElements('tab')}</Tab>
      </Tabs>
      {elementsOpen ? (
        <TabPanel
          tabsId={tabsId}
          value={ELEMENTS_TAB}
          selected
          className={styles.panel}
        >
          <RoomElements key={room.clientId} room={room} />
        </TabPanel>
      ) : active && activeGroup ? (
        <TabPanel
          key={activeGroup.key}
          tabsId={tabsId}
          value={activeGroup.key}
          selected
          className={styles.panel}
        >
          {activeGroup.categories.length > 1 ? (
            <SegmentedControl
              label={t('finishLabel')}
              value={active.id}
              options={activeGroup.categories.map((category) => ({
                value: category.id,
                label: category.name,
              }))}
              onValueChange={onCategoryChange}
            />
          ) : null}
          {active.productCount === 0 ? (
            <EmptyState
              headingLevel={3}
              title={t('emptyTitle')}
              text={t('emptyText')}
            />
          ) : (
            <>
              <ProductShowcase
                room={room}
                pricing={pricing}
                category={{ id: active.id, name: active.name }}
                siblingIds={surfaceSiblings(categories, active.id)}
                replaces={replaces}
                size={size}
                order={order}
                onUnavailable={handleUnavailable}
                onChosen={onChosen}
                onOpenDetail={onOpenDetail}
              />
            </>
          )}
        </TabPanel>
      ) : null}
    </section>
  );
}
