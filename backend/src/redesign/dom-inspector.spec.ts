import { inspectHtmlStructure } from './dom-inspector';

describe('dom-inspector', () => {
  describe('inspectHtmlStructure', () => {
    it('detecta fallas de accesibilidad y usabilidad en HTML deficiente', () => {
      const badHtml = `
        <html>
          <head><title>Portal Legacy</title></head>
          <body style="font-size: 10px">
            <style>* { outline: none; }</style>
            <div>Bienvenido</div>
            <form>
              <input type="text" placeholder="Nombre" />
              <input type="email" />
              <button></button>
            </form>
            <img src="logo.png" />
            <a href="/info">clic aquí</a>
          </body>
        </html>
      `;

      const report = inspectHtmlStructure(badHtml);
      expect(report.title).toBe('Portal Legacy');
      expect(report.lang).toBeUndefined();
      expect(report.hasViewport).toBe(false);
      expect(report.stats.inputsWithoutLabel).toBe(2);
      expect(report.stats.emptyButtons).toBe(1);
      expect(report.stats.imagesWithoutAlt).toBe(1);
      expect(report.stats.vagueLinks).toBe(1);
      expect(report.stats.outlineNoneCount).toBe(1);
      expect(report.stats.inlineSmallTextCount).toBe(1);
      expect(report.issues.length).toBeGreaterThanOrEqual(5);
      expect(report.extractedLabels).toContain('Portal Legacy');
      expect(report.extractedLabels).toContain('Nombre');
    });

    it('reconoce fortalezas IHC cuando el HTML es semántico y accesible', () => {
      const goodHtml = `
        <!DOCTYPE html>
        <html lang="es">
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <title>Reserva de Citas</title>
          </head>
          <body>
            <a href="#main">Saltar al contenido</a>
            <header><nav><a href="/inicio">Inicio</a></nav></header>
            <main id="main">
              <h1>Reservar cita médica</h1>
              <form>
                <label for="correo">Correo electrónico</label>
                <input id="correo" type="email" />
                <button type="submit">Confirmar reserva</button>
              </form>
              <div role="status" aria-live="polite"></div>
              <img src="banner.png" alt="Consultorio médico" />
            </main>
          </body>
        </html>
      `;

      const report = inspectHtmlStructure(goodHtml);
      expect(report.lang).toBe('es');
      expect(report.hasViewport).toBe(true);
      expect(report.hasSkipLink).toBe(true);
      expect(report.landmarks).toEqual(expect.arrayContaining(['header', 'nav', 'main']));
      expect(report.stats.inputsWithoutLabel).toBe(0);
      expect(report.stats.emptyButtons).toBe(0);
      expect(report.stats.imagesWithoutAlt).toBe(0);
      expect(report.strengths.length).toBeGreaterThanOrEqual(5);
    });
  });
});
