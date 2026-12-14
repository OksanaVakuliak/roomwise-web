import { ImageResponse } from 'next/og';
import { SHORT_NAME } from '@/lib/pwa';

export const alt = SHORT_NAME;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const tw = (classes: string) => ({ tw: classes });

const INK = '#1d2a31';
const SHEET = '#e4e9e6';
const PAPER = '#eef2ef';
const WOOD = '#b98a4e';

export default function openGraphImage() {
  return new ImageResponse(
    <div
      {...tw(
        'flex h-full w-full bg-[#e4e9e6] p-16 items-center justify-between',
      )}
    >
      <div {...tw('flex flex-col')}>
        <div {...tw('flex text-[120px] font-bold text-[#1d2a31]')}>
          {SHORT_NAME}
        </div>
        <div {...tw('mt-6 flex h-3 w-64 bg-[#b32d23]')} />
      </div>
      <svg width="460" height="360" viewBox="0 0 460 360">
        <rect
          x="20"
          y="20"
          width="420"
          height="320"
          fill={PAPER}
          stroke={INK}
          strokeWidth="10"
        />
        <rect x="26" y="26" width="226" height="188" fill={WOOD} />
        <rect x="26" y="214" width="150" height="120" fill={SHEET} />
        <path
          d="M252 20V214M20 214H440M176 214V340"
          stroke={INK}
          strokeWidth="6"
          fill="none"
        />
      </svg>
    </div>,
    size,
  );
}
