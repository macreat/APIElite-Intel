import { Outlet } from "react-router-dom";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { DiscoveryTour } from "../tour/DiscoveryTour";

export function SiteLayout() {
  return (
    <>
      <a href="#main" className="skip-link">
        Saltar al contenido
      </a>
      <SiteHeader />
      <main id="main">
        <Outlet />
      </main>
      <SiteFooter />
      <DiscoveryTour />
    </>
  );
}
