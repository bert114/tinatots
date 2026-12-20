import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PhotoLightbox } from './PhotoLightbox';

const photos = ['first', 'second', 'third'].map((id) => ({
  id, filename: id + '.jpg', viewUrl: '/' + id + '.jpg', mimeType: 'image/jpeg',
  sizeBytes: 1000, width: 800, height: 600,
}));

function Viewer({ items = photos, enabled = true, onNavigate = () => {}, ...props }) {
  const [photo, setPhoto] = useState(items[0]);
  return <PhotoLightbox photo={photo} photos={items} activeIndex={items.indexOf(photo)}
    slideshowEnabled={enabled} onNavigate={(next) => { onNavigate(next); setPhoto(next); }}
    onClose={() => {}} {...props} />;
}
const tick = (ms = 5000) => act(() => vi.advanceTimersByTime(ms));
const load = () => fireEvent.load(screen.getByRole('img'));
const play = () => fireEvent.click(screen.getByRole('button', { name: 'Play slideshow' }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Library slideshow', () => {
  it('starts paused, waits five seconds after loading, stops at the end and replays', () => {
    const navigate = vi.fn();
    render(<Viewer onNavigate={navigate} />);
    load();
    tick(10000);
    expect(navigate).not.toHaveBeenCalled();
    play();
    tick(4999);
    expect(navigate).not.toHaveBeenCalled();
    tick(1);
    expect(navigate).toHaveBeenLastCalledWith(photos[1]);
    tick(10000);
    expect(navigate).toHaveBeenCalledTimes(1);
    load();
    tick();
    expect(navigate).toHaveBeenLastCalledWith(photos[2]);
    load();
    expect(screen.getByRole('button', { name: 'Replay slideshow' })).toBeEnabled();
    tick(10000);
    expect(navigate).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Replay slideshow' }));
    expect(navigate).toHaveBeenLastCalledWith(photos[0]);
    load();
    tick();
    expect(navigate).toHaveBeenLastCalledWith(photos[1]);
  });

  it('pauses and gives a full five seconds on resume', () => {
    const navigate = vi.fn();
    render(<Viewer onNavigate={navigate} />);
    load(); play(); tick(2000);
    fireEvent.click(screen.getByRole('button', { name: 'Pause slideshow' }));
    tick(10000);
    expect(navigate).not.toHaveBeenCalled();
    play(); tick(4999);
    expect(navigate).not.toHaveBeenCalled();
    tick(1);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('pauses on manual navigation and Info, preserving the current photo', () => {
    render(<Viewer />);
    load(); play();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    load();
    expect(screen.getByRole('button', { name: 'Play slideshow' })).toBeEnabled();
    play();
    fireEvent.click(screen.getByRole('button', { name: 'Info' }));
    expect(screen.getByRole('button', { name: 'Play slideshow' })).toBeDisabled();
    tick(10000);
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-label', 'second.jpg');
    fireEvent.change(screen.getByLabelText('Filename'), { target: { value: 'changed.jpg' } });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('alertdialog', { name: 'Discard unsaved changes?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /keep editing/i }));
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-label', 'second.jpg');
  });

  it('pauses on an image failure and permits retry', () => {
    render(<Viewer />);
    load(); play(); tick();
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByRole('button', { name: 'Play slideshow' })).toBeDisabled();
    tick(10000);
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-label', 'second.jpg');
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    load();
    expect(screen.getByRole('button', { name: 'Play slideshow' })).toBeEnabled();
  });

  it('pauses when hidden and stays paused when the tab becomes visible', () => {
    const navigate = vi.fn();
    render(<Viewer onNavigate={navigate} />);
    load(); play();
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    fireEvent(document, new Event('visibilitychange'));
    tick(10000);
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Play slideshow' })).toBeEnabled();
  });

  it('cleans up playback on close and reopens paused', () => {
    const navigate = vi.fn();
    const view = render(<Viewer onNavigate={navigate} />);
    load(); play(); view.unmount(); tick(10000);
    expect(navigate).not.toHaveBeenCalled();
    render(<Viewer />);
    load();
    expect(screen.getByRole('button', { name: 'Play slideshow' })).toBeEnabled();
  });

  it.each(['isDownloading', 'isSharing', 'isUpdating'])('stops for %s and requires explicit resume', (operation) => {
    const navigate = vi.fn();
    const view = render(<Viewer onNavigate={navigate} />);
    load(); play();
    view.rerender(<Viewer onNavigate={navigate} {...{ [operation]: true }} />);
    tick(10000);
    expect(navigate).not.toHaveBeenCalled();
    view.rerender(<Viewer onNavigate={navigate} />);
    expect(screen.getByRole('button', { name: 'Play slideshow' })).toBeEnabled();
    tick(10000);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('hides controls for single photos, disabled scopes and Trash', () => {
    const view = render(<Viewer items={[photos[0]]} />);
    expect(screen.queryByRole('button', { name: /slideshow/i })).toBeNull();
    view.rerender(<Viewer enabled={false} />);
    expect(screen.queryByRole('button', { name: /slideshow/i })).toBeNull();
    view.rerender(<Viewer key="trash" items={photos.map((p) => ({ ...p, isTrashed: true }))} />);
    expect(screen.queryByRole('button', { name: /slideshow/i })).toBeNull();
  });
});
