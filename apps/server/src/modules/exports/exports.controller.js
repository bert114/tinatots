/** Handles POST /api/exports/zip by streaming ZIP archives cleanly after ownership verification. */
export async function exportPhotosZip(req, res, next) {
  const { exportsService, zipExporter } = req.app.locals.deps;
  const { albumId, photoIds, version = 'edited', stripExif = true } = req.body;

  const plan = await exportsService.resolveZipExportEntries({
    userId: req.localUser.id,
    albumId,
    photoIds,
    version,
  });

  const safeFilename = String(plan.archiveFilename || 'photostudio-export.zip').replace(
    /["\\\r\n]/g,
    '_'
  );

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  res.setHeader('Cache-Control', 'private, no-store');

  try {
    await zipExporter.streamZipToResponse({
      res,
      entries: plan.entries,
      fetchBufferFn: exportsService.fetchEntryBuffer,
      stripExif,
    });
  } catch (err) {
    if (!res.headersSent) {
      next(err);
      return;
    }
    res.destroy(err);
  }
}
