import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import PaginaBiblioteca from "../components/PaginaBiblioteca";
import UploadFileModal from "../components/Modals/UploadFileModal";
import Icono from "../components/Icono";
import groupService from "../services/groupService";
import {
  ROLES_QUE_SUBEN,
  TEMA_MAX,
  esEstante,
  esTipoMaterial,
  rotuloEstante,
} from "../utils/clasificacion";

/**
 * /subir?estante=<clave>&tema=<texto>[&tipo=<clave>]: la subida en su propia
 * página, con lo que venga en la dirección ya puesto. La usan los «Pedidos
 * de material» de Preinforme (que entran por /sso y vuelven aquí). Un valor
 * desconocido se ignora: la persona elige.
 */
function SubirPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [grupos, setGrupos] = useState([]);
  const [subidos, setSubidos] = useState(0);

  const estante = esEstante(params.get("estante")) ? params.get("estante") : "";
  const tipo = esTipoMaterial(params.get("tipo")) ? params.get("tipo") : "";
  const tema = (params.get("tema") || "").replace(/\s+/g, " ").trim().slice(0, TEMA_MAX);
  const puedeSubir = ROLES_QUE_SUBEN.includes(user?.role);

  useEffect(() => {
    if (user?.role === "admin") {
      groupService
        .listGroups()
        .then((g) => setGrupos(g || []))
        .catch(() => setGrupos([]));
    } else {
      setGrupos(user?.groups || []);
    }
  }, [user]);

  const salir = () => navigate(estante ? `/estante/${estante}` : "/");

  return (
    <PaginaBiblioteca tituloMovil="Subir material" rotuloMovil="Biblioteca" alVolver={salir}>
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 md:mb-5">
          <p className="rotulo">Subir material</p>
          <h1 className="mt-1 hidden text-[27px] font-bold leading-tight text-ink md:block">
            {tema ? `Material sobre «${tema}»` : "Subir material"}
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {estante
              ? `Va al estante ${rotuloEstante(estante)}. Elige los archivos y confirma el tipo.`
              : "Elige los archivos, el estante y el tipo. Nada más es obligatorio."}
          </p>
        </div>

        {!puedeSubir ? (
          <div className="empty-state !py-12">
            <p className="es-title">Tu cuenta no puede subir archivos</p>
            <p className="es-hint">
              Si tienes material para compartir, pídele a un docente o a la jefatura que te dé permiso o que lo suba.
            </p>
            <Link to="/" className="app-button-secondary mt-4">
              <Icono nombre="inicio" />
              Volver al inicio
            </Link>
          </div>
        ) : (
          <div className="card p-4 sm:p-5">
            {subidos > 0 && (
              <p className="status-success mb-4" role="status">
                Listo: el material quedó en la biblioteca. Puedes subir más o volver.
              </p>
            )}
            <UploadFileModal
              isOpen
              enPagina
              onClose={salir}
              targetFolderId={null}
              groupsToShow={grupos}
              onFileUploaded={() => setSubidos((n) => n + 1)}
              estanteInicial={estante}
              tipoInicial={tipo}
              temaInicial={tema}
            />
          </div>
        )}
      </div>
    </PaginaBiblioteca>
  );
}

export default SubirPage;
