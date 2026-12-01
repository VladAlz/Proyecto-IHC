import { BadRequestException } from '@nestjs/common';
import { DomAuditIssue, DomAuditStrength, ImageAuditReport, ImageOrientation } from './redesign.types';

export const ALLOWED_IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ParsedImageResult {
  mimeType: string;
  dataBase64: string;
  normalizedDataUrl: string;
  audit: ImageAuditReport;
}

const DATA_URL_RE = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i;

function readPngDimensions(buf: Buffer): { width: number; height: number } | undefined {
  if (buf.length < 24) return undefined;
  const sig = buf.subarray(0, 8);
  const expected = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!sig.equals(expected)) return undefined;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function readJpegDimensions(buf: Buffer): { width: number; height: number } | undefined {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return undefined;
  let offset = 2;
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    // SOF0, SOF1, SOF2
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (offset + 9 >= buf.length) return undefined;
      return {
        height: buf.readUInt16BE(offset + 5),
        width: buf.readUInt16BE(offset + 7),
      };
    }
    if (marker === 0xd9 || marker === 0xda) break;
    const len = buf.readUInt16BE(offset + 2);
    if (len < 2) break;
    offset += 2 + len;
  }
  return undefined;
}

function readWebpDimensions(buf: Buffer): { width: number; height: number } | undefined {
  if (buf.length < 30) return undefined;
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return undefined;
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X' && buf.length >= 30) {
    const w = 1 + buf.readUIntLE(24, 3);
    const h = 1 + buf.readUIntLE(27, 3);
    return { width: w, height: h };
  }
  if (chunk === 'VP8 ' && buf.length >= 30) {
    return {
      width: buf.readUInt16LE(26) & 0x3fff,
      height: buf.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === 'VP8L' && buf.length >= 25) {
    const bits = buf.readUInt32LE(21);
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >> 14) & 0x3fff) + 1,
    };
  }
  return undefined;
}

function detectDimensions(buf: Buffer, mimeType: string): { width: number; height: number } | undefined {
  if (mimeType === 'image/png') return readPngDimensions(buf);
  if (mimeType === 'image/jpeg') return readJpegDimensions(buf);
  if (mimeType === 'image/webp') return readWebpDimensions(buf);
  return undefined;
}

function formatRatio(width?: number, height?: number): string | undefined {
  if (!width || !height) return undefined;
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.08) return '16:9';
  if (Math.abs(ratio - 16 / 10) < 0.08) return '16:10';
  if (Math.abs(ratio - 4 / 3) < 0.08) return '4:3';
  if (Math.abs(ratio - 9 / 16) < 0.08) return '9:16';
  return `${(Math.round(ratio * 100) / 100).toFixed(2)}:1`;
}

export function parseAndInspectImage(dataUrl: string, fileName?: string): ParsedImageResult {
  const trimmed = (dataUrl || '').trim();
  const match = trimmed.match(DATA_URL_RE);
  if (!match) {
    throw new BadRequestException(
      'Formato de imagen no válido. Usa una captura PNG, JPG/JPEG o WebP en base64.',
    );
  }

  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const dataBase64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(dataBase64, 'base64');

  if (!buffer.length) {
    throw new BadRequestException('La imagen cargada está vacía o dañada.');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    const mb = (buffer.length / (1024 * 1024)).toFixed(1);
    throw new BadRequestException(`La imagen pesa ${mb} MB y supera el límite permitido de 5 MB.`);
  }

  const dims = detectDimensions(buffer, mimeType);
  const width = dims?.width;
  const height = dims?.height;

  let orientation: ImageOrientation = 'unknown';
  let viewportHint = 'Captura de interfaz';
  if (width && height) {
    if (width > height * 1.15) {
      orientation = 'desktop-landscape';
      viewportHint = `Escritorio / Horizontal (${width}×${height} px)`;
    } else if (height > width * 1.15) {
      orientation = 'mobile-portrait';
      viewportHint = `Móvil / Vertical (${width}×${height} px)`;
    } else {
      orientation = 'square';
      viewportHint = `Proporción cuadrada (${width}×${height} px)`;
    }
  }

  const strengths: DomAuditStrength[] = [];
  const issues: DomAuditIssue[] = [];

  if (width && height) {
    if (width >= 360 && height >= 480) {
      strengths.push({
        aspecto: `Captura legible en resolución ${width}×${height} px`,
        evidencia: `${viewportHint}${fileName ? ` · Archivo: ${fileName}` : ''}.`,
        principio_ihc: 'Inspección visual de interfaz y contexto de dispositivo',
      });
    } else {
      issues.push({
        titulo: 'Resolución de captura muy baja para inspección de legibilidad',
        descripcion: `La imagen mide ${width}×${height} px, lo que dificulta evaluar detalles finos de tipografía y contraste.`,
        categoria: 'Jerarquía visual',
        heuristica: 'Nielsen #8: Diseño estético y minimalista',
        severidad: 2,
        pantalla: 'Captura completa',
        evidencia: `Dimensiones detectadas: ${width}×${height} px.`,
      });
    }
  }

  if (orientation === 'mobile-portrait') {
    strengths.push({
      aspecto: 'Contexto móvil vertical detectado',
      evidencia: `Proporción ${formatRatio(width, height) || 'vertical'} apta para evaluar áreas táctiles ≥ 44 px y flujo en una columna.`,
      principio_ihc: 'Ley de Fitts y WCAG 1.4.10 Reflow móvil',
    });
  } else if (orientation === 'desktop-landscape') {
    strengths.push({
      aspecto: 'Contexto de escritorio horizontal detectado',
      evidencia: `Proporción ${formatRatio(width, height) || 'panorámica'} apta para evaluar jerarquía visual, escaneo en F/Z y densidad.`,
      principio_ihc: 'Leyes Gestalt (Proximidad y Figura-Fondo)',
    });
  }

  return {
    mimeType,
    dataBase64,
    normalizedDataUrl: `data:${mimeType};base64,${dataBase64}`,
    audit: {
      fileName: fileName?.trim() || undefined,
      mimeType,
      sizeBytes: buffer.length,
      width,
      height,
      aspectRatio: formatRatio(width, height),
      orientation,
      viewportHint,
      strengths,
      issues,
    },
  };
}
