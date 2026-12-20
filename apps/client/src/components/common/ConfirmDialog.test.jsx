import { fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

function Harness({ onConfirm = vi.fn(), isPending = false, error = null, destructive = true }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  return (
    <div>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)}>
        Delete photo…
      </button>
      <button type="button">Other page control</button>
      <ConfirmDialog
        isOpen={open}
        title="Delete this photo forever?"
        description="This cannot be undone."
        confirmLabel="Delete photo"
        pendingLabel="Deleting…"
        cancelLabel="Keep photo"
        destructive={destructive}
        isPending={isPending}
        error={error}
        returnFocusRef={triggerRef}
        onCancel={() => setOpen(false)}
        onConfirm={onConfirm}
      />
    </div>
  );
}

describe('ConfirmDialog', () => {
  it('opens as an alertdialog, focuses the safe action, inerts the page, and restores focus', () => {
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Delete photo…' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('alertdialog', { name: 'Delete this photo forever?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('This cannot be undone.');
    expect(screen.getByRole('button', { name: 'Keep photo' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Other page control' })).not.toBeInTheDocument();
    expect(trigger.closest('[inert]')).not.toBeNull();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(trigger.closest('[inert]')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('traps Tab between the two actions and blocks page key handlers', () => {
    const pageKeyHandler = vi.fn();
    window.addEventListener('keydown', pageKeyHandler);
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete photo…' }));

    const keep = screen.getByRole('button', { name: 'Keep photo' });
    const confirm = screen.getByRole('button', { name: 'Delete photo' });
    confirm.focus();
    fireEvent.keyDown(confirm, { key: 'Tab' });
    expect(keep).toHaveFocus();
    fireEvent.keyDown(keep, { key: 'Tab', shiftKey: true });
    expect(confirm).toHaveFocus();
    fireEvent.keyDown(confirm, { key: 'ArrowRight' });
    expect(pageKeyHandler).not.toHaveBeenCalled();
    window.removeEventListener('keydown', pageKeyHandler);
  });

  it('runs the confirmed action and disables both actions while pending', () => {
    const onConfirm = vi.fn();
    const { rerender } = render(<Harness onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete photo…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete photo' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rerender(<Harness onConfirm={onConfirm} isPending />);
    const pendingBtn = screen.getByRole('button', { name: 'Deleting…' });
    expect(pendingBtn).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Keep photo' })).toBeDisabled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    rerender(<Harness onConfirm={onConfirm} error="Could not delete. Try again." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not delete. Try again.');
    expect(screen.getByRole('button', { name: 'Delete photo' })).toBeEnabled();
  });

  it('uses role="dialog" for non-destructive confirmations', () => {
    render(<Harness destructive={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete photo…' }));
    expect(screen.getByRole('dialog', { name: 'Delete this photo forever?' })).toBeInTheDocument();
  });
});
