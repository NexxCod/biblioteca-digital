import { useCallback, useEffect, useState } from "react";
import fileService from "../services/fileService";
import { useAuth } from "../contexts/AuthContext";

// Todo lo que esta cuenta puede ver, para el inicio por estantes y para cada
// estante. El backend aún no cuenta ni filtra por estante o tipo, así que se
// pide la lista completa una vez y se agrupa en el navegador. Se guarda un
// minuto en memoria: ir del inicio a un estante y volver no la pide de nuevo.
const VIGENCIA_MS = 60 * 1000;
let cache = { userId: null, en: 0, archivos: null };

export const olvidarArchivosVisibles = () => {
  cache = { userId: null, en: 0, archivos: null };
};

function useArchivosVisibles() {
  const { user, isLoading: cargandoSesion } = useAuth();
  const userId = user?._id || null;
  const vigente =
    cache.archivos && cache.userId === userId && Date.now() - cache.en < VIGENCIA_MS;
  const [archivos, setArchivos] = useState(vigente ? cache.archivos : []);
  const [cargando, setCargando] = useState(!vigente);
  const [error, setError] = useState("");

  const cargar = useCallback(
    async ({ forzar = false } = {}) => {
      if (!userId) return;
      if (
        !forzar &&
        cache.archivos &&
        cache.userId === userId &&
        Date.now() - cache.en < VIGENCIA_MS
      ) {
        setArchivos(cache.archivos);
        setCargando(false);
        return;
      }
      setCargando(true);
      setError("");
      try {
        const lista = await fileService.listVisibleFiles();
        cache = { userId, en: Date.now(), archivos: lista };
        setArchivos(lista);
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

  return { archivos, cargando, error, recargar };
}

export default useArchivosVisibles;
