import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '@/test/axe';
import {
  forEachLocale,
  renderWithProviders,
} from '@/test/render-with-providers';
import { CountStepper, type CountStepperProps } from './CountStepper';

const props: CountStepperProps = {
  label: 'Windows',
  value: 2,
  onValueChange: () => {},
  decreaseLabel: 'Remove a window',
  increaseLabel: 'Add a window',
};

const decrease = () =>
  screen.getByRole('button', { name: props.decreaseLabel });
const increase = () =>
  screen.getByRole('button', { name: props.increaseLabel });
const region = (container: HTMLElement) => {
  const element = container.querySelector('[role="status"]');
  if (!element) throw new Error('no status region');
  return element;
};

function Stateful(overrides: Partial<CountStepperProps>) {
  const [value, setValue] = useState(overrides.value ?? props.value);
  return (
    <CountStepper
      {...props}
      {...overrides}
      value={value}
      onValueChange={setValue}
    />
  );
}

describe('CountStepper', () => {
  it('names the group by the visible label and shows the number', () => {
    const { container } = renderWithProviders(<CountStepper {...props} />);
    expect(screen.getByRole('group', { name: 'Windows' })).not.toHaveAttribute(
      'aria-describedby',
    );
    const output = container.querySelector('output');
    expect(output).toHaveTextContent('2');
    expect(output).toHaveClass('num');
  });

  it('reports the next value from each button', () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <CountStepper {...props} onValueChange={onValueChange} />,
    );
    fireEvent.click(increase());
    fireEvent.click(decrease());
    expect(onValueChange.mock.calls).toEqual([[3], [1]]);
  });

  it.each([
    ['default min', { value: 0 }, decrease, increase],
    ['min', { value: 1, min: 1 }, decrease, increase],
    ['max', { value: 4, max: 4 }, increase, decrease],
  ])('blocks the button at the %s', (_, bounds, blocked, free) => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <CountStepper {...props} {...bounds} onValueChange={onValueChange} />,
    );
    expect(blocked()).toHaveAttribute('aria-disabled', 'true');
    expect(blocked()).not.toHaveAttribute('disabled');
    expect(free()).not.toHaveAttribute('aria-disabled');
    fireEvent.click(blocked());
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it('blocks both buttons when disabled and says why', () => {
    const onValueChange = vi.fn();
    renderWithProviders(
      <CountStepper
        {...props}
        disabled
        reason="No wall left"
        onValueChange={onValueChange}
      />,
    );
    for (const button of [decrease(), increase()]) {
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).not.toHaveAttribute('disabled');
      fireEvent.click(button);
    }
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole('group')).toHaveAccessibleDescription(
      'No wall left',
    );
  });

  it('keeps focus on the button that reaches the bound', () => {
    renderWithProviders(<Stateful value={1} />);
    decrease().focus();
    fireEvent.click(decrease());
    expect(decrease()).toHaveAttribute('aria-disabled', 'true');
    expect(decrease()).toHaveFocus();
  });

  it('leaves Enter and Space to the native button', () => {
    renderWithProviders(<CountStepper {...props} />);
    for (const button of [decrease(), increase()]) {
      expect(button.tagName).toBe('BUTTON');
      expect(button).toHaveAttribute('type', 'button');
      button.focus();
      expect(button).toHaveFocus();
      expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(true);
      expect(fireEvent.keyUp(button, { key: ' ' })).toBe(true);
    }
  });

  it('fills the existing status region when a reason appears', () => {
    const { container, rerender } = renderWithProviders(
      <CountStepper {...props} />,
    );
    const status = region(container);
    expect(status).toBeEmptyDOMElement();
    rerender(<CountStepper {...props} reason="No wall left" />);
    expect(region(container)).toBe(status);
    expect(status).toHaveTextContent('No wall left');
    expect(screen.getByRole('group')).toHaveAccessibleDescription(
      'No wall left',
    );
  });

  it.each(forEachLocale)('has no axe violations (%s)', async (locale) => {
    const { container, rerender } = renderWithProviders(
      <CountStepper {...props} />,
      { locale },
    );
    expect(await axe(container)).toHaveNoViolations();
    rerender(<CountStepper {...props} disabled reason="No wall left" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
