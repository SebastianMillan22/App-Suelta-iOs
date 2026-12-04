import React, { useState, useEffect } from "react";
import { MailCheck, RefreshCw, X, CheckCircle2 } from "lucide-react";
import { sendEmailVerification } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { t } from "../data/translations.js";

/**
 * Banner no bloqueante para invitar a usuarios registrados con correo/contraseña
 * a confirmar su dirección de correo en segundo plano (equilibrio UX vs. Seguridad).
 */
export function BannerVerificacionCorreo({ idioma = "es" }) {
  const [visible, setVisible] = useState(false);
  const [emailUsuario, setEmailUsuario] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [mensaje, setMensaje] = useState("");
  const [confirmadoOk, setConfirmadoOk] = useState(false);

  const evaluarEstado = () => {
    try {
      const user = auth?.currentUser;
      if (!user || !user.email) {
        setVisible(false);
        return;
      }
      const esPasswordProvider = (user.providerData || []).some((p) => p?.providerId === "password");
      if (!esPasswordProvider || user.emailVerified) {
        setVisible(false);
        return;
      }
      const ocultoSesion = typeof window !== "undefined" && window.sessionStorage?.getItem("suelta_banner_verif_oculto") === "1";
      if (ocultoSesion) {
        setVisible(false);
        return;
      }
      setEmailUsuario(user.email);
      setVisible(true);
    } catch (_) {
      setVisible(false);
    }
  };

  useEffect(() => {
    evaluarEstado();
    const onFocus = () => {
      const user = auth?.currentUser;
      if (user && !user.emailVerified) {
        user.reload().then(() => {
          if (auth?.currentUser?.emailVerified) {
            setConfirmadoOk(true);
            if (db) {
              setDoc(doc(db, "users", user.uid), { emailVerificado: true }, { merge: true }).catch(() => {});
            }
            setTimeout(() => setVisible(false), 2500);
          }
        }).catch(() => {});
      }
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  if (!visible) return null;

  const handleReenviar = async () => {
    const user = auth?.currentUser;
    if (!user || enviando || cooldown > 0) return;
    setEnviando(true);
    setMensaje("");
    try {
      await sendEmailVerification(user);
      setCooldown(60);
      setMensaje(t("¡Enlace enviado! Revisa tu bandeja de entrada o carpeta de Spam.", idioma) || "¡Enlace enviado! Revisa tu bandeja o Spam.");
    } catch (e) {
      if (e?.code === "auth/too-many-requests") {
        setCooldown(60);
        setMensaje(t("Ya enviamos un enlace recientemente. Espera un minuto antes de reenviar.", idioma) || "Ya enviamos un enlace recientemente. Espera un minuto.");
      } else {
        setMensaje(t("No se pudo enviar el correo ahora. Intenta de nuevo en unos momentos.", idioma) || "No se pudo enviar el correo ahora.");
      }
    } finally {
      setEnviando(false);
    }
  };

  const handleComprobar = async () => {
    const user = auth?.currentUser;
    if (!user || verificando) return;
    setVerificando(true);
    setMensaje("");
    try {
      await user.reload();
      if (auth?.currentUser?.emailVerified) {
        setConfirmadoOk(true);
        setMensaje(t("¡Correo confirmado con éxito! Tu cuenta está protegida.", idioma) || "¡Correo confirmado con éxito!");
        if (db) {
          setDoc(doc(db, "users", user.uid), { emailVerificado: true }, { merge: true }).catch(() => {});
        }
        setTimeout(() => setVisible(false), 2400);
      } else {
        setMensaje(t("Aún no detectamos la confirmación. Abre el enlace en tu correo y vuelve a tocar aquí.", idioma) || "Aún no detectamos la confirmación en tu correo.");
      }
    } catch (_) {
      setMensaje(t("No pudimos comprobar el estado ahora. Intenta de nuevo.", idioma) || "No pudimos comprobar ahora.");
    } finally {
      setVerificando(false);
    }
  };

  const handleOcultar = () => {
    try {
      window.sessionStorage?.setItem("suelta_banner_verif_oculto", "1");
    } catch (_) {}
    setVisible(false);
  };

  return (
    <div style={{
      background: confirmadoOk
        ? "linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)"
        : "linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)",
      border: `1px solid ${confirmadoOk ? "#86efac" : "#fde68a"}`,
      borderRadius: 14,
      padding: "11px 13px",
      margin: "4px 0 10px",
      position: "relative"
    }}>
      {!confirmadoOk && (
        <button
          type="button"
          onClick={handleOcultar}
          aria-label={t("Cerrar", idioma)}
          style={{
            position: "absolute",
            top: 8,
            right: 8,
            background: "transparent",
            border: "none",
            color: "#92400e",
            cursor: "pointer",
            padding: 2
          }}
        >
          <X size={15} />
        </button>
      )}
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10, paddingRight: 18 }}>
        <div style={{
          width: 30,
          height: 30,
          borderRadius: 10,
          background: confirmadoOk ? "#16a34a" : "#d97706",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          marginTop: 1
        }}>
          {confirmadoOk ? <CheckCircle2 size={16} /> : <MailCheck size={16} />}
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ margin: 0, fontSize: 12.5, fontWeight: 700, color: confirmadoOk ? "#166534" : "#92400e" }}>
            {confirmadoOk
              ? (t("¡Correo verificado!", idioma) || "¡Correo verificado!")
              : (t("Confirma tu correo electrónico", idioma) || "Confirma tu correo electrónico")}
          </p>
          <p style={{ margin: "2px 0 0", fontSize: 11.5, color: confirmadoOk ? "#15803d" : "#78350f", lineHeight: 1.4 }}>
            {confirmadoOk
              ? (t("Tu cuenta y tu respaldo en la nube ya están 100% protegidos.", idioma) || "Tu cuenta y tu respaldo en la nube ya están protegidos.")
              : `${t("Enviamos un enlace a", idioma) || "Enviamos un enlace a"} ${emailUsuario}. ${t("Confírmalo para proteger tu cuenta y recuperar tu progreso.", idioma) || "Confírmalo para proteger tu cuenta."}`}
          </p>
          {mensaje && !confirmadoOk && (
            <p style={{ margin: "5px 0 0", fontSize: 11, fontWeight: 600, color: "#b45309" }}>{mensaje}</p>
          )}
          {!confirmadoOk && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              <button
                type="button"
                onClick={handleComprobar}
                disabled={verificando}
                style={{
                  background: "#d97706",
                  color: "#fff",
                  border: "none",
                  borderRadius: 999,
                  padding: "5px 11px",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4
                }}
              >
                <RefreshCw size={11} />
                <span>{verificando ? (t("Comprobando...", idioma) || "Comprobando...") : (t("Ya lo confirmé", idioma) || "Ya lo confirmé")}</span>
              </button>
              <button
                type="button"
                onClick={handleReenviar}
                disabled={enviando || cooldown > 0}
                style={{
                  background: "rgba(255,255,255,0.75)",
                  color: "#92400e",
                  border: "1px solid #f59e0b",
                  borderRadius: 999,
                  padding: "5px 11px",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: (enviando || cooldown > 0) ? "default" : "pointer",
                  opacity: (enviando || cooldown > 0) ? 0.65 : 1
                }}
              >
                {cooldown > 0
                  ? `${t("Reenviar en", idioma) || "Reenviar en"} ${cooldown}s`
                  : enviando
                    ? (t("Enviando...", idioma) || "Enviando...")
                    : (t("Reenviar enlace", idioma) || "Reenviar enlace")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
