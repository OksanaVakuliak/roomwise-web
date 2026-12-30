import type { RoomLayout } from '@roomwise/calc-engine';
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from '@/test/axe';
import { makeBedroomLayout } from '@/test/fixtures/elements';
import { renderWithProviders } from '@/test/render-with-providers';
import { OpeningsPlan, type OpeningsPlanProps } from './OpeningsPlan';

const DOOR = 'default:DOOR_INTERIOR:1';
const WINDOW = 'default:WINDOW:1';

function setup(overrides: Partial<OpeningsPlanProps> = {}) {
  const props: OpeningsPlanProps = {
    label: 'Room plan',
    lengthCm: 400,
    widthCm: 350,
    layout: makeBedroomLayout(),
    selectedId: null,
    wallLabels: { A: 'A', B: 'B', C: 'C', D: 'D' },
    openingLabel: (opening) => opening.kind,
    distanceLabel: (mm) => `${mm} mm`,
    onSelect: vi.fn(),
    onMove: vi.fn(),
    onMoveEnd: vi.fn(),
    onMoveCancel: vi.fn(),
    onNudge: vi.fn(),
    ...overrides,
  };
  const view = renderWithProviders(<OpeningsPlan {...props} />);
  const door = screen.getByRole('button', { name: 'DOOR_INTERIOR' });
  const window_ = screen.getByRole('button', { name: 'WINDOW' });
  return { ...view, props, door, window: window_ };
}

const primary = { pointerId: 1, isPrimary: true, button: 0 };
const at = (clientX: number, clientY: number) => ({
  ...primary,
  clientX,
  clientY,
});

function startMove(element: HTMLElement) {
  fireEvent.pointerDown(element, at(200, 0));
  fireEvent.pointerMove(element, at(250, 0));
}

function escape() {
  const event = new KeyboardEvent('keydown', {
    key: 'Escape',
    bubbles: true,
    cancelable: true,
  });
  document.body.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 400, 350),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('OpeningsPlan', () => {
  it('is a named application with a button for every opening', () => {
    const { door, window } = setup();
    expect(
      screen.getByRole('application', { name: 'Room plan' }),
    ).toContainElement(door);
    expect(door).toHaveAttribute('type', 'button');
    expect(door).toHaveAttribute('data-opening-id', DOOR);
    expect(door).toHaveAttribute('data-wall', 'A');
    expect(window).toHaveAttribute('data-wall', 'B');
  });

  it('places the buttons with custom properties only', () => {
    const { door } = setup();
    expect(door.style.getPropertyValue('--x')).toBe('0');
    expect(Number(door.style.getPropertyValue('--y'))).toBeCloseTo(6 / 7);
    expect(door.style.getPropertyValue('--span-x')).toBe('0');
    expect(Number(door.style.getPropertyValue('--span-y'))).toBeCloseTo(8 / 35);
  });

  it('labels the four walls', () => {
    setup();
    for (const letter of ['A', 'B', 'C', 'D']) {
      expect(screen.getByText(letter)).toBeInTheDocument();
    }
  });

  it('marks the selected opening and shows its distances to both corners', () => {
    const { door, window } = setup({ selectedId: DOOR });
    expect(door).toHaveAttribute('aria-pressed', 'true');
    expect(window).toHaveAttribute('aria-pressed', 'false');
    const near = screen.getByText('100 mm');
    expect(screen.getByText('2600 mm')).toBeInTheDocument();
    expect(near.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('shows no distances without a selection', () => {
    setup();
    expect(screen.queryByText(/ mm$/)).not.toBeInTheDocument();
  });

  it('selects once on a mouse tap and moves nothing', () => {
    const { window, props } = setup();
    fireEvent.pointerDown(window, at(200, 0));
    fireEvent.pointerMove(window, at(204, 0));
    fireEvent.pointerUp(window, at(204, 0));
    fireEvent.click(window, { detail: 1 });
    expect(props.onSelect).toHaveBeenCalledExactlyOnceWith(WINDOW);
    expect(props.onMove).not.toHaveBeenCalled();
    expect(props.onMoveEnd).not.toHaveBeenCalled();
    expect(props.onMoveCancel).not.toHaveBeenCalled();
  });

  it('selects from the keyboard, also after a gesture without a click', () => {
    const { window, props } = setup();
    fireEvent.click(window, { detail: 0 });
    expect(props.onSelect).toHaveBeenCalledExactlyOnceWith(WINDOW);
    fireEvent.pointerDown(window, at(200, 0));
    fireEvent.pointerCancel(window, at(200, 0));
    fireEvent.click(window, { detail: 0 });
    expect(props.onSelect).toHaveBeenCalledTimes(3);
  });

  it('ignores secondary buttons and non-primary pointers', () => {
    const { window, props } = setup();
    fireEvent.pointerDown(window, { ...at(200, 0), button: 2 });
    fireEvent.pointerDown(window, { ...at(200, 0), isPrimary: false });
    fireEvent.pointerMove(window, at(300, 0));
    expect(props.onSelect).not.toHaveBeenCalled();
    expect(props.onMove).not.toHaveBeenCalled();
  });

  it('moves along the wall and ends once', () => {
    const { window, props } = setup();
    startMove(window);
    fireEvent.pointerMove(window, at(251, 0));
    fireEvent.pointerUp(window, at(251, 0));
    fireEvent.lostPointerCapture(window, at(251, 0));
    expect(window.setPointerCapture).toHaveBeenCalledWith(1);
    expect(props.onMove).toHaveBeenCalledExactlyOnceWith(WINDOW, {
      wall: 'B',
      offsetMm: 1800,
    });
    expect(props.onMoveEnd).toHaveBeenCalledExactlyOnceWith(WINDOW);
    expect(props.onMoveCancel).not.toHaveBeenCalled();
  });

  it('only previews while the pointer is down', () => {
    const { window, props } = setup();
    startMove(window);
    fireEvent.pointerMove(window, at(260, 0));
    fireEvent.pointerMove(window, at(400, 200));
    expect(props.onMove).toHaveBeenCalledTimes(3);
    expect(props.onMoveEnd).not.toHaveBeenCalled();
    expect(props.onNudge).not.toHaveBeenCalled();
    fireEvent.pointerUp(window, at(400, 200));
    expect(props.onMove).toHaveBeenCalledTimes(3);
    expect(props.onMoveEnd).toHaveBeenCalledExactlyOnceWith(WINDOW);
  });

  it('centres under the pointer on a new wall, also after coming back', () => {
    const { window, props } = setup();
    startMove(window);
    fireEvent.pointerMove(window, at(400, 200));
    expect(props.onMove).toHaveBeenLastCalledWith(WINDOW, {
      wall: 'C',
      offsetMm: 1300,
    });
    fireEvent.pointerMove(window, at(250, 0));
    expect(props.onMove).toHaveBeenLastCalledWith(WINDOW, {
      wall: 'B',
      offsetMm: 1800,
    });
    fireEvent.pointerMove(window, at(200, 0));
    expect(props.onMove).toHaveBeenLastCalledWith(WINDOW, {
      wall: 'B',
      offsetMm: 1300,
    });
  });

  it.each([
    [
      'pointercancel',
      (element: HTMLElement) => fireEvent.pointerCancel(element, primary),
    ],
    [
      'lost pointer capture',
      (element: HTMLElement) => fireEvent.lostPointerCapture(element, primary),
    ],
    [
      'a second pointer',
      () => fireEvent.pointerDown(document.body, { pointerId: 2 }),
    ],
    ['Escape', () => escape()],
  ])('cancels once on %s', (_, interrupt) => {
    const { window, props } = setup();
    startMove(window);
    interrupt(window);
    interrupt(window);
    fireEvent.pointerMove(window, at(300, 0));
    fireEvent.pointerUp(window, at(300, 0));
    expect(props.onMove).toHaveBeenCalledOnce();
    expect(props.onMoveCancel).toHaveBeenCalledExactlyOnceWith(WINDOW);
    expect(props.onMoveEnd).not.toHaveBeenCalled();
  });

  it('keeps Escape from the surrounding dialog only during a move', () => {
    const { window } = setup();
    expect(escape().defaultPrevented).toBe(false);
    fireEvent.pointerDown(window, at(200, 0));
    expect(escape().defaultPrevented).toBe(false);
    fireEvent.pointerMove(window, at(250, 0));
    expect(escape().defaultPrevented).toBe(true);
    expect(escape().defaultPrevented).toBe(false);
  });

  it('cancels when it is unmounted during a move', () => {
    const { window, props, unmount } = setup();
    startMove(window);
    unmount();
    expect(props.onMoveCancel).toHaveBeenCalledExactlyOnceWith(WINDOW);
  });

  it('cancels when the dragged opening leaves the layout', () => {
    const { window, props, rerender } = setup();
    startMove(window);
    const layout: RoomLayout = { ...makeBedroomLayout(), openings: [] };
    rerender(<OpeningsPlan {...props} layout={layout} />);
    expect(props.onMoveCancel).toHaveBeenCalledExactlyOnceWith(WINDOW);
  });

  it('has no axe violations', async () => {
    const { container } = setup({ selectedId: WINDOW });
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('OpeningsPlan arrow keys', () => {
  const onWall = (wall: 'A' | 'B' | 'C' | 'D') => {
    const layout = makeBedroomLayout();
    return {
      ...layout,
      openings: layout.openings.map((opening) =>
        opening.clientId === DOOR ? { ...opening, wall } : opening,
      ),
    };
  };

  it.each([
    ['A', 'ArrowUp', 'ArrowLeft'],
    ['B', 'ArrowRight', 'ArrowUp'],
    ['C', 'ArrowDown', 'ArrowLeft'],
    ['D', 'ArrowLeft', 'ArrowUp'],
  ] as const)('nudges along wall %s', (wall, key, across) => {
    const { door, props } = setup({ layout: onWall(wall), selectedId: DOOR });
    expect(fireEvent.keyDown(door, { key })).toBe(false);
    expect(props.onNudge).toHaveBeenCalledExactlyOnceWith(DOOR, 50);
    fireEvent.keyDown(door, { key, shiftKey: true });
    expect(props.onNudge).toHaveBeenLastCalledWith(DOOR, 10);
    expect(fireEvent.keyDown(door, { key: across })).toBe(true);
    expect(props.onNudge).toHaveBeenCalledTimes(2);
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it.each(['ctrlKey', 'altKey', 'metaKey'])('leaves %s alone', (modifier) => {
    const { door, props } = setup();
    const init = { key: 'ArrowUp', [modifier]: true };
    expect(fireEvent.keyDown(door, init)).toBe(true);
    expect(props.onNudge).not.toHaveBeenCalled();
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it('selects an unselected opening before nudging it', () => {
    const calls: string[] = [];
    const { window } = setup({
      selectedId: DOOR,
      onSelect: (id) => calls.push(`select ${id}`),
      onNudge: (id, delta) => calls.push(`nudge ${id} ${delta}`),
    });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(calls).toEqual([`select ${WINDOW}`, `nudge ${WINDOW} -50`]);
  });

  it('does nothing during a drag', () => {
    const { window, props } = setup();
    startMove(window);
    expect(fireEvent.keyDown(window, { key: 'ArrowRight' })).toBe(false);
    expect(props.onNudge).not.toHaveBeenCalled();
    expect(props.onSelect).toHaveBeenCalledTimes(1);
  });
});
