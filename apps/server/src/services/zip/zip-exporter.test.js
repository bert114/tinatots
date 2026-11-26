import { PassThrough } from 'node:stream';
import zlib from 'node:zlib';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { createImageProcessor } from '../media/image-processor.js';
import { buildUniqueZipEntryName, createZipExporter } from './zip-exporter.js';

function extractFirstZipEntries(zipBuffer) {
  const entries = [];
  let offset = 0;

  while (offset + 30 <= zipBuffer.length) {
    if (zipBuffer.readUInt32LE(offset) !== 0x04034b50) {
      break;
    }
    const compressionMethod = zipBuffer.readUInt16LE(offset + 8);
    const flags = zipBuffer.readUInt16LE(offset + 6);
    let compressedSize = zipBuffer.readUInt32LE(offset + 18);
    const nameLen = zipBuffer.readUInt16LE(offset + 26);
    const extraLen = zipBuffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const filename = zipBuffer.subarray(nameStart, nameStart + nameLen).toString('utf8');

    let dataEnd;
    if ((flags & 0x08) !== 0) {
      // Data descriptor follows compressed payload (signature 0x08074b50)
      const ddSig = Buffer.from([0x50, 0x4b, 0x07, 0x08]);
      const ddOffset = zipBuffer.indexOf(ddSig, dataStart);
      if (ddOffset === -1) {
        break;
      }
      compressedSize = zipBuffer.readUInt32LE(ddOffset + 8);
      dataEnd = ddOffset;
      offset = ddOffset + 16;
    } else {
      dataEnd = dataStart + compressedSize;
      offset = dataEnd;
    }

    const compressedData = zipBuffer.subarray(dataStart, dataStart + compressedSize);
    const content =
      compressionMethod === 8 ? zlib.inflateRawSync(compressedData) : compressedData;
    entries.push({ filename, content });
  }

  return entries;
}

describe('zip-exporter', () => {
  it('sanitizes filenames and deduplicates case-insensitive collisions', () => {
    const used = new Set();
    expect(buildUniqueZipEntryName('../beach/Sunset.JPEG', used, 'jpg')).toBe('.._beach_Sunset.jpg');
    expect(buildUniqueZipEntryName('Sunset.png', used, 'jpg')).toBe('Sunset.jpg');
    expect(buildUniqueZipEntryName('sunset.jpg', used, 'jpg')).toBe('sunset (2).jpg');
    expect(buildUniqueZipEntryName('Sunset.JPG', used, 'jpg')).toBe('Sunset (3).jpg');
  });

  it('streams a valid ZIP archive sequentially and strips EXIF/GPS metadata by default', async () => {
    const jpegWithExif = await sharp({
      create: {
        width: 120,
        height: 90,
        channels: 3,
        background: { r: 25, g: 130, b: 210 },
      },
    })
      .withMetadata({
        exif: {
          IFD0: { Make: 'Canon' },
          IFD3: { GPSLatitudeRef: 'N' },
        },
      })
      .jpeg()
      .toBuffer();

    const imageProcessor = createImageProcessor();
    const zipExporter = createZipExporter({ imageProcessor });

    const fetchOrder = [];
    const fetchBufferFn = vi.fn(async (entry) => {
      fetchOrder.push(entry.id);
      return jpegWithExif;
    });

    const out = new PassThrough();
    const chunks = [];
    out.on('data', (chunk) => chunks.push(chunk));

    await zipExporter.streamZipToResponse({
      res: out,
      entries: [
        { id: 'p1', filename: 'beach.jpg', targetKey: 'originals/u1/p1.jpg' },
        { id: 'p2', filename: 'beach.jpg', targetKey: 'originals/u1/p2.jpg' },
      ],
      fetchBufferFn,
      stripExif: true,
    });

    const zipBuffer = Buffer.concat(chunks);
    expect(zipBuffer.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    expect(fetchOrder).toEqual(['p1', 'p2']);

    const extracted = extractFirstZipEntries(zipBuffer);
    expect(extracted.map((e) => e.filename)).toEqual(['beach.jpg', 'beach (2).jpg']);
    for (const item of extracted) {
      const meta = await sharp(item.content).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.width).toBe(120);
      expect(meta.height).toBe(90);
    }
  });
});
