import type {
  AdminStyle,
  CreateStyleBody,
  UpdateStyleBody,
} from '@/lib/admin-api/styles';

export type LocalizedValue = { en: string; uk: string };

export type StyleImageValue = { imageId: string; previewUrl: string };

export type StyleValues = {
  name: LocalizedValue;
  description: LocalizedValue;
  image: StyleImageValue | null;
};

export const emptyValues: StyleValues = {
  name: { en: '', uk: '' },
  description: { en: '', uk: '' },
  image: null,
};

const localized = (value: LocalizedValue): LocalizedValue => ({
  en: value.en,
  uk: value.uk,
});

export const toValues = (
  style: Pick<AdminStyle, 'name' | 'description' | 'image'>,
): StyleValues => ({
  name: localized(style.name),
  description: localized(style.description),
  image: style.image
    ? { imageId: style.image.id, previewUrl: style.image.card }
    : null,
});

export const toBody = (values: StyleValues): CreateStyleBody => ({
  name: localized(values.name),
  description: localized(values.description),
  ...(values.image ? { imageId: values.image.imageId } : {}),
});

export const toPatchBody = (
  values: StyleValues,
  revision: string,
): UpdateStyleBody => ({
  name: localized(values.name),
  description: localized(values.description),
  imageId: values.image?.imageId ?? null,
  revision,
});
