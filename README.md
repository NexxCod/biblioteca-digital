# Biblioteca Digital

Repositorio único de la Biblioteca Digital de la residencia, integrada con
Preinforme Analytics.

| Carpeta | Qué es | Despliegue (Railway) |
|---|---|---|
| `backend/` | Servidor: Express 5 + Mongoose, archivos en Cloudinary/Google Drive, API de integración con Preinforme (`/api/integration`). | servicio `biblioteca-digital`, raíz `/backend` |
| `frontend/` | Pantalla: Vite + React 19 + Tailwind v4 (biblioteca.preinfor.me). | servicio `frontend-biblioteca-digital`, raíz `/frontend` |

Cada servicio se redespliega solo cuando cambia su carpeta.

## Trabajar en local

```bash
cd backend && npm ci && npm run dev      # servidor (necesita .env)
cd frontend && npm ci && npm run dev     # pantalla (VITE_API_BASE_URL)
```

Pruebas: `cd backend && npm test`; pantalla: `cd frontend && npm run lint && npm run build`.
La integración continua corre ambas (`.github/workflows/pruebas.yml`).

## Historia

Nació de unir `NexxCod/biblioteca-digital` (servidor) y
`NexxCod/frontend-biblioteca-digital` (pantalla), conservando la historia de
ambos (`git log --follow backend/server.js`). Los repositorios anteriores
quedan archivados, solo de lectura.

Detalle de cada parte: `backend/README.md` y `frontend/README.md`.
