import api from "./api";

// «Mis aportes» (GET /api/users/me/aportes): cuántos archivos subió la cuenta
// de la sesión y cuántas veces los abrieron otras personas. Solo lo propio:
// la ruta no acepta otro usuario y no hay comparaciones entre personas.
// Devuelve { archivosSubidos, aperturas, descargas, aperturasEsteMes }.
const misAportes = async () => (await api.get("/users/me/aportes")).data;

const aportesService = { misAportes };

export default aportesService;
