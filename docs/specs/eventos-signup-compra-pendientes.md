# Integraciones pendientes — registro y compra exitosa

**Estado:** contratos preliminares para planificación; fuentes y transporte aún no definidos.
**Actualización 2026-10-24:** el contrato lógico detallado, con las rutas propuestas `POST /api/webhooks/signup` y `POST /api/webhooks/purchase` (pendientes de aprobación, P-06), está en [03-contratos-integracion.md](03-contratos-integracion.md). Este documento conserva el alcance confirmado (DC-06).

## Alcance confirmado
El Mini CRM debe incorporar eventos de alta de cuenta (signup) y compra exitosa para identificar o actualizar contactos y registrar conversiones sin duplicar efectos. **responsable del proyecto definirá posteriormente cómo se entregan ambos eventos.** No presuponer webhook existente, endpoint específico ni cambios autorizados a producción.

## Contrato lógico propuesto (no es payload definitivo)
Campos comunes por evento:
- `event_id` o clave idempotente estable; `event_type`; `occurred_at`; `source`.
- Identificadores disponibles de cuenta y contacto, y datos mínimos necesarios para conciliación.
- Versión de esquema y referencia de correlación cuando existan.

**Signup:** identificador de cuenta creada y momento de alta; asociar con contacto existente cuando la evidencia sea suficiente, sin duplicarlo.

**Compra exitosa:** identificador estable de transacción, cuenta, momento de confirmación, importe y moneda cuando el origen los proporcione. Registrar únicamente compras confirmadas y manejar cambios de estado/reentregas sin doble conteo. La atribución comercial debe respetar la regla de oportunidad previa a la compra.

## Reglas de integración
- Reintentos seguros e idempotencia persistente por identificador de evento y/o transacción según semántica real.
- Validar autenticidad y origen del evento; no almacenar secretos ni datos personales innecesarios.
- Registrar errores y permitir reprocesamiento controlado sin duplicar oportunidades o ventas.
- No impedir que se cree una oportunidad desde Crisp cuando el prospecto todavía no tenga cuenta en el sistema de origen.
- Usar workflows propios `CRM -` cuando aplique. No modificar integraciones existentes sin permisos correspondientes.

## Preguntas pendientes
1. ¿Qué sistema origina cada evento y por qué mecanismo se entrega?
2. ¿Qué identificadores, estados y campos reales están disponibles?
3. ¿Cómo se autentica el emisor y se gestionan reintentos/reconciliación?
4. ¿Cuál es la semántica exacta de compra confirmada, reversos y duplicados?

No bloquear la implementación del pipeline, contactos y seguimientos por estas respuestas; sí bloquear la activación productiva de ambas integraciones hasta validarlas.
