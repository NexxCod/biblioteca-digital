import React, { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import LibraryHeader from "./LibraryHeader";
import MobileTopBar from "./Mobile/MobileTopBar";
import MobileDrawer from "./Mobile/MobileDrawer";

const abrirBusqueda = () => {
  if (typeof window !== "undefined" && typeof window.__openSearch === "function") {
    window.__openSearch();
  }
};

/**
 * El marco de las páginas nuevas (estantes, archivo, Orden, subir): la barra
 * de escritorio, la del teléfono con su menú, y el contenido en <main>.
 * Igual que el de la carpeta y Recientes, sin repetirlo en cada página.
 */
function PaginaBiblioteca({ tituloMovil, rotuloMovil, alVolver, children }) {
  const { user, logout } = useAuth();
  const [menuAbierto, setMenuAbierto] = useState(false);

  return (
    <div className="min-h-screen">
      <LibraryHeader user={user} logout={logout} />
      <div className="page-shell md:pt-7">
        <MobileTopBar
          user={user}
          currentFolderName={tituloMovil}
          rotulo={rotuloMovil}
          canGoBack={Boolean(alVolver)}
          onBack={alVolver}
          onOpenDrawer={() => setMenuAbierto(true)}
          onOpenSearch={abrirBusqueda}
        />
        <MobileDrawer
          open={menuAbierto}
          onClose={() => setMenuAbierto(false)}
          user={user}
          onLogout={logout}
        />
        <main id="contenido">{children}</main>
      </div>
    </div>
  );
}

export default PaginaBiblioteca;
