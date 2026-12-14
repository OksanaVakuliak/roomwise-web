import { fixed } from '../HomePlan/plan-geometry';
import {
  type FloorMaterial,
  TILE_GROUT,
  TILE_TONES,
  WOOD_PALETTES,
} from './floor-materials';

const ROW_OFFSETS = [0, 0.38, 0.72, 0.21, 0.56] as const;
const PLANK_LENGTH = 1.3;
const PLANK_WIDTH = 0.2;
const TILE_CELL = 0.6;

type Plank = { key: string; x: number; y: number; tone: string };

export type WoodPatternProps = {
  id: string;
  material: FloorMaterial;
  scale: number;
};

export function WoodPattern({ id, material, scale }: WoodPatternProps) {
  const palette = WOOD_PALETTES[material];
  const length = PLANK_LENGTH * scale;
  const breadth = PLANK_WIDTH * scale;
  const rows = ROW_OFFSETS.length;
  const tileWidth = 2 * length;
  const tileHeight = rows * breadth;
  const planks: Plank[] = [];
  for (let row = 0; row < rows; row += 1) {
    const joint = ROW_OFFSETS[row] * length;
    for (let plank = 0; plank < 2; plank += 1) {
      const x0 = joint + plank * length;
      const tone = palette.tones[(row * 2 + plank + (row > 2 ? 1 : 0)) % 4];
      for (const x of [x0, x0 - tileWidth]) {
        planks.push({
          key: `${row}:${plank}:${fixed(x)}`,
          x,
          y: row * breadth,
          tone,
        });
      }
    }
  }

  return (
    <pattern
      id={id}
      patternUnits="userSpaceOnUse"
      width={fixed(tileWidth)}
      height={fixed(tileHeight)}
    >
      <rect
        width={fixed(tileWidth)}
        height={fixed(tileHeight)}
        fill={palette.tones[0]}
      />
      {planks.map(({ key, x, y, tone }) => (
        <g key={key}>
          <rect
            x={fixed(x)}
            y={fixed(y)}
            width={fixed(length)}
            height={fixed(breadth)}
            fill={tone}
            stroke={palette.joint}
            strokeOpacity={palette.jointOpacity}
            strokeWidth=".8"
          />
          <path
            d={`M${fixed(x + length * 0.08)} ${fixed(y + breadth * 0.3)}H${fixed(x + length * 0.62)}M${fixed(x + length * 0.3)} ${fixed(y + breadth * 0.68)}H${fixed(x + length * 0.92)}`}
            stroke={palette.grain}
            strokeOpacity=".18"
            strokeWidth=".7"
            fill="none"
          />
        </g>
      ))}
    </pattern>
  );
}

export type TilePatternProps = { id: string; scale: number };

export function TilePattern({ id, scale }: TilePatternProps) {
  const cell = TILE_CELL * scale;
  const size = fixed(2 * cell);

  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={size} height={size}>
      <rect width={size} height={size} fill={TILE_GROUT} />
      {[
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ].map(([column, row], index) => (
        <rect
          key={`${column}-${row}`}
          x={fixed(column * cell + 0.5)}
          y={fixed(row * cell + 0.5)}
          width={fixed(cell - 1)}
          height={fixed(cell - 1)}
          fill={TILE_TONES[index]}
        />
      ))}
    </pattern>
  );
}
