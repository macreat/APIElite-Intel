import { Link } from "react-router-dom";
import { ArrowRight, Cpu, ImagePlay, MessageCircle, Percent, Smartphone } from "lucide-react";
import { useAuth } from "../../state/AuthContext";
import { PageHeader } from "../../components/ui/PageHeader";
import { AGENT_ENABLED } from "../../lib/features";

const ITEMS = [
  { to: "/admin/ajustes/whatsapp", title: "WhatsApp y SMS", hint: "Vincular el bot, mensajes de prueba y lo que se ha enviado.", icon: MessageCircle, adminOnly: false },
  { to: "/admin/ajustes/contenido", title: "Página de inicio y QR de pagos", hint: "Video, foto y mensaje de Conócenos, y el QR de Nequi para las transferencias.", icon: ImagePlay, adminOnly: true },
  { to: "/admin/ajustes/planes", title: "Precios de recargas", hint: "Recargas y paquetes por operador.", icon: Smartphone, adminOnly: false },
  { to: "/admin/ajustes/tarifas", title: "Tarifas de impresión", hint: "Precio por página de láser, normal y fotográfica.", icon: Percent, adminOnly: false },
  ...(AGENT_ENABLED
    ? [{ to: "/admin/ajustes/agente", title: "PC del mostrador", hint: "El agente que abre Bemóvil y la impresora.", icon: Cpu, adminOnly: false }]
    : []),
];

/** Everything that is set up once, out of the way of the daily work. */
export function AdminAjustes() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  return (
    <div>
      <PageHeader
        title="Ajustes"
        subtitle={`Lo que se configura una vez: precios, mensajes${AGENT_ENABLED ? ", la página de inicio y el PC del mostrador" : " y la página de inicio"}.`}
      />
      <div className="svc-grid mt-4">
        {ITEMS.filter((item) => isAdmin || !item.adminOnly).map(({ to, title, hint, icon: Icon }) => (
          <Link key={to} to={to} className="svc-card">
            <span className="icon-badge" aria-hidden="true">
              <Icon />
            </span>
            <strong>{title}</strong>
            <span className="muted">{hint}</span>
            <span className="svc-card__foot">
              Abrir <ArrowRight aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
