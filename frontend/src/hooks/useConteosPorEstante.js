import { useCallback, useEffect, useState } from "react";
import fileService from "../services/fileService";
import { useAuth } from "../contexts/AuthContext";

// Cuántos archivos hay en cada estante y de cada tipo, contados en el
// servidor (GET /api/files/estantes) con la misma regla de permisos que la
// descarga. Admin y docente reciben además «porOrdenar». Se guarda un minuto
// en memoria: ir del inicio a un estante y volver no lo pide de nuevo. Quien
// sube, edita o clasifica llama a olvidarConteosPorEstante().
const VIGENCIA_MS = 60 * 1000;
let cache = { userId: null, en: 0, conteos: null };

export const olvidarConteosPorEstante = () => {
  cache = { userId: null, en: 0, conteos: null };
};

const vigente = (userId) =>
  cache.conteos && cache.userId === userId && Date.now() - cache.en < VIGENCIA_MS;

function useConteosPorEstante() {
  const { user, isLoading: cargandoSesion } = useAuth();
  const userId = user?._id || null;
  const [conteos, setConteos] = useState(vigente(userId) ? cache.conteos : null);
  const [cargando, setCargando] = useState(!vigente(userId));
  const [error, setError] = useState("");

  const cargar = useCallback(
    async ({ forzar = false } = {}) => {
      if (!userId) return;
      if (!forzar && vigente(userId)) {
        setConteos(cache.conteos);
        setCargando(false);
        return;
      }
      setCargando(true);
      setError("");
      try {
        const datos = await fileService.conteosPorEstante();
        cache = { userId, en: Date.now(), conteos: datos };
        setConteos(datos);
      } catch (err) {
        setError(err?.message || "No se pudo cargar la biblioteca.");
      } finally {
        setCargando(false);
      }
    },
    [userId]
  );

  useEffect(() => {
    if (!cargandoSesion) cargar();
  }, [cargar, cargandoSesion]);

  const recargar = useCallback(() => cargar({ forzar: true }), [cargar]);

  return { conteos, cargando, error, recargar };
}

export default useConteosPorEstante;
