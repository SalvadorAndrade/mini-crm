# Requisitos y directrices de responsable del producto

Este documento normaliza el encargo registrado en [00-product-requirements.md](00-product-requirements.md). Los IDs son estables. Las decisiones delegadas no deben presentarse como requisitos impuestos por responsable del producto.

## Contexto y objetivo
- **PRD-BIZ-001 — Contexto:** se habían perdido oportunidades comerciales de alto valor por falta de seguimiento.
- **PRD-BIZ-002 — Objetivo:** CRM web sencillo para gestionar oportunidades y seguimientos, integrado con Crisp y con flujos de signup y ventas en n8n.

## Requisitos funcionales
- **PRD-RF-001:** crear, editar y consultar oportunidades.
- **PRD-RF-002:** mover oportunidades entre etapas y gestionar responsable y estado.
- **PRD-RF-003:** crear o vincular oportunidad desde conversación de Crisp.
- **PRD-RF-004:** conservar referencias al contacto y conversación de Crisp.
- **PRD-RF-005:** registrar notas, actividades y responsables de seguimiento.
- **PRD-RF-006:** registrar próxima fecha de contacto.
- **PRD-RF-007:** hacer visibles oportunidades pendientes, vencidas y abandonadas.
- **PRD-RF-008:** recibir webhooks de signup y compra desde n8n.
- **PRD-RF-009:** identificar al contacto y actualizarlo sin duplicar eventos.
- **PRD-RF-010:** mostrar oportunidades generadas en dashboard.
- **PRD-RF-011:** mostrar conversiones.
- **PRD-RF-012:** mostrar tiempo del primer contacto a la compra.
- **PRD-RF-013:** mostrar número de seguimientos hasta convertir.
- **PRD-RF-014:** mostrar ventas atribuibles a oportunidades registradas.
- **PRD-RF-015:** persistencia real de los datos, consultable desde la aplicación.

## Reglas de negocio explícitas
- **PRD-RB-001:** oportunidad vencida si su próxima fecha de contacto ya pasó.
- **PRD-RB-002:** oportunidad abandonada si lleva 14 días sin seguimiento registrado.
- **PRD-RB-003:** venta atribuible si el contacto tenía una oportunidad registrada antes de la fecha de compra.

Los límites temporales, la zona horaria y los casos límite deben precisarse sin alterar estas definiciones.

## Integración y restricciones
- **PRD-INT-001:** el workflow existente de Crisp se denomina `Datos CRM` y recibe información de conversación por webhook.
- **PRD-INT-002:** workflow referenciado: instancia de n8n de origen (URL e identificador omitidos).
- **PRD-INT-003:** procesar/enriquecer en n8n o en la aplicación son alternativas delegadas.
- **PRD-INT-004:** recibir eventos de signup y compra desde n8n.
- **PRD-RST-001:** los workflows nuevos deben empezar por el prefijo exacto `CRM -`.
- **PRD-RST-002:** no modificar workflows existentes de n8n.
- **PRD-RST-003:** todo cambio a sistemas productivos requiere autorización de responsable del producto.
- **PRD-RST-004:** tecnología, arquitectura y modelo de datos quedan a criterio del desarrollador; las decisiones deben documentarse en README.
- **PRD-RST-005:** ante alternativas, preferir lo más simple que funcione y avanzar.

## Calidad y operación
- **PRD-RNF-001:** login restringido al equipo.
- **PRD-RNF-002:** README con instrucciones de arranque, variables de entorno, modelo de datos y decisiones técnicas.
- **PRD-RNF-003:** datos de prueba para demo.
- **PRD-RNF-004:** webhooks idempotentes; responsable del producto repetirá el mismo evento como prueba.
- **PRD-RNF-005:** la app debe funcionar sin presencia del desarrollador para arrancarla o repararla.
- **PRD-OPE-001:** desarrollo individual, sin apoyo técnico de compañeros.
- **PRD-OPE-002:** commits diarios.
- **PRD-OPE-003:** compartir URL en cada hito; si responsable del producto no puede utilizar la funcionalidad, el hito no está cumplido.
- **PRD-OPE-004:** investigación, planes, propuestas y cursos no cuentan como avance funcional.
- **PRD-OPE-005:** avisar anticipadamente de riesgos de hito con datos concretos.
- **PRD-OPE-006:** máximo tres consultas técnicas durante todo el proyecto.
- **PRD-OPE-007:** consultas por escrito con intentos, fallo y propuesta; comunicar por el canal del proyecto. Si responsable del producto no responde, avanzar con propuesta propia cuando sea seguro y no requiera autorización productiva.
- **PRD-OPE-008:** mantener atención de Crisp y seguimientos como prioridad; no abandonarlos.

## Plazos
- **PRD-PLA-001:** 15 días hábiles desde el regreso de vacaciones.
- **PRD-PLA-002:** día 1: repositorio, invitación a responsable del producto y página desplegada.
- **PRD-PLA-003:** día 3: app desplegada con login, interfaz inicial y base de datos.
- **PRD-PLA-004:** día 7: pipeline, oportunidades y seguimientos operativos.
- **PRD-PLA-005:** día 11: Crisp y webhooks de prueba de signup/compra.
- **PRD-PLA-006:** día 15: CRM, indicadores y demo completa.

## Criterios de demo final
- **PRD-DEM-001:** crear oportunidad desde conversación de Crisp.
- **PRD-DEM-002:** verla y administrarla en el pipeline.
- **PRD-DEM-003:** registrar seguimientos e identificar vencidas y abandonadas.
- **PRD-DEM-004:** webhook de signup actualiza al prospecto.
- **PRD-DEM-005:** webhook de compra registra conversión sin duplicados, incluso con reintentos.
- **PRD-DEM-006:** dashboard refleja eventos registrados.
- **PRD-DEM-007:** app desplegada y accesible desde equipos del personal.

## Decisiones delegadas, no obligaciones
- **PRD-DEC-001:** elegir Vercel, Supabase, Cloudflare u otra alternativa gratuita, además de framework y librerías.
- **PRD-DEC-002:** procesar payload de Crisp en n8n o en la aplicación.
- **PRD-DEC-003:** usar OpenAI para enriquecer datos es opcional.
- **PRD-DEC-004:** no necesita ser CRM completo; debe resolver el flujo de extremo a extremo.

## Regla de interpretación
Cada especificación futura debe referenciar los IDs aplicables. Cualquier regla adicional debe marcarse como decisión de diseño o supuesto pendiente, no atribuirse a responsable del producto. La restricción sobre cambios productivos prevalece en todas las fases.
