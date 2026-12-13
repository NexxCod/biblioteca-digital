import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

function ProtectedRoute({ children }) {
  const { isLoggedIn, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    // Muestra un indicador de carga mientras se verifica la autenticación inicial
    return (
      <div className="flex h-screen items-center justify-center gap-2 text-muted" role="status">
        <span className="spinner" aria-hidden="true" />
        Verificando tu sesión…
      </div>
    );
  }

  if (!isLoggedIn) {
    // Sin sesión: al login, con la vuelta a esta misma página (?redirect=),
    // p. ej. el enlace compartido /file/<id> o /subir?estante=…&tema=….
    // 'replace' evita volver con «atrás» a la página protegida.
    const destino = `${location.pathname}${location.search}`;
    const query = destino && destino !== '/' ? `?redirect=${encodeURIComponent(destino)}` : '';
    return <Navigate to={`/login${query}`} replace />;
  }

  // Si está logueado, renderiza el componente hijo (la página protegida)
  // Si usas <ProtectedRoute><HomePage/></ProtectedRoute> -> children es HomePage
  // Si usas <Route element={<ProtectedRoute><Outlet/></ProtectedRoute>} -> children es Outlet
  // Usaremos Outlet para un layout anidado más adelante, pero funciona igual para children
  return children ? children : <Outlet />;
}

export default ProtectedRoute;