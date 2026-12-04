import React from "react";
import { createPortal } from "react-dom";
import { ShieldCheck, Sparkles, ArrowRight, ExternalLink, Lock, AlertTriangle, X, RefreshCw } from "lucide-react";
import { esPlataformaIos, obtenerUrlGestionGooglePlay } from "../utils/googlePlayBilling.js";
import { t } from "../data/translations.js";

/**
 * ModalConfirmacionSuscripcion
 * Maneja las reglas de negocio de suscripción:
 * - "prueba_3_dias": Informa al usuario que puede usar los 3 días gratis con cobro automático el 4° día a la tarjeta asociada.
 * - "cambiar_mensual_a_anual": Informa que ya tiene Plan Mensual activo y le permite cambiar al Plan Anual (cancelando mensual).
 * - "mensual_ya_activo": Informa que el Plan Mensual ya está activo y ofrece cambiar al Anual o gestionar en tienda.
 * - "anual_bloqueado": Bloquea cualquier acción cuando el Plan Anual está activo; solo permite ir a cancelar directamente en Apple Store / Google Play.
 */
export function ModalConfirmacionSuscripcion({
  modo, // "prueba_3_dias" | "cambiar_mensual_a_anual" | "mensual_ya_activo" | "anual_bloqueado" | null
  planNombre = "",
  planPrecio = "",
  onConfirmar = null,
  onCambiarAAnual = null,
  onClose = null,
  idioma = "es"
}) {
  if (!modo || typeof document === "undefined") return null;

  const esApple = esPlataformaIos();
  const nombreTienda = esApple ? "Apple App Store" : "Google Play Store";
  const urlGestion = obtenerUrlGestionGooglePlay(modo === "anual_bloqueado" ? "suelta_sub_annual" : "suelta_sub_monthly");

  const abrirGestionTienda = () => {
    try {
      window.open(urlGestion, "_blank", "noopener,noreferrer");
    } catch (_) {
      window.location.href = urlGestion;
    }
  };

  let icono = <Sparkles size={26} color="#6b21a8" />;
  let iconoBg = "rgba(124, 58, 237, 0.12)";
  let titulo = "";
  let descripcion = "";
  let avisoCaja = null;

  if (modo === "prueba_3_dias") {
    icono = <Sparkles size={26} color="#0f766e" />;
    iconoBg = "rgba(15, 118, 110, 0.12)";
    titulo = t("¡Tienes 3 días de prueba gratis disponibles!", idioma) || "¡Tienes 3 días de prueba gratis disponibles!";
    descripcion = `${t("Puedes comenzar hoy sin costo con tu período de prueba de 3 días al seleccionar el Plan", idioma) || "Puedes comenzar hoy sin costo con tu período de prueba de 3 días al seleccionar el Plan"} ${planNombre} (${planPrecio}).`;
    avisoCaja = {
      bg: "#fffbeb",
      border: "#fde68a",
      color: "#92400e",
      icono: <AlertTriangle size={16} color="#d97706" style={{ flexShrink: 0, marginTop: 2 }} />,
      texto: `${t("Condición importante:", idioma) || "Condición importante:"} ${t("Al cumplirse los 3 días de prueba (a partir del 4° día), se debitará automáticamente", idioma) || "Al cumplirse los 3 días de prueba (a partir del 4° día), se debitará automáticamente"} ${planPrecio} ${t("a la tarjeta o método de pago asociado en", idioma) || "a la tarjeta o método de pago asociado en"} ${nombreTienda}, ${t("a menos que canceles antes desde tu cuenta de la tienda.", idioma) || "a menos que canceles antes desde tu cuenta de la tienda."}`
    };
  } else if (modo === "cambiar_mensual_a_anual") {
    icono = <RefreshCw size={25} color="#0369a1" />;
    iconoBg = "rgba(3, 105, 161, 0.12)";
    titulo = t("Ya cuentas con una suscripción Mensual activa", idioma) || "Ya cuentas con una suscripción Mensual activa";
    descripcion = `${t("Actualmente tienes el Plan Mensual activo. ¿Deseas cambiar al Plan Anual", idioma) || "Actualmente tienes el Plan Mensual activo. ¿Deseas cambiar al Plan Anual"} (${planPrecio})?`;
    avisoCaja = {
      bg: "#f0f9ff",
      border: "#bae6fd",
      color: "#0c4a6e",
      icono: <ShieldCheck size={16} color="#0284c7" style={{ flexShrink: 0, marginTop: 2 }} />,
      texto: `${t("Al confirmar el cambio, se cancelará tu suscripción mensual y se procederá a activar el Plan Anual en", idioma) || "Al confirmar el cambio, se cancelará tu suscripción mensual y se procederá a activar el Plan Anual en"} ${nombreTienda}.`
    };
  } else if (modo === "mensual_ya_activo") {
    icono = <ShieldCheck size={26} color="#15803d" />;
    iconoBg = "rgba(21, 128, 61, 0.12)";
    titulo = t("Ya cuentas con una suscripción Mensual activa", idioma) || "Ya cuentas con una suscripción Mensual activa";
    descripcion = t("Tu suscripción Mensual ya está vigente en tu cuenta. Puedes cambiar al Plan Anual o gestionar tu suscripción directamente en la tienda.", idioma) || "Tu suscripción Mensual ya está vigente en tu cuenta.";
  } else if (modo === "anual_bloqueado") {
    icono = <Lock size={25} color="#b91c1c" />;
    iconoBg = "rgba(185, 28, 28, 0.12)";
    titulo = t("Ya cuentas con una suscripción Anual activa", idioma) || "Ya cuentas con una suscripción Anual activa";
    descripcion = t("Tu Plan Anual ya está activo con acceso total a toda la app. No es posible adquirir otro plan ni cambiar tu suscripción desde aquí.", idioma) || "Tu Plan Anual ya está activo con acceso total a toda la app.";
    avisoCaja = {
      bg: "#fef2f2",
      border: "#fecaca",
      color: "#991b1b",
      icono: <AlertTriangle size={16} color="#dc2626" style={{ flexShrink: 0, marginTop: 2 }} />,
      texto: `${t("Si deseas cancelar tu suscripción anual, únicamente puedes solicitar la cancelación directamente desde", idioma) || "Si deseas cancelar tu suscripción anual, únicamente puedes solicitar la cancelación directamente desde"} ${nombreTienda}.`
    };
  }

  const node = (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100000,
        background: "rgba(15, 23, 42, 0.72)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px"
      }}
      onClick={() => onClose && onClose()}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: 24,
          maxWidth: 380,
          width: "100%",
          padding: "22px 20px 20px",
          boxShadow: "0 24px 48px rgba(0,0,0,0.3)",
          position: "relative",
          textAlign: "center",
          boxSizing: "border-box"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Cerrar", idioma)}
            style={{
              position: "absolute",
              top: 14,
              right: 14,
              width: 30,
              height: 30,
              borderRadius: "50%",
              background: "#f1f5f9",
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#64748b",
              cursor: "pointer"
            }}
          >
            <X size={16} />
          </button>
        )}

        <div style={{
          width: 56,
          height: 56,
          borderRadius: 18,
          background: iconoBg,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          margin: "0 auto 12px"
        }}>
          {icono}
        </div>

        <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 800, color: "#0f172a", lineHeight: 1.25 }}>
          {titulo}
        </h3>

        <p style={{ margin: "0 0 14px", fontSize: 13, color: "#475569", lineHeight: 1.48 }}>
          {descripcion}
        </p>

        {avisoCaja && (
          <div style={{
            background: avisoCaja.bg,
            border: `1px solid ${avisoCaja.border}`,
            borderRadius: 14,
            padding: "11px 12px",
            marginBottom: 16,
            display: "flex",
            alignItems: "flex-start",
            gap: 9,
            textAlign: "left"
          }}>
            {avisoCaja.icono}
            <span style={{ fontSize: 12, color: avisoCaja.color, lineHeight: 1.45, fontWeight: 600 }}>
              {avisoCaja.texto}
            </span>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
          {modo === "prueba_3_dias" && onConfirmar && (
            <button
              type="button"
              onClick={onConfirmar}
              style={{
                width: "100%",
                background: esApple ? "#000000" : "#01875f",
                color: "#ffffff",
                border: "none",
                borderRadius: 14,
                padding: "13px 16px",
                fontSize: 13.5,
                fontWeight: 800,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 7
              }}
            >
              <span>{t("Usar mis 3 días gratis y continuar", idioma) || "Usar mis 3 días gratis y continuar"}</span>
              <ArrowRight size={15} />
            </button>
          )}

          {modo === "cambiar_mensual_a_anual" && onConfirmar && (
            <button
              type="button"
              onClick={onConfirmar}
              style={{
                width: "100%",
                background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
                color: "#ffffff",
                border: "none",
                borderRadius: 14,
                padding: "13px 16px",
                fontSize: 13.5,
                fontWeight: 800,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 7
              }}
            >
              <span>{t("Cambiar al Plan Anual (cancelar mensual)", idioma) || "Cambiar al Plan Anual (cancelar mensual)"}</span>
              <ArrowRight size={15} />
            </button>
          )}

          {modo === "mensual_ya_activo" && onCambiarAAnual && (
            <button
              type="button"
              onClick={onCambiarAAnual}
              style={{
                width: "100%",
                background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
                color: "#ffffff",
                border: "none",
                borderRadius: 14,
                padding: "13px 16px",
                fontSize: 13.5,
                fontWeight: 800,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 7
              }}
            >
              <span>{t("Cambiar al Plan Anual", idioma) || "Cambiar al Plan Anual"}</span>
              <ArrowRight size={15} />
            </button>
          )}

          {(modo === "anual_bloqueado" || modo === "cambiar_mensual_a_anual" || modo === "mensual_ya_activo") && (
            <button
              type="button"
              onClick={abrirGestionTienda}
              style={{
                width: "100%",
                background: modo === "anual_bloqueado" ? "#1e293b" : "#f8fafc",
                color: modo === "anual_bloqueado" ? "#ffffff" : "#334155",
                border: modo === "anual_bloqueado" ? "none" : "1.5px solid #cbd5e1",
                borderRadius: 14,
                padding: "12px 16px",
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 7
              }}
            >
              <ExternalLink size={14} />
              <span>
                {modo === "anual_bloqueado"
                  ? `${t("Solicitar cancelación en", idioma) || "Solicitar cancelación en"} ${nombreTienda}`
                  : `${t("Gestionar / Cancelar en", idioma) || "Gestionar / Cancelar en"} ${nombreTienda}`}
              </span>
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              style={{
                width: "100%",
                background: "transparent",
                border: "none",
                color: "#64748b",
                fontSize: 13,
                fontWeight: 700,
                padding: "8px 0 2px",
                cursor: "pointer"
              }}
            >
              {t("Volver", idioma)}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(node, document.body);
}
