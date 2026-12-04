import { NavLink, Outlet } from "react-router-dom";

interface Tab {
  to: string;
  label: string;
  end?: boolean;
}

/** Sub-sections of a console section, as pills above its pages. */
export function SectionTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  return (
    <>
      <nav className="segmented section-tabs" aria-label={label}>
        {tabs.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => (isActive ? "is-active" : "")}>
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
}

export function GrowthSection() {
  return (
    <SectionTabs
      label="Crecimiento"
      tabs={[
        { to: "/admin/crecimiento", label: "Ventas y clientes", end: true },
        { to: "/admin/crecimiento/visitas", label: "Visitas a la web" },
        { to: "/admin/crecimiento/reporte", label: "Reporte del día" },
      ]}
    />
  );
}
