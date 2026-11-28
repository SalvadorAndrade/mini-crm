# Correo transaccional para Supabase Auth (P-17)

**Estado:** investigación de solo lectura del 2026-10-28. **No se ha contratado ni configurado ningún servicio.** Cualquier cuenta, registro DNS o cambio de SMTP en Supabase requiere autorización. Las páginas consultadas no mostraban fecha de actualización; los precios deben confirmarse al decidir.
Marcas: **[V]** verificado en la página oficial citada; **[I]** inferencia.

## 1. SMTP por defecto de Supabase (PoC)

- **[V]** Solo entrega a direcciones que son miembros del equipo de la organización del proyecto (pestaña *Team*); con cualquier otra falla con «Email address not authorized». Fuente: https://supabase.com/docs/guides/auth/auth-smtp
- **[V]** Límite de 2 correos por hora en todo el proyecto, no configurable, y «not meant for production use» (sin SLA). Fuentes: https://supabase.com/docs/guides/auth/auth-smtp, https://supabase.com/docs/guides/auth/rate-limits
- **Para la PoC:** la confirmación llega a la cuenta de prueba **solo si esa dirección es miembro del equipo** de la organización de Supabase. Comprobación de solo lectura en el panel (*Organization → Team*). Claude no tiene acceso al panel: queda por confirmar por responsable del proyecto (A-9′).
- **[I]** Con 2 correos por hora, la prueba real debe planificar los envíos (registro, reenvío, recuperación).

## 2. SMTP propio en Supabase (MVP)

- **[V]** Disponible en el plan Free («Custom SMTP server: Included»). Fuente: https://supabase.com/pricing
- **[V]** Configuración: *Authentication → SMTP Settings* (host, puerto, usuario, contraseña, remitente y nombre del remitente), o `PATCH /v1/projects/{ref}/config/auth` de la Management API. Fuente: https://supabase.com/docs/guides/auth/auth-smtp
- **[V]** Con SMTP propio se entrega a cualquier dirección; límite inicial de 30 correos por hora, ajustable en *Authentication → Rate Limits*. Fuente: https://supabase.com/docs/guides/auth/rate-limits
- **[V]** En Free los correos llevan la marca de Supabase. Fuente: https://supabase.com/pricing
- La credencial SMTP es un secreto: se introduce directamente en el panel, nunca en el repositorio, el chat ni los logs.

## 3. Proveedores (volumen previsto: decenas de correos al mes para cinco personas)

| Proveedor | Gratis | Primer pago | SMTP | DNS requerido | Restricciones | Fuente |
|---|---|---|---|---|---|---|
| **Resend** | [V] 3.000/mes, 100/día | [V] US$20/mes (50.000) | [V] `smtp.resend.com`, 465 o 587; usuario `resend`, contraseña = API key | [V] MX + TXT SPF en `send.<dominio>`, TXT DKIM; admite subdominio | [V] Tope de 100/día. [I] Tarjeta o aprobación previa: no confirmado | resend.com/pricing · resend.com/docs/send-with-smtp |
| **Brevo** | [V] 300/día | [V] desde US$9/mes (5.000) | [V] `smtp-relay.brevo.com`, 587 o 465; contraseña = *SMTP key* | [V] SPF y DKIM del dominio del remitente | [V] Brevo aprueba la cuenta antes de enviar | brevo.com/free-smtp-server · developers.brevo.com/docs/supabase-smtp-integration |
| **Postmark** | [V] 100/mes (no caduca) | [V] US$15/mes (10.000) | [V] `smtp.postmarkapp.com`, 587/2525 | [V] DKIM (TXT) y Return-Path (CNAME, subdominio) | [V] Sin excedente en el plan gratis | postmarkapp.com/pricing |
| **MailerSend** | [V] 500/mes | [V] US$7/mes (5.000) | [V] `smtp.mailersend.net`, 587 | Dominio verificado (detalle no verificado) | [V] Aprobación de la cuenta | mailersend.com/pricing |
| **Amazon SES** | [V] Sin cuota propia (créditos AWS) | [V] US$0,16 por 1.000 | [V] `email-smtp.<región>.amazonaws.com` | [V] DKIM (CNAME); MAIL FROM opcional | [V] *Sandbox* inicial (solo direcciones verificadas) y solicitud de producción de hasta 96 h | aws.amazon.com/ses/pricing |
| Gmail SMTP con contraseña de aplicación | [V] Incluido en Workspace | — | [V] `smtp.gmail.com`, 465/587 | [I] Ninguno nuevo | [V] Requiere verificación en dos pasos y que la política del Workspace permita contraseñas de aplicación (no garantizado sin administrador); credencial personal guardada en Supabase | knowledge.workspace.google.com/admin/gmail/send-email-from-a-printer-scanner-or-app |
| Relay SMTP de Google Workspace | — | — | — | — | Requiere consola de administración: **descartado** | ídem |

Mailgun, SMTP2GO y ZeptoMail se revisaron con datos incompletos (host SMTP o precio no verificados); no se recomiendan sin completar esa verificación.

## 4. Recomendación (pendiente de decisión de responsable del proyecto)

1. **Resend gratis con un subdominio** (por ejemplo `auth.<dominio>`): cubre el volumen con margen y no toca el SPF/MX del dominio principal. Necesita que **quien administre el DNS** añada los registros que muestre el panel de Resend. Alternativas equivalentes: Brevo o Postmark.
2. **Si no hay acceso al DNS de un dominio controlado por la organización:** enviar desde un dominio que controle el equipo (por ejemplo, uno controlado por la organización) con el mismo proveedor; el remitente usaría el dominio disponible, pero el correo llega igual. Gmail con contraseña de aplicación solo si la política del Workspace lo permite, con el riesgo de una credencial personal.
3. **No** usar el SMTP por defecto en el MVP: solo entrega a miembros del equipo de Supabase (lo que además les daría acceso al panel) y a 2 correos por hora.

Pendiente de verificar antes de decidir: si Resend o Brevo piden tarjeta o validación de empresa; los registros DNS exactos que muestre el panel; quién administra el DNS del dominio remitente.
