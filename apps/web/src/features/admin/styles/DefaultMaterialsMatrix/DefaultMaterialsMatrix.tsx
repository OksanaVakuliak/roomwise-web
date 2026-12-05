'use client';

import { useLocale, useTranslations } from 'next-intl';
import {
  type ChangeEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Banner,
  Icon,
  SectionHeader,
  Select,
  VisuallyHidden,
} from '@/components/ui';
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
  locked?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onSaved?: (revision: string, base: string) => void;
  onStale?: () => Promise<void> | void;
};

type Locale = 'en' | 'uk';

type PairError = { key: string; cell: string; text: string };

const pairKey = (pair: AdminStylePair) =>
  `${pair.roomTypeId}:${pair.categoryId}`;

type Room = { id: string; code: string; pairs: AdminStylePair[] };

type CellProps = {
  pair: AdminStylePair;
  prefix: string;
  productName: string;
  notSet: string;
  unavailable: string;
  disabled: boolean;
  onOpen: (pair: AdminStylePair) => void;
};

function Cell({
  pair,
  prefix,
  productName,
  notSet,
  unavailable,
  disabled,
  onOpen,
}: CellProps) {
  const open = useCallback(() => onOpen(pair), [onOpen, pair]);
  const empty = pair.productId === null;
  return (
    <button
      type="button"
      className={styles.cell}
      disabled={disabled}
      onClick={open}
    >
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
  locked = false,
  onBusyChange,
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
  const inFlight = useRef(false);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    onBusyChange?.(writing);
  }, [writing, onBusyChange]);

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
    setError((current) =>
      current && current.key === pairKey(pair) ? null : current,
    );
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
      if (!selected || locked || inFlight.current) return;
      const target = selected;
      const key = pairKey(target);
      if (productId === target.productId) {
        setSelected(null);
        return;
      }
      const cell = `${roomName({ id: target.roomTypeId, code: target.roomTypeCode })}, ${categoryLabel(target.categoryName)}`;
      const base = revision();
      inFlight.current = true;
      setWriting(true);
      setError((current) => (current && current.key === key ? null : current));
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
              revision: base,
            },
          }),
        );
        onSaved?.(saved.revision, base);
        setSelected((current) =>
          current && pairKey(current) === key ? null : current,
        );
      } catch (failure) {
        const adminError = toAdminError(failure);
        if (adminError.kind === 'stale') await onStale?.();
        const message = adminErrorMessage(adminError);
        setError({
          key,
          cell,
          text: tRoot(
            `${message.namespace}.${message.key}` as never,
            message.values as never,
          ),
        });
      } finally {
        inFlight.current = false;
        setWriting(false);
      }
    },
    [
      selected,
      locked,
      roomName,
      categoryLabel,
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
      disabled={locked || writing}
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
        noteAlign="start"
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
      {error && (!selected || pairKey(selected) !== error.key) ? (
        <Banner variant="error">{`${error.cell}: ${error.text}`}</Banner>
      ) : null}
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
          saving={writing}
          error={error && error.key === pairKey(selected) ? error.text : null}
          onPick={pick}
          onClose={close}
        />
      ) : null}
    </section>
  );
}
