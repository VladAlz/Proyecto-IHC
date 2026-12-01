import { DomAuditIssue, DomAuditReport, DomAuditStrength } from './redesign.types';

const MAX_HTML_BYTES = 200 * 1024;

function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractAttr(tag: string, attr: string): string | undefined {
  const re = new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = tag.match(re);
  return (m?.[1] ?? m?.[2] ?? m?.[3])?.trim();
}

const VAGUE_LINK_RE = /^(clic\s*aqu[ií]|click\s*here|aqu[ií]|ver\s*m[aá]s|leer\s*m[aá]s|m[aá]s|here|more|link)$/i;

export function inspectHtmlStructure(html: string): DomAuditReport {
  const cleanHtml = html.slice(0, MAX_HTML_BYTES);

  const htmlTagMatch = cleanHtml.match(/<html\b[^>]*>/i);
  const lang = htmlTagMatch ? extractAttr(htmlTagMatch[0], 'lang') : undefined;
  const titleMatch = cleanHtml.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]).slice(0, 140) : undefined;
  const hasViewport = /<meta\b[^>]*name\s*=\s*["']viewport["'][^>]*>/i.test(cleanHtml);

  const landmarkSet = new Set<string>();
  for (const tag of ['header', 'nav', 'main', 'footer', 'aside']) {
    if (new RegExp(`<${tag}\\b`, 'i').test(cleanHtml)) landmarkSet.add(tag);
  }
  if (/role\s*=\s*["']main["']/i.test(cleanHtml)) landmarkSet.add('main');
  if (/role\s*=\s*["']navigation["']/i.test(cleanHtml)) landmarkSet.add('nav');
  if (/role\s*=\s*["']banner["']/i.test(cleanHtml)) landmarkSet.add('header');
  const landmarks = [...landmarkSet];

  const headings: { level: number; text: string }[] = [];
  const headingRe = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let hm: RegExpExecArray | null;
  while ((hm = headingRe.exec(cleanHtml)) !== null && headings.length < 30) {
    const text = stripTags(hm[2]).slice(0, 100);
    if (text) headings.push({ level: Number(hm[1]), text });
  }

  // Labels map for <label for="...">
  const labelForIds = new Set<string>();
  const labelTexts: string[] = [];
  const labelRe = /<label\b([^>]*)>([\s\S]*?)<\/label>/gi;
  let lm: RegExpExecArray | null;
  while ((lm = labelRe.exec(cleanHtml)) !== null) {
    const forId = extractAttr(lm[1], 'for');
    if (forId) labelForIds.add(forId);
    const txt = stripTags(lm[2]).slice(0, 80);
    if (txt) labelTexts.push(txt);
  }

  const formTags = cleanHtml.match(/<form\b/gi) || [];
  const controlRe = /<(input|select|textarea)\b([^>]*)>/gi;
  let inputs = 0;
  let inputsWithoutLabel = 0;
  const extractedLabels = new Set<string>();
  if (title) extractedLabels.add(title);
  headings.slice(0, 6).forEach((h) => extractedLabels.add(h.text));
  labelTexts.slice(0, 10).forEach((t) => extractedLabels.add(t));

  let cm: RegExpExecArray | null;
  while ((cm = controlRe.exec(cleanHtml)) !== null) {
    const tagName = cm[1].toLowerCase();
    const attrs = cm[2];
    const type = (extractAttr(attrs, 'type') || 'text').toLowerCase();
    if (tagName === 'input' && ['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) {
      const val = extractAttr(attrs, 'value');
      if (val) extractedLabels.add(val);
      continue;
    }
    inputs += 1;
    const id = extractAttr(attrs, 'id');
    const ariaLabel = extractAttr(attrs, 'aria-label');
    const ariaLabelledBy = extractAttr(attrs, 'aria-labelledby');
    const placeholder = extractAttr(attrs, 'placeholder');
    const name = extractAttr(attrs, 'name');
    if (placeholder) extractedLabels.add(placeholder);
    else if (ariaLabel) extractedLabels.add(ariaLabel);
    else if (name) extractedLabels.add(name);

    const hasExplicitLabel = Boolean((id && labelForIds.has(id)) || ariaLabel || ariaLabelledBy);
    // Also detect wrapped label (<label>...<input ...></label>) approximately
    const idx = cm.index;
    const before = cleanHtml.slice(Math.max(0, idx - 180), idx);
    const wrappedInLabel = /<label\b[^>]*>[^<]*$/i.test(before) || (/<label\b/i.test(before) && !/<\/label>/i.test(before));
    if (!hasExplicitLabel && !wrappedInLabel) {
      inputsWithoutLabel += 1;
    }
  }

  const buttonRe = /<button\b([^>]*)>([\s\S]*?)<\/button>/gi;
  let buttons = 0;
  let emptyButtons = 0;
  let bm: RegExpExecArray | null;
  while ((bm = buttonRe.exec(cleanHtml)) !== null) {
    buttons += 1;
    const text = stripTags(bm[2]);
    const ariaLabel = extractAttr(bm[1], 'aria-label');
    const titleAttr = extractAttr(bm[1], 'title');
    if (text) extractedLabels.add(text.slice(0, 60));
    else if (ariaLabel) extractedLabels.add(ariaLabel.slice(0, 60));
    if (!text && !ariaLabel && !titleAttr) {
      emptyButtons += 1;
    }
  }

  const linkRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let links = 0;
  let vagueLinks = 0;
  let hasSkipLink = false;
  let am: RegExpExecArray | null;
  while ((am = linkRe.exec(cleanHtml)) !== null) {
    links += 1;
    const href = extractAttr(am[1], 'href') || '';
    const text = stripTags(am[2]);
    const ariaLabel = extractAttr(am[1], 'aria-label');
    const label = text || ariaLabel || '';
    if (href.startsWith('#') && /saltar|skip|contenido|main/i.test(label)) {
      hasSkipLink = true;
    }
    if (label && label.length <= 45 && !href.startsWith('#')) {
      extractedLabels.add(label);
    }
    if (VAGUE_LINK_RE.test(label) || (!label && !extractAttr(am[1], 'title'))) {
      vagueLinks += 1;
    }
  }

  const imgRe = /<img\b([^>]*)>/gi;
  let images = 0;
  let imagesWithoutAlt = 0;
  let im: RegExpExecArray | null;
  while ((im = imgRe.exec(cleanHtml)) !== null) {
    images += 1;
    const alt = extractAttr(im[1], 'alt');
    if (alt === undefined) {
      imagesWithoutAlt += 1;
    }
  }

  const ariaLiveRegions = (cleanHtml.match(/(?:aria-live\s*=|role\s*=\s*["'](?:status|alert)["'])/gi) || []).length;
  const inlineSmallTextCount = (cleanHtml.match(/font-size\s*:\s*(?:[1-9]|1[01])px/gi) || []).length;
  const outlineNoneCount = (cleanHtml.match(/outline\s*:\s*(?:0|none)/gi) || []).length;

  const strengths: DomAuditStrength[] = [];
  const issues: DomAuditIssue[] = [];

  if (lang) {
    strengths.push({
      aspecto: `Idioma declarado (lang="${lang}")`,
      evidencia: `Atributo lang="${lang}" en <html>.`,
      principio_ihc: 'WCAG 2.1 AA 3.1.1 (Idioma de la página)',
    });
  } else {
    issues.push({
      titulo: 'Falta el atributo de idioma en el documento HTML',
      descripcion: 'La etiqueta <html> no declara el atributo lang, dificultando la pronunciación correcta en lectores de pantalla.',
      categoria: 'Accesibilidad',
      heuristica: 'Nielsen #4: Consistencia y estándares',
      severidad: 2,
      pantalla: title || 'Documento raíz',
      evidencia: 'Etiqueta <html> sin atributo lang.',
    });
  }

  if (hasViewport) {
    strengths.push({
      aspecto: 'Meta viewport adaptable configurado',
      evidencia: 'Incluye <meta name="viewport"> para adaptación móvil.',
      principio_ihc: 'Diseño responsive y WCAG 1.4.10 Reflow',
    });
  } else {
    issues.push({
      titulo: 'Sin meta viewport responsive',
      descripcion: 'No se encontró <meta name="viewport">, lo que provoca zoom reducido y scroll horizontal en móviles.',
      categoria: 'Jerarquía visual',
      heuristica: 'Nielsen #7: Flexibilidad y eficiencia de uso',
      severidad: 3,
      pantalla: title || 'Layout global',
      evidencia: 'Ausencia de <meta name="viewport">.',
    });
  }

  if (landmarks.includes('main') && landmarks.includes('nav')) {
    strengths.push({
      aspecto: 'Estructura semántica con landmarks principales',
      evidencia: `Landmarks detectados: ${landmarks.join(', ')}.`,
      principio_ihc: 'Arquitectura de información y WCAG 1.3.1',
    });
  } else {
    issues.push({
      titulo: 'Faltan regiones semánticas (landmarks) clave',
      descripcion: `La interfaz carece de estructura semántica completa (detectado: ${landmarks.length ? landmarks.join(', ') : 'ninguno'}). Dificulta la navegación por teclado y lectores de pantalla.`,
      categoria: 'Navegación',
      heuristica: 'Nielsen #6: Reconocimiento antes que recuerdo',
      severidad: 3,
      pantalla: title || 'Navegación y estructura',
      evidencia: `Landmarks presentes: ${landmarks.length ? landmarks.join(', ') : '0'}.`,
    });
  }

  if (hasSkipLink) {
    strengths.push({
      aspecto: 'Incluye enlace para saltar al contenido',
      evidencia: 'Se detectó enlace de salto directo al área principal.',
      principio_ihc: 'WCAG 2.4.1 Evitar bloques',
    });
  }

  const h1Count = headings.filter((h) => h.level === 1).length;
  if (h1Count === 1) {
    strengths.push({
      aspecto: 'Encabezado principal único (H1) claro',
      evidencia: `H1: "${headings.find((h) => h.level === 1)?.text}".`,
      principio_ihc: 'Jerarquía visual y Gestalt (Figura-Fondo)',
    });
  } else if (h1Count === 0 && cleanHtml.length > 80) {
    issues.push({
      titulo: 'Ausencia de encabezado principal <h1>',
      descripcion: 'No existe un <h1> único que comunique el propósito inmediato de la pantalla.',
      categoria: 'Jerarquía visual',
      heuristica: 'Nielsen #1: Visibilidad del estado del sistema',
      severidad: 3,
      pantalla: title || 'Cabecera de página',
      evidencia: '0 etiquetas <h1> detectadas.',
    });
  }

  if (inputs > 0 && inputsWithoutLabel === 0) {
    strengths.push({
      aspecto: 'Controles de formulario correctamente etiquetados',
      evidencia: `${inputs} campo(s) de entrada cuentan con <label> o atributo ARIA.`,
      principio_ihc: 'Norman (Affordance) y Nielsen #5',
    });
  } else if (inputsWithoutLabel > 0) {
    issues.push({
      titulo: 'Campos de formulario sin etiqueta persistente (<label>)',
      descripcion: `${inputsWithoutLabel} de ${inputs} campo(s) dependen solo de placeholder o carecen de <label> asociado, aumentando la carga de memoria y errores.`,
      categoria: 'Formularios y prevención de errores',
      heuristica: 'Nielsen #6: Reconocimiento antes que recuerdo',
      severidad: inputsWithoutLabel >= 2 ? 4 : 3,
      pantalla: 'Formulario principal',
      evidencia: `${inputsWithoutLabel} de ${inputs} inputs sin label asociado.`,
    });
  }

  if (emptyButtons > 0) {
    issues.push({
      titulo: 'Botones sin texto accesible ni aria-label',
      descripcion: `Se detectaron ${emptyButtons} botón(es) sin texto ni etiqueta accesible, impidiendo saber qué acción ejecutan.`,
      categoria: 'Accesibilidad',
      heuristica: 'Nielsen #2: Correspondencia entre el sistema y el mundo real',
      severidad: 3,
      pantalla: 'Controles interactivos',
      evidencia: `${emptyButtons} de ${buttons} botones sin etiqueta.`,
    });
  }

  if (vagueLinks > 0) {
    issues.push({
      titulo: 'Enlaces con texto ambiguo o vacío',
      descripcion: `Se detectaron ${vagueLinks} enlace(s) con texto genérico ("clic aquí", "ver más" o vacío) que no describen el destino.`,
      categoria: 'Contenido y lenguaje',
      heuristica: 'Nielsen #2: Correspondencia entre el sistema y el mundo real',
      severidad: 2,
      pantalla: 'Enlaces de navegación',
      evidencia: `${vagueLinks} enlace(s) ambiguo(s) de ${links}.`,
    });
  }

  if (images > 0 && imagesWithoutAlt === 0) {
    strengths.push({
      aspecto: 'Imágenes con texto alternativo (alt)',
      evidencia: `Todas las ${images} imágenes declaran atributo alt.`,
      principio_ihc: 'WCAG 1.1.1 Contenido no textual',
    });
  } else if (imagesWithoutAlt > 0) {
    issues.push({
      titulo: 'Imágenes sin atributo alt descriptivo',
      descripcion: `${imagesWithoutAlt} de ${images} imagen(es) carecen de atributo alt.`,
      categoria: 'Accesibilidad',
      heuristica: 'Nielsen #4: Consistencia y estándares',
      severidad: 2,
      pantalla: 'Contenido multimedia',
      evidencia: `${imagesWithoutAlt}/${images} imágenes sin alt.`,
    });
  }

  if (ariaLiveRegions > 0) {
    strengths.push({
      aspecto: 'Regiones de retroalimentación dinámica (aria-live)',
      evidencia: `${ariaLiveRegions} región(es) aria-live/status detectadas para anunciar cambios al usuario.`,
      principio_ihc: 'Nielsen #1: Visibilidad del estado del sistema',
    });
  } else if (formTags.length > 0 || buttons > 0) {
    issues.push({
      titulo: 'Falta retroalimentación de estado accesible (aria-live / status)',
      descripcion: 'Hay formularios o botones interactivos sin regiones aria-live o role="status" para confirmar éxito o errores de forma visible y audible.',
      categoria: 'Visibilidad y feedback',
      heuristica: 'Nielsen #1: Visibilidad del estado del sistema',
      severidad: 3,
      pantalla: 'Interacción y feedback',
      evidencia: `${formTags.length} formulario(s), ${buttons} botón(es), 0 regiones aria-live.`,
    });
  }

  if (outlineNoneCount > 0) {
    issues.push({
      titulo: 'Supresión del indicador de foco de teclado (outline: none)',
      descripcion: `Se encontraron ${outlineNoneCount} regla(s) con outline: none/0 que ocultan el foco al navegar con Tab.`,
      categoria: 'Accesibilidad',
      heuristica: 'Nielsen #3: Control y libertad del usuario',
      severidad: 4,
      pantalla: 'Estilos globales / foco',
      evidencia: `${outlineNoneCount} ocurrencia(s) de outline: none/0.`,
    });
  }

  if (inlineSmallTextCount > 0) {
    issues.push({
      titulo: 'Tipografía inferior a 12px en estilos en línea',
      descripcion: `Se detectaron ${inlineSmallTextCount} elemento(s) con font-size < 12px, reduciendo la legibilidad.`,
      categoria: 'Jerarquía visual',
      heuristica: 'Nielsen #8: Diseño estético y minimalista',
      severidad: 2,
      pantalla: 'Tipografía y lectura',
      evidencia: `${inlineSmallTextCount} regla(s) con tamaño < 12px.`,
    });
  }

  return {
    title,
    lang,
    hasViewport,
    hasSkipLink,
    landmarks,
    headings,
    stats: {
      forms: formTags.length,
      inputs,
      inputsWithoutLabel,
      buttons,
      emptyButtons,
      links,
      vagueLinks,
      images,
      imagesWithoutAlt,
      ariaLiveRegions,
      inlineSmallTextCount,
      outlineNoneCount,
    },
    extractedLabels: [...extractedLabels].slice(0, 20),
    strengths,
    issues,
  };
}
