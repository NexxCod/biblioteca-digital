import { useCallback, useEffect, useState } from "react";
import favoritesService from "../services/favoritesService";

// Hook simple para manejar el set de favoritos del usuario actual.
export default function useFavorites(enabled = true) {
  const [favoriteIds, setFavoriteIds] = useState(() => new Set());
  const [isLoading, setIsLoading] = useState(false);

  const load = useCallback(async () => {
    if (!enabled) return;
    setIsLoading(true);
    try {
      const ids = await favoritesService.getIds();
      setFavoriteIds(new Set(ids));
    } catch {
      /* noop */
    } finally {
      setIsLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = useCallback(async (fileId) => {
    try {
      // Optimistic update
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (next.has(fileId)) next.delete(fileId);
        else next.add(fileId);
        return next;
      });
      const result = await favoritesService.toggle(fileId);
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        if (result.favorite) next.add(fileId);
        else next.delete(fileId);
        return next;
      });
    } catch {
      // Rollback on error
      load();
    }
  }, [load]);

  return { favoriteIds, toggle, isLoading, reload: load };
}
