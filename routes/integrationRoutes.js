// backend/routes/integrationRoutes.js
// API servicio-a-servicio para preinforme-analytics (PA). Todas las rutas
// exigen la llave compartida (INTEGRATION_API_KEY) vía integrationAuth.
import express from "express";
import { integrationAuth } from "../middleware/integrationAuthMiddleware.js";
import { uploadSingleFile } from "./fileRoutes.js";
import {
  ensureUser,
  ssoToken,
  uploadIntegrationFile,
  deleteIntegrationFile,
  integrationConfig,
} from "../controllers/integrationController.js";
import {
  integracionNovedades,
  integracionBuscar,
  integracionMaterial,
  integracionCobertura,
  integracionUso,
} from "../controllers/integracionBibliotecaController.js";

const router = express.Router();

router.use(integrationAuth);

// Config pública de la integración (tope de subida vigente): PA la consulta
// para aplicar EL MISMO límite que la biblioteca, sin duplicar la constante.
router.get("/config", integrationConfig);

// Liga/crea usuario por email (PA es la referencia de identidad).
router.post("/users/ensure", ensureUser);

// JWT de acceso único (SSO) para abrir la biblioteca sin segundo login.
router.post("/sso", ssoToken);

// Subida a rutas de carpetas lógicas (multipart, campo "file"). Reutiliza el
// mismo multer dinámico de fileRoutes (tmpdir + límite AppSettings).
router.post("/files", uploadSingleFile, uploadIntegrationFile);

// Borrado por el uploader (body {email}).
router.delete("/files/:id", deleteIntegrationFile);

// Lectura para Preinforme (contrato de adopción, sección 2). Visibilidad de
// la cuenta `usuario` con la misma regla que la descarga individual; ver
// controllers/integracionBibliotecaController.js.
router.get("/novedades", integracionNovedades);
router.get("/buscar", integracionBuscar);
router.get("/material", integracionMaterial);
router.post("/cobertura", integracionCobertura);
router.get("/uso", integracionUso);

export default router;
