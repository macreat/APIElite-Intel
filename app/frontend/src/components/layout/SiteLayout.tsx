import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { trackPageview } from "../../lib/analytics";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { TabBar } from "./TabBar";
import { DiscoveryTour } from "../tour/DiscoveryTour";
import { ConsentDialog } from "../consent/ConsentDialog";

export function SiteLayout() {
  const { pathname } = useLocation();
  useEffect(() => {
    trackPageview(pathname);
  }, [pathname]);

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
