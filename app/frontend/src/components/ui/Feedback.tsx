export function Spinner({ label = "Cargando" }: { label?: string }) {
  return (
    <p className="muted" role="status">
      {label}...
    </p>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p className="field-error" role="alert">
      {message}
    </p>
  );
}
