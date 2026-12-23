import type { PlacedOpening } from '@roomwise/calc-engine';
import { contourPath, openingParts, type PlanSize } from './plan-geometry';
import styles from './RoomPlan.module.css';

type RoomPlanDrawingProps = PlanSize & {
  openings: readonly PlacedOpening[];
};

type OpeningSymbolProps = RoomPlanDrawingProps & { opening: PlacedOpening };

function OpeningSymbol({
  length,
  width,
  opening,
  openings,
}: OpeningSymbolProps) {
  return (
    <g data-opening={opening.kind} data-wall={opening.wall}>
      {openingParts({ length, width }, opening, openings).map(({ part, d }) => {
        const path = (
          <path key={part} className={styles[part]} data-part={part} d={d} />
        );
        return part === 'swing' ? (
          <svg key={part} width={length} height={width}>
            {path}
          </svg>
        ) : (
          path
        );
      })}
    </g>
  );
}

export function RoomPlanDrawing({
  length,
  width,
  openings,
}: RoomPlanDrawingProps) {
  return (
    <svg
      className={styles.drawing}
      viewBox={`0 0 ${length} ${width}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className={styles.contour}
        data-contour=""
        d={contourPath({ length, width }, openings)}
      />
      {openings.map((opening) => (
        <OpeningSymbol
          key={opening.clientId}
          length={length}
          width={width}
          opening={opening}
          openings={openings}
        />
      ))}
    </svg>
  );
}
