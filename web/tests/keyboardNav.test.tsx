// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { useFocusManager } from '../src/hooks/useFocusManager';

function Harness() {
  const [launched, setLaunched] = useState<string | null>(null);
  const focus = useFocusManager({
    cols: 3,
    count: 6,
    active: true,
    onActivate: (index) => setLaunched(`item-${index}`),
  });
  return (
    <div>
      <div ref={focus.containerRef} onKeyDown={focus.onKeyDown} role="group" aria-label="apps">
        {Array.from({ length: 6 }, (_, index) => (
          <button
            key={index}
            data-focus-index={index}
            tabIndex={focus.tabIndexFor(index)}
            onClick={() => setLaunched(`item-${index}`)}
          >
            item-{index}
          </button>
        ))}
      </div>
      <output aria-label="launched">{launched ?? 'none'}</output>
    </div>
  );
}

afterEach(cleanup);

describe('roving tabindex keyboard navigation', () => {
  it('has one tab stop and moves focus with arrow keys', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const buttons = screen.getAllByRole('button');

    expect(buttons[0]?.tabIndex).toBe(0);
    expect(buttons[1]?.tabIndex).toBe(-1);

    await user.tab();
    expect(document.activeElement).toBe(buttons[0]);

    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(document.activeElement).toBe(buttons[1]));

    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(document.activeElement).toBe(buttons[4]));

    await user.keyboard('{Home}');
    await waitFor(() => expect(document.activeElement).toBe(buttons[0]));

    await user.keyboard('{End}');
    await waitFor(() => expect(document.activeElement).toBe(buttons[5]));
  });

  it('activates the focused item with Enter and Space', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const buttons = screen.getAllByRole('button');
    await user.tab();
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(document.activeElement).toBe(buttons[1]));
    await user.keyboard('{ArrowRight}');
    await waitFor(() => expect(document.activeElement).toBe(buttons[2]));

    await user.keyboard('{Enter}');
    expect(screen.getByLabelText('launched').textContent).toBe('item-2');

    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(document.activeElement).toBe(buttons[5]));
    await user.keyboard(' ');
    expect(screen.getByLabelText('launched').textContent).toBe('item-5');
  });
});
