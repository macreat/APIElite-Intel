import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { deleteAboutMedia, updateAbout, uploadAboutMedia } from "../../api/admin";
import { getStoreInfo } from "../../api/store";
import type { StoreAbout } from "../../api/types";
import { invalidateStoreInfo } from "../../hooks/useStoreInfo";
import { AdminOnly } from "../../components/auth/RequireStaff";
import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorNote, Spinner } from "../../components/ui/Feedback";

function Contenido() {
  const [about, setAbout] = useState<StoreAbout | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [greeting, setGreeting] = useState("");
  const [intro, setIntro] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function apply(next: StoreAbout) {
    setAbout(next);
    setName(next.employee_name ?? "");
    setRole(next.employee_role ?? "");
    setGreeting(next.employee_message ?? "");
    setIntro(next.intro ?? "");
    invalidateStoreInfo();
  }

  useEffect(() => {
    getStoreInfo()
      .then((info) => {
        apply(info.about);
        setQrUrl(info.transfer?.qr_url ?? null);
      })
      .catch(() => setError("No pudimos cargar el contenido."));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy("text");
    setError(null);
    try {
      apply(await updateAbout({ employee_name: name, employee_role: role, employee_message: greeting, intro }));
      setMessage("Guardado. Ya se ve en la página de inicio.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos guardar.");
    } finally {
      setBusy(null);
    }
  }

  async function upload(slot: "video" | "photo" | "qr", event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(slot);
    setError(null);
    try {
      apply(await uploadAboutMedia(slot, file));
      if (slot === "qr") setQrUrl((await getStoreInfo()).transfer?.qr_url ?? null);
      setMessage(slot === "video" ? "Video publicado." : slot === "qr" ? "QR publicado: ya sale en las instrucciones de transferencia." : "Foto publicada.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos subir el archivo.");
    } finally {
      setBusy(null);
    }
  }

  async function remove(slot: "video" | "photo" | "qr") {
    setBusy(slot);
    try {
      apply(await deleteAboutMedia(slot));
      if (slot === "qr") setQrUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos quitar el archivo.");
    } finally {
      setBusy(null);
    }
  }

  if (!about) return error ? <ErrorNote message={error} /> : <Spinner label="Cargando" />;

  return (
    <div>
      <PageHeader
        title="Página de inicio y QR de pagos"
        subtitle="La sección Conócenos de élité.com (video del local y foto de quien atiende) y el QR para pagar por transferencia."
      />
      {error && <ErrorNote message={error} />}
      {message && (
        <p className="callout mt-3" role="status">
          {message}
        </p>
      )}
      <div className="admin-split mt-4">
        <form className="card stack" onSubmit={save}>
          <h2 className="section-title">Quién atiende</h2>
          <div className="form-row">
            <label htmlFor="empName">Nombre</label>
            <input id="empName" className="field" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="form-row">
            <label htmlFor="empRole">Cargo o frase</label>
            <input id="empRole" className="field" maxLength={80} value={role} onChange={(event) => setRole(event.target.value)} />
          </div>
          <div className="form-row">
            <label htmlFor="empMessage">Mensaje para el cliente</label>
            <textarea
              id="empMessage"
              className="field"
              rows={4}
              maxLength={600}
              value={greeting}
              onChange={(event) => setGreeting(event.target.value)}
            />
            <span className="muted small">En primera persona, como si hablara en el mostrador. Sale en Conócenos.</span>
          </div>
          <div className="form-row">
            <label htmlFor="intro">Presentación de la tienda</label>
            <textarea id="intro" className="field" rows={4} maxLength={600} value={intro} onChange={(event) => setIntro(event.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={busy !== null}>
            {busy === "text" ? "Guardando" : "Guardar"}
          </button>
        </form>

        <div className="stack">
          <div className="card stack">
            <h2 className="section-title">QR de pagos (Nequi o banco)</h2>
            {qrUrl ? (
              <img className="media-preview media-preview--qr" src={qrUrl} alt="QR de pagos actual" />
            ) : (
              <p className="muted">Sin QR. Los pedidos desde $10.000 se pagan por transferencia; con el QR también pueden escanearlo. PNG o JPG, hasta 2 MB.</p>
            )}
            <div className="row">
              <label className="btn btn-secondary">
                {busy === "qr" ? "Subiendo" : qrUrl ? "Cambiar QR" : "Subir QR"}
                <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void upload("qr", event)} />
              </label>
              {qrUrl && (
                <button type="button" className="btn btn-ghost" onClick={() => void remove("qr")}>
                  Quitar
                </button>
              )}
            </div>
          </div>
          <div className="card stack">
            <h2 className="section-title">Foto de quien atiende</h2>
            <img
              className="media-preview media-preview--photo"
              src={about.photo_url ?? "/conocenos/personal-retrato.webp"}
              alt="Foto que se ve hoy en la web"
            />
            <p className="muted small">
              {about.photo_url
                ? "Foto subida desde aquí. Se ve en Conócenos y en la foto redonda del inicio. Si la quitas, vuelve la foto original."
                : "Foto original de la web, en Conócenos y en la foto redonda del inicio. Si subes otra, la reemplaza en esos dos lugares. JPG, PNG o WebP, hasta 8 MB."}
            </p>
            <div className="row">
              <label className="btn btn-secondary">
                {busy === "photo" ? "Subiendo" : "Cambiar foto"}
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => void upload("photo", event)} />
              </label>
              {about.photo_url && (
                <button type="button" className="btn btn-ghost" onClick={() => void remove("photo")}>
                  Quitar
                </button>
              )}
            </div>
          </div>
          <div className="card stack">
            <h2 className="section-title">Video del local</h2>
            <video className="media-preview" src={about.video_url ?? "/conocenos/recorrido.mp4"} controls muted playsInline />
            <p className="muted small">
              {about.video_url
                ? "Video subido desde aquí: es el recorrido virtual de Conócenos (se avanza con el scroll). Si lo quitas, vuelve el recorrido original."
                : "Recorrido virtual original de Conócenos (se avanza con el scroll). Si subes otro, lo reemplaza. Graba caminando despacio desde la calle hasta el mostrador, sin sonido. MP4 o WebM, hasta 60 MB, de 15 a 30 segundos."}
            </p>
            <div className="row">
              <label className="btn btn-secondary">
                {busy === "video" ? "Subiendo" : "Cambiar video"}
                <input type="file" accept="video/mp4,video/webm" hidden onChange={(event) => void upload("video", event)} />
              </label>
              {about.video_url && (
                <button type="button" className="btn btn-ghost" onClick={() => void remove("video")}>
                  Quitar
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminContenido() {
  return (
    <AdminOnly>
      <Contenido />
    </AdminOnly>
  );
}
