'use client';

import type { Announcements } from '@dnd-kit/core';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { ImageUploader, type ImageUploaderItem } from '@/components/ui';
import type { UploadEntry } from '@/features/admin/forms';
import { IMAGE_ACCEPT, IMAGE_MAX_BYTES } from '@/lib/admin-api/upload';
import type { StyleImageValue } from './style-values';

const MEGABYTE = 1024 * 1024;
const IMAGE_LOCAL_ID = 'style-image';

export type StyleImageProps = {
  image: StyleImageValue | null;
  uploads: UploadEntry[];
  onAdd: (files: File[]) => void;
  onRemove: (localId: string) => void;
  onClear: () => void;
};

const keep = () => undefined;

export function StyleImage({
  image,
  uploads,
  onAdd,
  onRemove,
  onClear,
}: StyleImageProps) {
  const t = useTranslations('AdminStyles.form.image');

  const items = useMemo<ImageUploaderItem[]>(
    () => [
      ...(image
        ? [
            {
              localId: IMAGE_LOCAL_ID,
              previewUrl: image.previewUrl,
              progress: 100,
              state: 'done' as const,
              primary: true,
              imageId: image.imageId,
            },
          ]
        : []),
      ...uploads.map((upload) => ({
        localId: upload.localId,
        previewUrl: upload.previewUrl,
        progress: upload.progress,
        state: upload.state,
        primary: false,
        errorText: upload.errorText,
      })),
    ],
    [image, uploads],
  );

  const handleRemove = useCallback(
    (localId: string) => {
      if (localId === IMAGE_LOCAL_ID) onClear();
      else onRemove(localId);
    },
    [onClear, onRemove],
  );
  const previewAlt = useCallback(() => t('previewAlt'), [t]);
  const removeLabel = useCallback(() => t('remove'), [t]);
  const dragLabel = useCallback(() => t('drag'), [t]);
  const moveUpLabel = useCallback(() => t('moveUp'), [t]);
  const moveDownLabel = useCallback(() => t('moveDown'), [t]);
  const wrongType = useCallback(
    (name: string) => t('wrongType', { name }),
    [t],
  );
  const tooLarge = useCallback(
    (name: string) =>
      t('tooLarge', { name, max: Math.round(IMAGE_MAX_BYTES / MEGABYTE) }),
    [t],
  );
  const announcements = useMemo<Announcements>(
    () => ({
      onDragStart: () => t('announce.start'),
      onDragOver: ({ over }) => (over ? t('announce.over') : undefined),
      onDragEnd: ({ over }) => (over ? t('announce.end') : undefined),
      onDragCancel: () => t('announce.cancel'),
    }),
    [t],
  );

  return (
    <ImageUploader
      items={items}
      onAdd={onAdd}
      onRemove={handleRemove}
      onReorder={keep}
      onPrimary={keep}
      accept={IMAGE_ACCEPT}
      maxBytes={IMAGE_MAX_BYTES}
      label={t('label')}
      addLabel={t('add')}
      emptyLabel={t('empty')}
      listLabel={t('list')}
      primaryLabel={t('primary')}
      progressLabel={t('progress')}
      previewAlt={previewAlt}
      removeLabel={removeLabel}
      wrongTypeMessage={wrongType}
      tooLargeMessage={tooLarge}
      dragLabel={dragLabel}
      moveUpLabel={moveUpLabel}
      moveDownLabel={moveDownLabel}
      announcements={announcements}
      screenReaderInstructions={t('instructions')}
    />
  );
}
