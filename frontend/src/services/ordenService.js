import api from "./api";

// Panel «Orden» (/api/orden, admin y docente). Proponer no es decidir: los GET
// listan propuestas y los POST devuelven una vista previa salvo que lleven
// { confirmar: true }. Nada se aplica sin que una persona lo confirme.

const sugerencias = async ({ pagina = 1, limite = 50, soloConSugerencia = false } = {}) => {
  const params = new URLSearchParams({ pagina: String(pagina), limite: String(limite) });
  if (soloConSugerencia) params.set("soloConSugerencia", "1");
  const r = await api.get(`/orden/sugerencias?${params.toString()}`);
  return r.data;
};

const duplicados = async () => (await api.get("/orden/duplicados")).data;

const carpetas = async () => (await api.get("/orden/carpetas")).data;

const sinDescripcion = async ({ pagina = 1, limite = 50 } = {}) =>
  (await api.get(`/orden/sin-descripcion?pagina=${pagina}&limite=${limite}`)).data;

// cambios: [{ id, estante?, tipoMaterial? }] (hasta 200). Sin confirmar →
// { vistaPrevia: true, cambiarian, porCampo, archivos, omitidos }.
const clasificar = async (cambios, { confirmar = false } = {}) =>
  (await api.post("/orden/clasificar", { cambios, confirmar })).data;

const archivarCarpeta = async (id, { confirmar = false } = {}) =>
  (await api.post(`/orden/carpetas/${id}/archivar`, { confirmar })).data;

const desarchivarCarpeta = async (id) =>
  (await api.post(`/orden/carpetas/${id}/desarchivar`, {})).data;

const subirContenido = async (id, { confirmar = false } = {}) =>
  (await api.post(`/orden/carpetas/${id}/subir-contenido`, { confirmar })).data;

const ordenService = {
  sugerencias,
  duplicados,
  carpetas,
  sinDescripcion,
  clasificar,
  archivarCarpeta,
  desarchivarCarpeta,
  subirContenido,
};

export default ordenService;
