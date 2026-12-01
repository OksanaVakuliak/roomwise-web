'use client';

import { useLocale, useTranslations } from 'next-intl';
import { type ChangeEvent, useCallback, useMemo, useState } from 'react';
import { Icon, SectionHeader, Select, VisuallyHidden } from '@/components/ui';
import { useAdminSession } from '@/features/admin/session';
import { useRoomTypes } from '@/lib/admin-api/catalog';
import { adminErrorMessage, toAdminError } from '@/lib/admin-api/errors';
import {
  type AdminStylePair,
  useSetStyleDefaultMaterials,
} from '@/lib/admin-api/styles';
import { useIsWide } from '@/lib/media';
import { ProductPicker } from '../ProductPicker/ProductPicker';
import styles from './DefaultMaterialsMatrix.module.css';

export type DefaultMaterialsMatrixProps = {
  styleId: string;
  revision: () => string;
  pairs: AdminStylePair[];
  onSaved?: (revision: string) => void;
  onStale?: () => void;
};

type Locale = 'en' | 'uk';

type PairError = { key: string; text: string };

const pairKey = (pair: AdminStylePair) =>
  `${pair.roomTypeId}:${pair.categoryId}`;

type Room = { id: string; code: string; pairs: AdminStylePair[] };

type CellProps = {
  pair: AdminStylePair;
  prefix: string;
  productName: string;
  notSet: string;
  unavailable: string;
  onOpen: (pair: AdminStylePair) => void;
};

function Cell({
  pair,
  prefix,
  productName,
  notSet,
  unavailable,
  onOpen,
}: CellProps) {
  const open = useCallback(() => onOpen(pair), [onOpen, pair]);
  const empty = pair.productId === null;
  return (
    <button type="button" className={styles.cell} onClick={open}>
      <VisuallyHidden>{prefix}</VisuallyHidden>
      {empty ? (
        <span className={styles.notSet}>{notSet}</span>
      ) : (
        <span className={styles.product}>{productName}</span>
      )}
      {pair.state === 'PRODUCT_UNAVAILABLE' ? (
        <span className={styles.warning}>
          <Icon name="warning" />
          {unavailable}
        </span>
      ) : null}
    </button>
  );
}

export function DefaultMaterialsMatrix({
  styleId,
  revision,
  pairs,
  onSaved,
  onStale,
}: DefaultMaterialsMatrixProps) {
  const t = useTranslations('AdminStyles');
  const tRoot = useTranslations();
  const locale = useLocale() as Locale;
  const wide = useIsWide();
  const roomTypes = useRoomTypes();
  const save = useSetStyleDefaultMaterials();
  const { withReauth } = useAdminSession();
  const { mutateAsync } = save;
  const [selected, setSelected] = useState<AdminStylePair | null>(null);
  const [error, setError] = useState<PairError | null>(null);
  const [chosenRoomId, setChosenRoomId] = useState('');

  const rooms = useMemo(() => {
    const byId = new Map<string, Room>();
    for (const pair of pairs) {
      const room = byId.get(pair.roomTypeId) ?? {
        id: pair.roomTypeId,
        code: pair.roomTypeCode,
        pairs: [],
      };
      room.pairs.push(pair);
      byId.set(pair.roomTypeId, room);
    }
    return [...byId.values()];
  }, [pairs]);

  const categories = useMemo(() => {
    const byId = new Map<string, AdminStylePair['categoryName']>();
    for (const pair of pairs) byId.set(pair.categoryId, pair.categoryName);
    return [...byId.entries()];
  }, [pairs]);

  const roomName = useCallback(
    (room: Pick<Room, 'id' | 'code'>) => {
      const found = roomTypes.data?.find((item) => item.id === room.id);
      return found ? found.name[locale] || found.name.en : room.code;
    },
    [roomTypes.data, locale],
  );
  const categoryLabel = useCallback(
    (name: AdminStylePair['categoryName']) => name[locale] || name.en,
    [locale],
  );
  const productLabel = useCallback(
    (pair: AdminStylePair) =>
      pair.productName ? pair.productName[locale] || pair.productName.en : '',
    [locale],
  );

  const open = useCallback((pair: AdminStylePair) => {
    setError(null);
    setSelected(pair);
  }, []);
  const close = useCallback(() => setSelected(null), []);
  const changeRoom = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) =>
      setChosenRoomId(event.target.value),
    [],
  );

  const pick = useCallback(
    async (productId: string | null) => {
      if (!selected) return;
      const target = selected;
      const key = pairKey(target);
      if (productId === target.productId) {
        setSelected(null);
        return;
      }
      setError(null);
      try {
        const saved = await withReauth(() =>
          mutateAsync({
            id: styleId,
            body: {
              items: [
                {
                  roomTypeId: target.roomTypeId,
                  categoryId: target.categoryId,
                  productId,
                },
              ],
              revision: revision(),
            },
          }),
        );
        onSaved?.(saved.revision);
        setSelected((current) =>
          current && pairKey(current) === key ? null : current,
        );
      } catch (failure) {
        const adminError = toAdminError(failure);
        if (adminError.kind === 'stale') onStale?.();
        const message = adminErrorMessage(adminError);
        setError({
          key,
          text: tRoot(
            `${message.namespace}.${message.key}` as never,
            message.values as never,
          ),
        });
      }
    },
    [
      selected,
      withReauth,
      mutateAsync,
      styleId,
      revision,
      onSaved,
      onStale,
      tRoot,
    ],
  );

  const unfilled = pairs.filter((pair) => pair.state === 'EMPTY').length;
  const unavailable = pairs.filter(
    (pair) => pair.state === 'PRODUCT_UNAVAILABLE',
  ).length;
  const activeRoom = rooms.find((room) => room.id === chosenRoomId) ?? rooms[0];

  const renderCell = (room: Room, pair: AdminStylePair) => (
    <Cell
      pair={pair}
      prefix={`${roomName(room)}, ${categoryLabel(pair.categoryName)}: `}
      productName={productLabel(pair)}
      notSet={t('matrix.notSet')}
      unavailable={t('matrix.unavailable')}
      onOpen={open}
    />
  );

  let body;
  if (rooms.length === 0) {
    body = <p className={styles.note}>{t('matrix.empty')}</p>;
  } else if (wide) {
    body = (
      <table className={styles.table}>
        <caption className={styles.caption}>
          <VisuallyHidden>{t('matrix.caption')}</VisuallyHidden>
        </caption>
        <thead>
          <tr>
            <td />
            {categories.map(([id, name]) => (
              <th key={id} scope="col" className={styles.head}>
                {categoryLabel(name)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rooms.map((room) => (
            <tr key={room.id}>
              <th scope="row" className={styles.head}>
                {roomName(room)}
              </th>
              {categories.map(([categoryId]) => {
                const pair = room.pairs.find(
                  (item) => item.categoryId === categoryId,
                );
                return (
                  <td key={categoryId} className={styles.data}>
                    {pair ? (
                      renderCell(room, pair)
                    ) : (
                      <>
                        <span aria-hidden="true" className={styles.notLinked}>
                          –
                        </span>
                        <VisuallyHidden>{t('matrix.notLinked')}</VisuallyHidden>
                      </>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    );
  } else {
    body = (
      <div className={styles.phone}>
        <Select
          label={t('matrix.roomType')}
          value={activeRoom.id}
          onChange={changeRoom}
        >
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              {roomName(room)}
            </option>
          ))}
        </Select>
        <ul className={styles.list}>
          {activeRoom.pairs.map((pair) => (
            <li key={pair.categoryId} className={styles.item}>
              <span className={styles.category}>
                {categoryLabel(pair.categoryName)}
              </span>
              {renderCell(activeRoom, pair)}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <section className={styles.root} aria-labelledby={`${styleId}-materials`}>
      <SectionHeader
        id={`${styleId}-materials`}
        title={t('matrix.title')}
        note={t('matrix.hint')}
      />
      <p className={styles.summary}>
        {unfilled === 0 && unavailable === 0
          ? t('list.complete')
          : [
              unfilled > 0 ? t('list.unfilled', { count: unfilled }) : null,
              unavailable > 0
                ? t('list.unavailable', { count: unavailable })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
      </p>
      {body}
      {selected ? (
        <ProductPicker
          key={pairKey(selected)}
          open
          categoryId={selected.categoryId}
          categoryName={categoryLabel(selected.categoryName)}
          roomName={roomName({
            id: selected.roomTypeId,
            code: selected.roomTypeCode,
          })}
          currentProductId={selected.productId}
          saving={save.isPending}
          error={error && error.key === pairKey(selected) ? error.text : null}
          onPick={pick}
          onClose={close}
        />
      ) : null}
    </section>
  );
}
