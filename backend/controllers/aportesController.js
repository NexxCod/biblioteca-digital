// backend/controllers/aportesController.js
// GET /api/users/me/aportes — «Mis aportes» (contrato de adopción, sección 5):
// cuántos archivos subió la persona de la sesión y cuántas veces se abrieron.
// Solo los ve su autor: no hay parámetro de usuario, se usa req.user. Sin
// rankings ni comparaciones. Cálculo en utils/reconocimiento.js.
import { misAportes } from "../utils/reconocimiento.js";

const crearMisAportes = ({ calcular = misAportes, log = console } = {}) =>
  async (req, res) => {
    try {
      const aportes = await calcular({ userId: req.user._id });
      res.status(200).json(aportes);
    } catch (error) {
      log.error("Error calculando Mis aportes:", error);
      res.status(500).json({ message: "Error calculando tus aportes." });
    }
  };

const getMisAportes = crearMisAportes();

export { getMisAportes, crearMisAportes };
