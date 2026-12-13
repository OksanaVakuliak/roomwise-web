import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { use } from 'react';
import {
  HomeCut,
  HomeExamples,
  HomeFinal,
  HomeHero,
  HomeStepTape,
} from '@/features/home';
import { localeAlternates } from '@/i18n/metadata';
import { routing } from '@/i18n/routing';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  return { alternates: localeAlternates(locale) };
}

export default function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = use(params);

  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  setRequestLocale(locale);

  return (
    <>
      <HomeStepTape />
      <HomeHero />
      <HomeCut />
      <HomeExamples />
      <HomeFinal />
    </>
  );
}
