import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./state/AuthContext";
import { CartProvider } from "./state/CartContext";
import { TourProvider } from "./state/TourContext";
import { SiteLayout } from "./components/layout/SiteLayout";
import { AdminLayout } from "./components/layout/AdminLayout";
import { RequireStaff } from "./components/auth/RequireStaff";
import { Recargas } from "./pages/customer/Recargas";
import { Impresiones } from "./pages/customer/Impresiones";
import { Tienda } from "./pages/customer/Tienda";
import { ProductDetail } from "./pages/customer/ProductDetail";
import { Cookies } from "./pages/customer/Cookies";
import { Carrito } from "./pages/customer/Carrito";
import { PagoSandbox } from "./pages/customer/PagoSandbox";
import { Pedido } from "./pages/customer/Pedido";
import { Cuenta } from "./pages/customer/Cuenta";
import { Servicios } from "./pages/customer/Servicios";
import { Privacidad } from "./pages/customer/Privacidad";
import { AdminLogin } from "./pages/staff/AdminLogin";
import { AdminQueue } from "./pages/staff/AdminQueue";
import { AdminCatalogo } from "./pages/staff/AdminCatalogo";
import { AdminPlanes } from "./pages/staff/AdminPlanes";
import { AdminTarifas } from "./pages/staff/AdminTarifas";
import { AdminAgente } from "./pages/staff/AdminAgente";
import { AdminReportes } from "./pages/staff/AdminReportes";
import { AdminResumen } from "./pages/staff/AdminResumen";
import { AdminClientes } from "./pages/staff/AdminClientes";
import { AdminVisitas } from "./pages/staff/AdminVisitas";
import { AdminWhatsApp } from "./pages/staff/AdminWhatsApp";
import { AdminContenido } from "./pages/staff/AdminContenido";
import { Bimovil } from "./pages/sandbox/Bimovil";

// The immersive home carries GSAP, Lenis and (lazily) Three.js; only the landing downloads them.
const Home = lazy(() => import("./pages/customer/Home").then((module) => ({ default: module.Home })));
import { NotFound } from "./pages/NotFound";

function CustomerShell() {
  return (
    <TourProvider>
      <SiteLayout />
    </TourProvider>
  );
}

export function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<CustomerShell />}>
              <Route
                path="/"
                element={
                  <Suspense fallback={<div className="xp-loading" aria-busy="true" />}>
                    <Home />
                  </Suspense>
                }
              />
              <Route path="/recargas" element={<Recargas />} />
              <Route path="/impresiones" element={<Impresiones />} />
              <Route path="/tienda" element={<Tienda />} />
              <Route path="/tienda/:id" element={<ProductDetail />} />
              <Route path="/carrito" element={<Carrito />} />
              <Route path="/pago/:token" element={<PagoSandbox />} />
              <Route path="/pedido/:tracking" element={<Pedido />} />
              <Route path="/cuenta" element={<Cuenta />} />
              <Route path="/servicios" element={<Servicios />} />
              <Route path="/privacidad" element={<Privacidad />} />
              <Route path="/cookies" element={<Cookies />} />
              <Route path="*" element={<NotFound />} />
            </Route>

            <Route path="/admin/login" element={<AdminLogin />} />
            <Route element={<RequireStaff />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminQueue />} />
                <Route path="catalogo" element={<AdminCatalogo />} />
                <Route path="planes" element={<AdminPlanes />} />
                <Route path="tarifas" element={<AdminTarifas />} />
                <Route path="agente" element={<AdminAgente />} />
                <Route path="reportes" element={<AdminReportes />} />
                <Route path="resumen" element={<AdminResumen />} />
                <Route path="clientes" element={<AdminClientes />} />
                <Route path="visitas" element={<AdminVisitas />} />
                <Route path="whatsapp" element={<AdminWhatsApp />} />
                <Route path="contenido" element={<AdminContenido />} />
              </Route>
            </Route>

            <Route path="/sandbox/bimovil" element={<Bimovil />} />
          </Routes>
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  );
}
