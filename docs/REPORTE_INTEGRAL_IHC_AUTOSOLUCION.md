# Reporte Integral de Evaluación IHC · Sistema IA AutoSolución

- **Objetivo evaluado:** Sistema web automotriz **IA AutoSolución** (`https://autosolucion-mecanica-a8194d62bbbf.herokuapp.com`)
- **Fecha:** 2026-12-01
- **Cobertura:** **11 / 11 vistas del sistema** evaluadas con inspección visual multimodal (`gemini / gemini-3.5-flash-lite`), persistidas en la plataforma IHC (`Evaluar y Rediseñar`, `Hallazgos`, `SCRUM` y `Antes / Después`).
- **Resumen global IA AutoSolución:** Promedio IHC **2.82 / 5** | **47** hallazgos registrados | **18** historias de usuario | **37** tareas SCRUM | **11** matrices IHC | **11** prototipos mejorados.
- **Totales actuales en BD local:** Evaluaciones totales: **14** | Hallazgos: **54** | Historias SCRUM: **30** | Tareas en Sprints: **48** | Matrices Comparativa: **11**.

## 1. Matriz consolidada por módulo

| # | Módulo / Ruta | Captura | Puntaje IHC (/5) | IA Auditoría | Hallazgos | Historias | Tareas SCRUM | Prototipo UI |
|---|---|---|---:|---|---:|---:|---:|---|
| 1 | Acceso e Inicio de Sesión (/login) | `01_login.png` | **3.2** | `gemini/gemini-3.5-flash-lite` | 3 | 1 | 2 | Sí (gemini) |
| 2 | Panel Inicio (Taller Diego Acosta) | `02_dashboard.png` | **3** | `gemini/gemini-3.5-flash-lite` | 3 | 2 | 3 | Sí (gemini) |
| 3 | Órdenes de Servicio (/servicios) | `03_modulo.png` | **2.2** | `gemini/gemini-3.5-flash-lite` | 3 | 1 | 3 | Sí (gemini) |
| 4 | Gestión de Usuarios (/usuarios) | `04_usuarios.png` | **3** | `gemini/gemini-3.5-flash-lite` | 4 | 2 | 4 | Sí (gemini) |
| 5 | Gestión de Clientes (/clientes) | `05_clientes.png` | **3.2** | `gemini/gemini-3.5-flash-lite` | 4 | 1 | 3 | Sí (gemini) |
| 6 | Gestión de Vehículos (/vehiculos) | `06_vehiculos.png` | **2.2** | `gemini/gemini-3.5-flash-lite` | 5 | 2 | 3 | Sí (gemini) |
| 7 | Agenda y Citas (/citas) | `07_citas.png` | **2.7** | `gemini/gemini-3.5-flash-lite` | 5 | 2 | 3 | Sí (respaldo local) |
| 8 | Seguimiento de Servicios (/seguimiento-servicios) | `08_seguimiento.png` | **3** | `gemini/gemini-3.5-flash-lite` | 4 | 1 | 3 | Sí (respaldo local) |
| 9 | Evaluaciones de IA (/ia) | `09_ia.png` | **2.5** | `gemini/gemini-3.5-flash-lite` | 5 | 2 | 4 | Sí (gemini) |
| 10 | Registro de Pagos (/reportes) | `10_reportes.png` | **3.2** | `gemini/gemini-3.5-flash-lite` | 5 | 2 | 5 | Sí (gemini) |
| 11 | Historial Completo (/historial-completo) | `11_historial.png` | **2.8** | `gemini/gemini-3.5-flash-lite` | 6 | 2 | 4 | Sí (respaldo local) |

## 2. Desglose de criterios IHC (6 dimensiones) por pantalla

| Módulo | Claridad | Facilidad aprendizaje | Eficiencia | Efectividad | Prevención errores | Satisfacción | Promedio |
|---|---:|---:|---:|---:|---:|---:|---:|
| Acceso e Inicio de Sesión (/login) | 4 | 4 | 3 | 3 | 2 | 3 | **3.2** |
| Panel Inicio (Taller Diego Acosta) | 3 | 4 | 3 | 3 | 2 | 3 | **3** |
| Órdenes de Servicio (/servicios) | 2 | 3 | 2 | 2 | 2 | 2 | **2.2** |
| Gestión de Usuarios (/usuarios) | 3 | 4 | 2 | 3 | 3 | 3 | **3** |
| Gestión de Clientes (/clientes) | 4 | 4 | 2 | 3 | 3 | 3 | **3.2** |
| Gestión de Vehículos (/vehiculos) | 2 | 3 | 2 | 2 | 2 | 2 | **2.2** |
| Agenda y Citas (/citas) | 3 | 3 | 3 | 2 | 2 | 3 | **2.7** |
| Seguimiento de Servicios (/seguimiento-servicios) | 3 | 4 | 3 | 2 | 3 | 3 | **3** |
| Evaluaciones de IA (/ia) | 3 | 3 | 2 | 2 | 3 | 2 | **2.5** |
| Registro de Pagos (/reportes) | 3 | 4 | 3 | 3 | 3 | 3 | **3.2** |
| Historial Completo (/historial-completo) | 3 | 4 | 3 | 2 | 2 | 3 | **2.8** |

## 3. Patrones sistémicos detectados y hallazgos clave

### Patrones transversales recurrentes en IA AutoSolución
1. **Desbordamiento horizontal en tablas anchas (`/vehiculos`, `/ia`) y acciones apiladas (`/clientes`):** En viewport estándar de escritorio (`1280x800`), columnas de `ACCIONES` quedan fuera del área visible sin columna fijada (`sticky`), y en `/clientes` los botones apilados reducen drásticamente la densidad útil.
2. **Controles `<select>` con doble flecha y desalineación vertical (`/inicio`, `/vehiculos`, `/seguimiento-servicios`, `/ia`, `/reportes`, `/historial-completo`):** Falla CSS recurrente que añade una flecha nativa inferior junto al chevron derecho y rompe la alineación de barras de filtros.
3. **Estados vacíos pasivos y ambiguos (`/servicios`, `/seguimiento-servicios`, `/ia`, `/reportes`, `/historial-completo`):** Mensajes como `"No hay ... con esos filtros."` sin filtros activos o formularios completos deshabilitados sin guía para crear/seleccionar una orden.
4. **Navegación lateral sin ruta activa ni persistencia de grupo expandido y zoom por defecto al 85 %:** Excepto en `/seguimiento-servicios`, la barra lateral colapsa los grupos sin indicar ubicación actual (Heurística #1: Visibilidad del estado del sistema).
5. **Inconsistencias de copy, ortografía y botones solo con ícono:** `Limpiar filtros` y refresco sin texto en múltiples pantallas, placeholders truncados, duplicados de catálogo (`Coupé` / `Cupé`) y mezcla de género (`Finalizado` / `Cancelada`).

### Resumen de hallazgos detectados por vista

#### 1. Acceso e Inicio de Sesión (/login) (`01_login.png` · 3.2/5)
- **Qué funciona:** Estructura de tarjeta centralizada | Uso de iconos en campos de entrada
- **Hallazgos registrados:**
  - [Sev 3] **Ausencia de enlace para recuperación de contraseña** — *Nielsen #3: Control y libertad del usuario* (`observado`)
  - [Sev 2] **Falta de indicador visual de campos obligatorios** — *Nielsen #5: Prevención de errores* (`observado`)
  - [Sev 2] **Contraste potencial en textos secundarios** — *Nielsen #4: Consistencia y estándares* (`observado`)

#### 2. Panel Inicio (Taller Diego Acosta) (`02_dashboard.png` · 3/5)
- **Qué funciona:** Estructura de tarjetas KPI clara y agrupada | Cabecera de usuario identificable
- **Hallazgos registrados:**
  - [Sev 3] **Falta de indicador visual de tarjeta KPI seleccionada** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)
  - [Sev 3] **Botón de limpiar filtros sin etiqueta textual** — *Nielsen #2: Correspondencia entre el sistema y el mundo real* (`observado`)
  - [Sev 3] **Ausencia de paginación o scroll optimizado para tablas largas en móvil** — *Nielsen #7: Flexibilidad y eficiencia de uso* (`observado`)

#### 3. Órdenes de Servicio (/servicios) (`03_modulo.png` · 2.2/5)
- **Qué funciona:** Estructura de navegación lateral clara | Organización del formulario por etapas
- **Hallazgos registrados:**
  - [Sev 3] **Selector de orden de servicio sin etiqueta visible** — *Nielsen #2: Correspondencia entre el sistema y el mundo real* (`observado`)
  - [Sev 3] **Formulario extenso deshabilitado sin estado vacío guiado** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)
  - [Sev 2] **Navegación de etapas duplicada** — *Nielsen #8: Diseño estético y minimalista* (`observado`)

#### 4. Gestión de Usuarios (/usuarios) (`04_usuarios.png` · 3/5)
- **Qué funciona:** Estructura tabular limpia y legible | Botón de acción contextual coherente
- **Hallazgos registrados:**
  - [Sev 3] **Falta de feedback y explicación sobre restricciones de rol** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)
  - [Sev 2] **Ausencia de indicador de ruta activa en el menú lateral** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)
  - [Sev 2] **Ineficiencia espacial con grandes áreas vacías** — *Nielsen #8: Diseño estético y minimalista* (`observado`)
  - [Sev 1] **Inconsistencia ortográfica en el rol de usuario** — *Nielsen #4: Consistencia y estándares* (`observado`)

#### 5. Gestión de Clientes (/clientes) (`05_clientes.png` · 3.2/5)
- **Qué funciona:** Botón de acción principal destacado | Estructura tabular clara
- **Hallazgos registrados:**
  - [Sev 3] **Apilamiento vertical excesivo de acciones por fila** — *Nielsen #8: Diseño estético y minimalista* (`observado`)
  - [Sev 3] **Ausencia de paginación y contador de resultados** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)
  - [Sev 2] **Botón de limpieza de filtros sin etiqueta textual** — *Nielsen #6: Reconocimiento antes que recuerdo* (`observado`)
  - [Sev 2] **Falta de indicadores de ruta activa en el menú lateral** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)

#### 6. Gestión de Vehículos (/vehiculos) (`06_vehiculos.png` · 2.2/5)
- **Qué funciona:** Estructura general de cabecera y barra de navegación lateral | Agrupación de filtros de búsqueda
- **Hallazgos registrados:**
  - [Sev 4] **Desbordamiento horizontal crítico de la tabla de vehículos** — *Nielsen #8: Diseño estético y minimalista* (`observado`)
  - [Sev 2] **Rompimiento de texto en la columna Placa** — *Nielsen #2: Correspondencia entre el sistema y el mundo real* (`observado`)
  - [Sev 2] **Doble indicador visual y desalineación en selector de Tipo de vehículo** — *Nielsen #4: Consistencia y estándares* (`observado`)
  - [Sev 2] **Botón 'Limpiar filtros' carente de etiqueta textual** — *Nielsen #6: Reconocimiento antes que recuerdo* (`observado`)
  - [Sev 2] **Ausencia de estado activo en el menú de navegación lateral** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)

#### 7. Agenda y Citas (/citas) (`07_citas.png` · 2.7/5)
- **Qué funciona:** Estructura general limpia y uso de tarjetas contenedoras | Disponibilidad de acciones directas en la tabla
- **Hallazgos registrados:**
  - [Sev 3] **Ausencia de vista de calendario interactiva** — *Nielsen #2: Correspondencia entre el sistema y el mundo real* (`observado`)
  - [Sev 3] **Contraste y affordance deficientes en botones de acción y filtros** — *Nielsen #4: Consistencia y estándares* (`observado`)
  - [Sev 2] **Placeholder de búsqueda truncado** — *Nielsen #8: Diseño estético y minimalista* (`observado`)
  - [Sev 2] **Datos faltantes en celdas de la tabla** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)
  - [Sev 2] **Falta de indicador de estado activo en la navegación lateral** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)

#### 8. Seguimiento de Servicios (/seguimiento-servicios) (`08_seguimiento.png` · 3/5)
- **Qué funciona:** Resaltado de ruta activa en navegación lateral | Estructura tabular clara
- **Hallazgos registrados:**
  - [Sev 3] **Estado vacío sin llamadas a la acción ni alternativas** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)
  - [Sev 2] **Falta de tildes y errores ortográficos en etiquetas y encabezados** — *Nielsen #2: Correspondencia entre el sistema y el mundo real* (`observado`)
  - [Sev 2] **Truncamiento de texto en el placeholder del buscador** — *Nielsen #8: Diseño estético y minimalista* (`observado`)
  - [Sev 2] **Desalineación y altura excesiva en los selectores de filtro** — *Nielsen #8: Diseño estético y minimalista* (`observado`)

#### 9. Evaluaciones de IA (/ia) (`09_ia.png` · 2.5/5)
- **Qué funciona:** Estructura general en tarjetas separadas | Navegación lateral clara
- **Hallazgos registrados:**
  - [Sev 3] **Desbordamiento horizontal en tablas de datos** — *Nielsen #8: Diseño estético y minimalista* (`observado`)
  - [Sev 3] **Incapacidad para iniciar diagnósticos de IA desde la vista** — *Nielsen #3: Control y libertad del usuario* (`observado`)
  - [Sev 2] **Inconsistencia en los controles de filtro entre tarjetas** — *Nielsen #4: Consistencia y estándares* (`observado`)
  - [Sev 2] **Mensaje de estado vacío impreciso** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)
  - [Sev 1] **Defecto visual en selectores (doble flecha y desalineación)** — *Nielsen #8: Diseño estético y minimalista* (`observado`)

#### 10. Registro de Pagos (/reportes) (`10_reportes.png` · 3.2/5)
- **Qué funciona:** Estructura de navegación lateral clara | Cabecera con controles de sesión y visualización
- **Hallazgos registrados:**
  - [Sev 3] **Ausencia de herramientas de exportación de datos** — *Nielsen #7: Flexibilidad y eficiencia de uso* (`observado`)
  - [Sev 2] **Inconsistencia de nomenclatura entre el menú y el título** — *Nielsen #4: Consistencia y estándares* (`observado`)
  - [Sev 2] **Desalineación y altura excesiva en selectores de filtro** — *Nielsen #8: Diseño estético y minimalista* (`observado`)
  - [Sev 2] **Botón de limpiar filtros sin etiqueta de texto** — *Nielsen #6: Reconocimiento antes que recuerdo* (`observado`)
  - [Sev 2] **Estado vacío carente de guía accionable** — *Nielsen #9: Ayudar a reconocer, diagnosticar y recuperarse de errores* (`observado`)

#### 11. Historial Completo (/historial-completo) (`11_historial.png` · 2.8/5)
- **Qué funciona:** Estructura de navegación lateral categorizada | Organización modular de KPIs superiores
- **Hallazgos registrados:**
  - [Sev 3] **KPIs con valores en cero sin contextualización** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)
  - [Sev 3] **Doble estado vacío apilado** — *Nielsen #9: Ayudar a reconocer, diagnosticar y recuperarse de errores* (`observado`)
  - [Sev 2] **Placeholder del buscador cortado** — *Nielsen #2: Correspondencia entre el sistema y el mundo real* (`observado`)
  - [Sev 2] **Botón de limpiar filtros sin etiqueta de texto** — *Nielsen #6: Reconocimiento antes que recuerdo* (`observado`)
  - [Sev 2] **Selector 'Estado' redundante o limitado** — *Nielsen #5: Prevención de errores* (`observado`)
  - [Sev 2] **Menú lateral sin indicador de estado activo claro** — *Nielsen #1: Visibilidad del estado del sistema* (`observado`)

## 4. Plan de priorización recomendado (Roadmap Sprint)

- **P0 (Crítico — Desbloqueo operativo):** Corregir flujo inicial de `/servicios` (selector/creación guiada de orden antes de renderizar formulario deshabilitado y unificar selector de etapa + tabs) y eliminar desbordamiento horizontal / columnas `ACCIONES` ocultas en `/vehiculos` e `/ia`.
- **P1 (Alto — Consistencia y prevención de errores):** Corregir CSS global de `<select>` (eliminar doble flecha y alinear barras de filtros), normalizar estados vacíos accionables con CTA hacia creación/flujo origen, mostrar estado activo constante en el menú lateral y fijar escala base al `100 %`.
- **P2 (Medio — Usabilidad y acabado):** Añadir vista calendario real en `/citas` con edición/reprogramación directa, botones horizontales en `/clientes`, contadores/paginación en listados largos, etiquetas textuales en botones auxiliares (`Limpiar filtros`, `Actualizar`) y exportación CSV/PDF en `/reportes` e `/historial-completo`.
