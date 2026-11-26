/** Triggers a browser download for a Blob, guarded for non-browser test environments. */
export function triggerBlobDownload(blob, filename) {
  if (!(blob instanceof Blob) || typeof URL.createObjectURL !== 'function') {
    return;
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename || 'download';
  document.body.appendChild(link);
  link.click();
  link.remove();

  if (typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(objectUrl);
  }
}
