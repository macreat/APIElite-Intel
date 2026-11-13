import { Outlet } from "react-router-dom";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { TabBar } from "./TabBar";
import { DiscoveryTour } from "../tour/DiscoveryTour";
import { ConsentDialog } from "../consent/ConsentDialog";

export function SiteLayout() {
  return (
    <>
      <a href="#main" className="skip-link">
        Saltar al contenido
      </a>
      <SiteHeader />
      <main id="main" className="site-main">
        <Outlet />
      </main>
      <SiteFooter />
      <TabBar />
      <DiscoveryTour />
      <ConsentDialog />
    </>
  );
}
