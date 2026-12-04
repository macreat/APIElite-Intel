import { LayoutGrid, Printer, ShoppingBag, Smartphone } from "lucide-react";

/** The services, in the order the header, tab bar and home page show them. */
export const SERVICES = [
  { to: "/recargas", label: "Recargas", short: "Recargas", icon: Smartphone },
  { to: "/impresiones", label: "Impresiones", short: "Imprimir", icon: Printer },
  { to: "/tienda", label: "Papelería", short: "Tienda", icon: ShoppingBag },
  { to: "/servicios", label: "Servicios", short: "Servicios", icon: LayoutGrid },
];

/** Tracking codes use an alphabet without 0/O/1/I (see the order-lifecycle spec). */
export const TRACKING_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

export function normalizeTrackingCode(input: string): string {
  return input.replace(/[\s-]/g, "").toUpperCase();
}
