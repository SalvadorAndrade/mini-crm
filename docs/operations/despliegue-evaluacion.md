> **HISTÓRICO — reemplazado.** Este procedimiento Vercel no se ejecutó como despliegue de la aplicación. Entorno actual: [Render Free](render-evaluacion.md). No ejecutar comandos Vercel de este documento.

# Despliegue del entorno de evaluación (Vercel + Supabase)

**Estado:** preparado, **no ejecutado**. Ningún despliegue, variable ni ajuste de Vercel o Supabase está autorizado por este documento. Cada despliegue requiere autorización individual de responsable del proyecto (plan maestro, §4).
**Fuentes:** [investigacion-hosting-evaluacion.md](investigacion-hosting-evaluacion.md) (documentación oficial consultada el 2026-10-26). Lo marcado «por verificar» no está confirmado.

## 1. Bloqueo previo: plan de Vercel (P-10)

Las condiciones vigentes de Vercel restringen Hobby a uso personal y no comercial, y definen como comercial cualquier proyecto que produzca ganancia económica a quien participe en él, **incluido un empleado o consultor pagado que escribe el código**. Un CRM de uso interno en una organización encaja en esa definición (inferencia fuerte; la documentación no menciona herramientas internas de forma expresa).

Conforme a la aprobación del Sprint 001 (§5.1.1), **no se asume que Hobby está autorizado** y la decisión de despliegue queda detenida hasta que responsable del proyecto elija una alternativa:

| Opción | Implicaciones |
|---|---|
| A. Vercel Pro (asiento de pago) | Cumple las condiciones de uso comercial. Coste mensual por usuario; lo decide quien administre la cuenta. Mantiene el plan de evaluación previsto (ADR-001). |
| B. Consultar a Vercel Support | Vercel lo indica para casos dudosos. Respuesta sin plazo; no desbloquea el D1 por sí sola. |
| C. Prueba de Pro (trial) | Desbloquea a corto plazo; tiene límites propios y caduca. Requiere decidir A antes de que termine. |
| D. Servidor compatible con Docker Compose (DC-01, ADR-001) | Sin dependencia de Vercel; ya probado en CI (`compose-smoke`). Requiere un servidor autorizado, HTTPS y operación propia. |

Supabase Free no prohíbe de forma expresa el uso para fines internos de negocio (sus términos hablan de «internal business purposes»); los términos suplementarios no se revisaron (por verificar).

## 2. Variables del ambiente de evaluación (sin valores)

Las configura responsable del proyecto directamente en Vercel. Los valores nunca pasan por el repositorio, prompts, PR ni logs.

| Variable | Valor esperado | Motivo |
|---|---|---|
| `DATABASE_URL` | Cadena del **pooler de Supabase en modo transacción** (puerto 6543), con `?sslmode=require` | Funciones serverless con conexiones cortas |
| `DB_PREPARE` | `false` | El modo transacción no admite sentencias preparadas |
| `DB_POOL_MAX` | `1` | Recomendación oficial para serverless |
| `DB_CONNECT_TIMEOUT_S` | `5` | Falla rápido; `/api/health/db` corta a los 2 s en cualquier caso |

`APP_VERSION` ya no se publica en `/api/health` (D-001-1). La versión desplegada se identifica por el SHA del despliegue en Vercel.

Rol de base de datos (D-001-5, recomendación no ejecutada): la aplicación debería conectar con un rol de privilegios mínimos, distinto del rol que aplica migraciones. Crearlo es un cambio en Supabase que requiere autorización y se planificará cuando existan tablas de negocio. Hasta entonces la base de evaluación no contiene tablas de negocio.

## 3. Método de despliegue manual (propuesta)

Restricciones: no retirar el Ignored Build Step `exit 0` ni activar despliegues automáticos; desplegar un SHA concreto de `main`; no subir archivos locales.

**Recomendado (por verificar en la primera ejecución autorizada):** build local y subida del resultado, desde un **clon limpio** en el SHA autorizado:

```sh
git clone https://github.com/SalvadorAndrade/mini-crm.git /tmp/crm-deploy && cd /tmp/crm-deploy
git checkout <SHA-autorizado>
npm ci
vercel link                                   # vincula el clon al proyecto existente (sin cambiar ajustes)
vercel pull --yes --environment=production    # descarga ajustes y variables a .vercel/ (fuera de Git)
vercel build --prod
vercel deploy --prebuilt --prod --skip-domain # crea el despliegue sin asignar el dominio
# verificar el despliegue (§4) en su URL propia y después:
vercel promote <url-del-despliegue>
rm -rf /tmp/crm-deploy                         # elimina el clon y .vercel/ con las variables descargadas
```

Motivos:
- Con `--prebuilt` no hay build remoto; según la documentación, el Ignored Build Step se ejecuta cuando un despliegue entra en estado de build, así que previsiblemente no lo cancela (**por verificar**).
- El CLI sube todos los archivos no excluidos, y `.env` **no** está en las exclusiones por defecto. El clon limpio no contiene `.env`; además, el repositorio versiona un `.vercelignore` que excluye `.env*` (salvo `.env.example`) como segunda barrera.
- `--skip-domain` y `promote` separan crear el despliegue de publicarlo.

**Alternativas documentadas:** el redeploy desde el panel permite desmarcar «Use project's Ignore Build Step» (confirmado), pero solo reconstruye un despliegue existente. Los deploy hooks y el CLI con build remoto previsiblemente quedan cancelados por el Ignored Build Step (por verificar), y cada build cancelado cuenta para la cuota diaria.

**Región:** por defecto las funciones se ejecutan en `iad1`; la región equivalente a Supabase `us-east-2` es `cle1`, y Hobby puede elegir una sola región. Cambiarla es un ajuste de Vercel que requiere autorización (no se incluye `vercel.json` en este sprint).

**Node.js:** Vercel admite 24.x (versión por defecto); `package.json` ya exige `>=24 <25`.

## 4. Checklist de autorización y verificación

Antes:
1. P-10 decidido (§1) y registrado.
2. PR del sprint fusionado con autorización; SHA de `main` identificado.
3. Variables del §2 configuradas por responsable del proyecto.
4. Autorización expresa del despliegue de ese SHA.

Después (solicitudes HTTP de solo lectura; se registra la evidencia en `docs/testing/sprint-001-evidence.md`):

```sh
BASE=https://<url-de-evaluacion>
curl -sS -D - "$BASE/" -o /dev/null           # 200, X-Robots-Tag: noindex, sin X-Powered-By
curl -sS "$BASE/api/health"                    # {"status":"ok"}
curl -sS -w ' %{http_code} %{time_total}s\n' "$BASE/api/health/db"   # {"status":"ok"} 200 contra Supavisor
```

- `/api/health/db` en evaluación es la validación con Supavisor: la prueba local con pgbouncer reproduce el modo transacción, pero no la sustituye (S001-AC-03 / S001-AC-11).
- El cuerpo de las tres rutas no debe contener hosts, cadenas de conexión, nombres de variables, rutas ni trazas (S001-AC-05).
- Repetir la verificación tras un segundo despliegue (AC-OPS-01 parcial).

## 5. Rollback

- **Despliegue:** en Hobby, «Instant Rollback» solo vuelve al despliegue de producción inmediatamente anterior; para uno más antiguo, `vercel promote <url>` de ese despliegue o volver a desplegar su SHA con el §3. Tras un rollback, Vercel desactiva la asignación automática del dominio hasta un `promote` o «Undo Rollback».
- **Código:** revertir el merge; este sprint no tiene migraciones.
- **Variables:** responsable del proyecto las restaura o retira en el panel.

## 6. Migraciones

No hay migraciones en este sprint. Cuando existan, se aplican de forma explícita con `npm run db:migrate` (nunca como parte del build ni del despliegue), con autorización, usando una conexión de sesión (pooler en modo sesión, puerto 5432, o conexión directa) y no la del modo transacción (por verificar en la documentación de Drizzle y Supabase cuando aplique).

## 7. Cuotas y riesgos verificados (ADR-001, criterio 4)

| Servicio | Dato | Impacto |
|---|---|---|
| Vercel Hobby | Solo uso no comercial | Bloquea Hobby (§1) |
| Vercel Hobby | 100 despliegues al día (los cancelados cuentan); 1 build simultáneo; rollback solo al anterior | Bajo para este uso |
| Vercel Hobby | 1 000 000 invocaciones y 100 GB de transferencia al mes; 300 s por función | Holgado para un CRM interno |
| Vercel (todos) | Vercel Authentication disponible; en Hobby, un solo usuario externo por cuenta | Si se usa para proteger la URL, limita el acceso de responsable del producto |
| Supabase Free | Pausa tras 7 días de baja actividad (aviso previo por correo; se reanuda desde el panel) | Riesgo para PRD-RNF-005; requiere uso diario o plan de pago |
| Supabase Free | Sin respaldos automáticos ni PITR | Necesita exportación periódica (`supabase db dump` o `pg_dump`) antes de datos de prueba relevantes |
| Supabase Free | 500 MB de base de datos, 5 GB de egress, 200 clientes en el pooler | Holgado para evaluación |

Los datos pueden cambiar: volver a consultar las fuentes antes de cada decisión de plan.
