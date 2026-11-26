import { triggerBlobDownload } from './download';

/** Resolves a safe download/share filename matching the returned blob MIME type. */
export function resolvePhotoExportFilename(photo, blob, options = {}) {
  const baseName = photo?.filename?.replace(/\.[^.]+$/, '') || 'photo';
  const extFromBlob =
    blob instanceof Blob && blob.type === 'image/webp'
      ? 'webp'
      : blob instanceof Blob && blob.type === 'image/png'
        ? 'png'
        : blob instanceof Blob && blob.type === 'image/jpeg'
          ? 'jpg'
          : photo?.filename?.split('.').pop() || 'jpg';

  if (options?.version === 'edited' && blob instanceof Blob && blob.type) {
    return `${baseName}-edited.${extFromBlob}`;
  }
  return photo?.filename || `${baseName}.${extFromBlob}`;
}

/**
 * Shares an image Blob via native Web Share API (`navigator.share({ files })`),
 * falling back to Clipboard image copy (`ClipboardItem`) or direct blob download.
 */
export async function sharePhotoBlob({
  blob,
  filename = 'photo.jpg',
  title = filename,
  navigatorImpl = globalThis.navigator,
  clipboardItemCtor = globalThis.ClipboardItem,
  downloadFn = triggerBlobDownload,
} = {}) {
  if (!(blob instanceof Blob)) {
    return { method: 'none', cancelled: false, message: null };
  }

  const fileType = blob.type || 'image/jpeg';
  const file = typeof File === 'function' ? new File([blob], filename, { type: fileType }) : null;

  if (
    file &&
    typeof navigatorImpl?.share === 'function' &&
    typeof navigatorImpl?.canShare === 'function' &&
    navigatorImpl.canShare({ files: [file] })
  ) {
    try {
      await navigatorImpl.share({ files: [file], title });
      return {
        method: 'web-share',
        cancelled: false,
        message: 'Opened share sheet',
      };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { method: 'web-share', cancelled: true, message: null };
      }
      // Fall through to clipboard or direct download on unsupported/non-abort share errors.
    }
  }

  if (
    typeof clipboardItemCtor === 'function' &&
    typeof navigatorImpl?.clipboard?.write === 'function'
  ) {
    try {
      await navigatorImpl.clipboard.write([new clipboardItemCtor({ [fileType]: blob })]);
      return {
        method: 'clipboard',
        cancelled: false,
        message: 'Copied image to clipboard',
      };
    } catch {
      // Clipboard image writes (e.g. non-PNG types on Chromium) fall back cleanly to download.
    }
  }

  downloadFn(blob, filename);
  return {
    method: 'download',
    cancelled: false,
    message: 'Downloaded image for sharing',
  };
}
