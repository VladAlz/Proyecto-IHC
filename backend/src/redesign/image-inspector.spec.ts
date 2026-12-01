import { BadRequestException } from '@nestjs/common';
import { MAX_IMAGE_BYTES, parseAndInspectImage } from './image-inspector';

function makePngDataUrl(width: number, height: number): string {
  const buf = Buffer.alloc(32);
  // PNG signature
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  // IHDR length = 13
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

describe('image-inspector', () => {
  it('parsea una captura PNG válida, extrae dimensiones y detecta orientación de escritorio', () => {
    const res = parseAndInspectImage(makePngDataUrl(1280, 720), 'checkout.png');
    expect(res.mimeType).toBe('image/png');
    expect(res.audit.fileName).toBe('checkout.png');
    expect(res.audit.width).toBe(1280);
    expect(res.audit.height).toBe(720);
    expect(res.audit.orientation).toBe('desktop-landscape');
    expect(res.audit.aspectRatio).toBe('16:9');
    expect(res.audit.strengths.length).toBeGreaterThanOrEqual(2);
  });

  it('detecta orientación móvil vertical y señala baja resolución cuando es muy pequeña', () => {
    const mobile = parseAndInspectImage(makePngDataUrl(390, 844), 'mobile.png');
    expect(mobile.audit.orientation).toBe('mobile-portrait');
    expect(mobile.audit.issues).toHaveLength(0);

    const tiny = parseAndInspectImage(makePngDataUrl(200, 150), 'tiny.png');
    expect(tiny.audit.issues.length).toBeGreaterThanOrEqual(1);
  });

  it('rechaza formatos no soportados y archivos que superan 5 MB', () => {
    expect(() => parseAndInspectImage('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toThrow(BadRequestException);
    expect(() => parseAndInspectImage('not-a-data-url')).toThrow(BadRequestException);

    const hugeBase64 = Buffer.alloc(MAX_IMAGE_BYTES + 1024).toString('base64');
    expect(() => parseAndInspectImage(`data:image/png;base64,${hugeBase64}`)).toThrow(BadRequestException);
  });
});
