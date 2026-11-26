import { describe, expect, it, vi } from 'vitest';
import { resolvePhotoExportFilename, sharePhotoBlob } from './web-share';

describe('web-share helper', () => {
  it('shares File via native Web Share API when canShare({ files }) is supported', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const canShareMock = vi.fn().mockReturnValue(true);
    const downloadFn = vi.fn();
    const blob = new Blob(['webp-data'], { type: 'image/webp' });

    const result = await sharePhotoBlob({
      blob,
      filename: 'sunset-edited.webp',
      title: 'Sunset',
      navigatorImpl: { canShare: canShareMock, share: shareMock },
      clipboardItemCtor: undefined,
      downloadFn,
    });

    expect(canShareMock).toHaveBeenCalledTimes(1);
    expect(shareMock).toHaveBeenCalledTimes(1);
    const shareArg = shareMock.mock.calls[0][0];
    expect(shareArg.title).toBe('Sunset');
    expect(shareArg.files[0]).toBeInstanceOf(File);
    expect(shareArg.files[0].name).toBe('sunset-edited.webp');
    expect(downloadFn).not.toHaveBeenCalled();
    expect(result).toEqual({
      method: 'web-share',
      cancelled: false,
      message: 'Opened share sheet',
    });
  });

  it('treats Web Share AbortError as a clean user cancellation without fallback download', async () => {
    const abortErr = Object.assign(new Error('Cancelled'), { name: 'AbortError' });
    const downloadFn = vi.fn();
    const blob = new Blob(['jpg-data'], { type: 'image/jpeg' });

    const result = await sharePhotoBlob({
      blob,
      filename: 'trip.jpg',
      navigatorImpl: {
        canShare: () => true,
        share: vi.fn().mockRejectedValue(abortErr),
      },
      downloadFn,
    });

    expect(downloadFn).not.toHaveBeenCalled();
    expect(result).toEqual({
      method: 'web-share',
      cancelled: true,
      message: null,
    });
  });

  it('falls back to ClipboardItem when Web Share is unavailable and downloads when Clipboard rejects', async () => {
    const blob = new Blob(['png-data'], { type: 'image/png' });
    const clipboardWrite = vi.fn().mockResolvedValue(undefined);
    class FakeClipboardItem {
      constructor(items) {
        this.items = items;
      }
    }
    const downloadFn = vi.fn();

    const clipResult = await sharePhotoBlob({
      blob,
      filename: 'booth.png',
      navigatorImpl: { clipboard: { write: clipboardWrite } },
      clipboardItemCtor: FakeClipboardItem,
      downloadFn,
    });

    expect(clipboardWrite).toHaveBeenCalledTimes(1);
    expect(downloadFn).not.toHaveBeenCalled();
    expect(clipResult).toEqual({
      method: 'clipboard',
      cancelled: false,
      message: 'Copied image to clipboard',
    });

    const failingClipboardWrite = vi.fn().mockRejectedValue(new Error('Type unsupported'));
    const dlResult = await sharePhotoBlob({
      blob,
      filename: 'booth.png',
      navigatorImpl: { clipboard: { write: failingClipboardWrite } },
      clipboardItemCtor: FakeClipboardItem,
      downloadFn,
    });

    expect(downloadFn).toHaveBeenCalledWith(blob, 'booth.png');
    expect(dlResult).toEqual({
      method: 'download',
      cancelled: false,
      message: 'Downloaded image for sharing',
    });
  });

  it('resolves edited vs original export filenames from blob MIME type', () => {
    expect(
      resolvePhotoExportFilename(
        { filename: 'portrait.png' },
        new Blob(['x'], { type: 'image/webp' }),
        { version: 'edited' }
      )
    ).toBe('portrait-edited.webp');
    expect(
      resolvePhotoExportFilename(
        { filename: 'portrait.png' },
        new Blob(['x'], { type: 'image/png' }),
        { version: 'original' }
      )
    ).toBe('portrait.png');
  });
});
