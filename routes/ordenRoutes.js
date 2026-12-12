// backend/routes/ordenRoutes.js
// Panel «Orden» (contrato de adopción, sección 4): admin y docente.
// Proponer (GET) y aplicar lo que una persona confirma (POST con
// { confirmar: true }; sin eso, vista previa). Ver controllers/ordenController.js.
import express from "express";
import { protect, docenteOrAdmin } from "../middleware/authMiddleware.js";
import orden from "../controllers/ordenController.js";

const router = express.Router();

router.use(protect, docenteOrAdmin);

router.get("/sugerencias", orden.sugerencias);
router.get("/duplicados", orden.duplicados);
router.get("/carpetas", orden.carpetas);
router.get("/sin-descripcion", orden.sinDescripcion);

router.post("/clasificar", orden.clasificar);
router.post("/carpetas/:id/archivar", orden.archivar);
router.post("/carpetas/:id/desarchivar", orden.desarchivar);
router.post("/carpetas/:id/subir-contenido", orden.subirContenido);

export default router;
