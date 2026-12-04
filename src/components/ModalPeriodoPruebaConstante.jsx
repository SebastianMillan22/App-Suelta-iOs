import React, { useMemo, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { Sparkles, Clock, ShieldCheck, CheckCircle2, Lock, ArrowRight, X, Heart, Star } from "lucide-react";
import { t } from "../data/translations.js";
import { esPlataformaIos } from "../utils/googlePlayBilling.js";

const FONT_DISPLAY = "'Cinzel Decorative', Georgia, serif";
const FONT_BODY = "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";

/**
 * ModalPeriodoPruebaConstante
 * 
 * Mensaje modal constante y seguro para el período de prueba de 7 días.
 * Informa a los usuarios que no tienen suscripción activa:
 * - Día 1 a Día 6 de 7 (días restantes)
 * - Día 7 de 7 (último día de prueba)
 * - Cumplidos los 7 días (prueba concluida / bloqueante)
 * 
 * Diseñado con soporte de gesto deslizante hacia abajo (swipe/pull to dismiss)
 * para evitar que se congele sobre la pantalla.
 */
export function ModalPeriodoPruebaConstante({
  isOpen,
  onClose,
  onAdquirirSuscripcion,
  diaPruebaActual = 1,
  diasRestantesPrueba = 6,
  pruebaExpirada = false,
  tiempoTranscurrido = 0,
  onRestaurarCompras = null,
  idioma = "es"
}) {
  const DIAS_TOTALES = 7;
  const diaSeguro = Math.max(1, Math.min(DIAS_TOTALES, Number(diaPruebaActual) || 1));
  const diasRestantesCalc = Math.max(0, Math.min(DIAS_TOTALES, Number(diasRestantesPrueba) || (DIAS_TOTALES - diaSeguro)));
  const [dragY, setDragY] = useState(0);
  const touchStartYRef = useRef(null);
  const isDraggingRef = useRef(false);

  if (!isOpen) return null;

  // Determinar los datos específicos de cada día del período de prueba de 7 días
  const config = useMemo(() => {
    if (pruebaExpirada) {
      return {
        badgeTexto: t("7 DÍAS CUMPLIDOS · PRUEBA FINALIZADA", idioma),
        badgeBg: "rgba(239, 68, 68, 0.12)",
        badgeColor: "#991b1b",
        badgeBorder: "rgba(239, 68, 68, 0.28)",
        iconoPrincipal: "lock",
        iconoColor: "#dc2626",
        iconoBg: "rgba(239, 68, 68, 0.1)",
        titulo: t("Has cumplido tus 7 días de prueba", idioma),
        subtitulo: t("Tu período de acceso Premium gratuito ha finalizado", idioma),
        mensaje: t(
          "Completaste tus 7 días de prueba de acceso Premium. Para seguir disfrutando de todas las herramientas de bienestar, el reto de 21 días, tus constelaciones familiares y el diario emocional guiado, pasa a adquirir tu suscripción ahora.",
          idioma
        ),
        avisoDestacado: t("Tu progreso y reflexiones están guardados de forma segura. Desbloquéalos adquiriendo tu suscripción.", idioma),
        btnTexto: t("Adquirir suscripción Premium", idioma),
        btnBg: "linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)",
        permiteCerrar: false,
        textoCerrar: "",
        progresoPorcentaje: 100
      };
    }

    if (diaSeguro >= DIAS_TOTALES) {
      return {
        badgeTexto: t("DÍA 7 DE 7 · ¡ÚLTIMO DÍA DE PRUEBA!", idioma),
        badgeBg: "rgba(245, 158, 11, 0.14)",
        badgeColor: "#b45309",
        badgeBorder: "rgba(245, 158, 11, 0.3)",
        iconoPrincipal: "clock",
        iconoColor: "#d97706",
        iconoBg: "rgba(245, 158, 11, 0.12)",
        titulo: t("¡Hoy es tu último día de prueba!", idioma),
        subtitulo: t("Día 7 de 7 de acceso Premium gratuito", idioma),
        mensaje: t(
          "Hoy culmina tu período de prueba de 7 días. Estás viviendo tus últimas horas de acceso libre a todo el ecosistema de Suelta & Sana. Pasa a adquirir una suscripción hoy mismo para no perder tu ritmo ni el acceso a tus herramientas de sanación.",
          idioma
        ),
        avisoDestacado: t("Asegura tu continuidad: adquiere tu suscripción hoy y mantén todas tus herramientas activas.", idioma),
        btnTexto: t("Adquirir suscripción Premium ahora", idioma),
        btnBg: "linear-gradient(135deg, #d97706 0%, #b45309 100%)",
        permiteCerrar: true,
        textoCerrar: t("Aprovechar mis últimas horas de prueba", idioma),
        progresoPorcentaje: 95
      };
    }

    if (diaSeguro >= 2) {
      const restantes = Math.max(1, diasRestantesCalc);
      return {
        badgeTexto: `${t("DÍA", idioma) || "DÍA"} ${diaSeguro} ${t("DE", idioma) || "DE"} ${DIAS_TOTALES} · ${t("ACCESO PREMIUM", idioma) || "ACCESO PREMIUM"}`,
        badgeBg: "rgba(111, 168, 146, 0.16)",
        badgeColor: "#15803d",
        badgeBorder: "rgba(111, 168, 146, 0.32)",
        iconoPrincipal: "leaf",
        iconoColor: "#16a34a",
        iconoBg: "rgba(22, 163, 74, 0.12)",
        titulo: `${t("Estás en tu día", idioma) || "Estás en tu día"} ${diaSeguro} ${t("de prueba", idioma) || "de prueba"}`,
        subtitulo: `${t("Día", idioma) || "Día"} ${diaSeguro} de ${DIAS_TOTALES} · ${restantes === 1 ? t("Te queda 1 día restante de prueba", idioma) : `${t("Te quedan", idioma) || "Te quedan"} ${restantes} ${t("días restantes de prueba", idioma) || "días restantes de prueba"}`}`,
        mensaje: t(
          "Estás disfrutando de tu prueba gratuita de 7 días con acceso Premium completo. Tu proceso de introspección y bienestar ya ha comenzado: pasa a adquirir una suscripción cuando quieras para garantizar tu acompañamiento continuo sin interrupciones.",
          idioma
        ),
        avisoDestacado: restantes === 1
          ? t("Te queda 1 día de prueba. Da el siguiente paso y asegura tu suscripción para no perder tu avance.", idioma)
          : `${t("Te quedan", idioma) || "Te quedan"} ${restantes} ${t("días de prueba. Adquiere tu suscripción cuando lo desees para no perder tu avance.", idioma) || "días de prueba. Adquiere tu suscripción cuando lo desees para no perder tu avance."}`,
        btnTexto: t("Adquirir suscripción Premium", idioma),
        btnBg: "linear-gradient(135deg, #15803d 0%, #166534 100%)",
        permiteCerrar: true,
        textoCerrar: `${t("Continuar con mi Día", idioma) || "Continuar con mi Día"} ${diaSeguro} ${t("de prueba", idioma) || "de prueba"}`,
        progresoPorcentaje: Math.round((diaSeguro / DIAS_TOTALES) * 100)
      };
    }

    // Día 1 por defecto
    return {
      badgeTexto: t("DÍA 1 DE 7 · ACCESO PREMIUM", idioma),
      badgeBg: "rgba(138, 107, 184, 0.14)",
      badgeColor: "#6b21a8",
      badgeBorder: "rgba(138, 107, 184, 0.28)",
      iconoPrincipal: "sparkles",
      iconoColor: "#7c3aed",
      iconoBg: "rgba(124, 58, 237, 0.12)",
      titulo: t("Bienvenido a tu prueba de 7 días", idioma),
      subtitulo: t("Día 1 de 7 · Disfruta 7 días completos de acceso gratuito", idioma),
      mensaje: t(
        "Hoy inicias tu período de prueba de 7 días con acceso total a todas las herramientas terapéuticas, constelaciones y análisis emocionales. Pasa a adquirir tu suscripción cuando quieras para asegurar tu camino de transformación personal continuo.",
        idioma
      ),
      avisoDestacado: t("Disfruta tus 7 días de prueba gratuita y adquiere tu suscripción para no preocuparte por el vencimiento.", idioma),
      btnTexto: t("Adquirir suscripción Premium", idioma),
      btnBg: "linear-gradient(135deg, #6b21a8 0%, #7c3aed 100%)",
      permiteCerrar: true,
      textoCerrar: t("Continuar con mi Día 1 de prueba", idioma),
      progresoPorcentaje: 15
    };
  }, [diaSeguro, diasRestantesCalc, pruebaExpirada, idioma]);

  const handleTouchStart = (e) => {
    if (!config.permiteCerrar) return;
    const scrollTarget = e.currentTarget;
    if (scrollTarget && scrollTarget.scrollTop > 5) return;
    touchStartYRef.current = e.touches[0].clientY;
    isDraggingRef.current = true;
  };

  const handleTouchMove = (e) => {
    if (!isDraggingRef.current || touchStartYRef.current === null) return;
    const currentY = e.touches[0].clientY;
    const deltaY = currentY - touchStartYRef.current;
    if (deltaY > 0) {
      setDragY(deltaY);
    } else {
      setDragY(0);
    }
  };

  const handleTouchEnd = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (dragY > 75 && config.permiteCerrar && onClose) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
    touchStartYRef.current = null;
  };

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      data-modal-scrollable="true"
      className="modal-scrollable"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        background: "rgba(15, 23, 42, 0.72)",
        backdropFilter: "blur(7px)",
        WebkitBackdropFilter: "blur(7px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px 14px calc(env(safe-area-inset-bottom, 0px) + 16px)",
        overflowY: "auto",
        overscrollBehavior: "contain",
        touchAction: "pan-y"
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && config.permiteCerrar && onClose) {
          onClose();
        }
      }}
    >
      <div
        data-modal-scrollable="true"
        className="modal-scrollable"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          background: "#ffffff",
          borderRadius: 26,
          maxWidth: 390,
          width: "100%",
          maxHeight: "min(88vh, 660px)",
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
          padding: "18px 22px 22px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(0, 0, 0, 0.05)",
          position: "relative",
          animation: dragY === 0 ? "ss-fade-scale 0.28s cubic-bezier(0.16, 1, 0.3, 1) both" : "none",
          transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
          transition: dragY > 0 ? "none" : "transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)",
          display: "flex",
          flexDirection: "column",
          textAlign: "center",
          fontFamily: FONT_BODY,
          color: "#1e293b",
          boxSizing: "border-box"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Manija táctil para deslizar hacia abajo y cerrar */}
        {config.permiteCerrar && (
          <div
            style={{
              width: 38,
              height: 4.5,
              borderRadius: 99,
              background: "#cbd5e1",
              margin: "-4px auto 12px",
              cursor: "grab",
              flexShrink: 0
            }}
          />
        )}
        {/* Botón Cerrar (Solo si la prueba está activa) */}
        {config.permiteCerrar && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Cerrar", idioma)}
            style={{
              position: "absolute",
              top: 14,
              right: 14,
              width: 32,
              height: 32,
              borderRadius: "50%",
              background: "rgba(100, 116, 139, 0.08)",
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#64748b",
              cursor: "pointer",
              transition: "background 0.2s"
            }}
          >
            <X size={17} strokeWidth={2.4} />
          </button>
        )}

        {/* Badge superior indicando estado exacto */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              background: config.badgeBg,
              color: config.badgeColor,
              border: `1px solid ${config.badgeBorder}`,
              borderRadius: 999,
              padding: "5px 13px",
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: "0.04em",
              textTransform: "uppercase"
            }}
          >
            {pruebaExpirada ? (
              <Lock size={12} strokeWidth={2.6} />
            ) : diaSeguro >= DIAS_TOTALES ? (
              <Clock size={12} strokeWidth={2.6} />
            ) : (
              <Sparkles size={12} strokeWidth={2.6} />
            )}
            <span>{config.badgeTexto}</span>
          </div>
        </div>

        {/* Ícono central destacado */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
          <div
            style={{
              width: 62,
              height: 62,
              borderRadius: 22,
              background: config.iconoBg,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: config.iconoColor,
              boxShadow: "0 8px 16px -4px rgba(0,0,0,0.06)"
            }}
          >
            {pruebaExpirada ? (
              <Lock size={30} strokeWidth={2.3} />
            ) : diaSeguro >= DIAS_TOTALES ? (
              <Clock size={32} strokeWidth={2.3} />
            ) : diaSeguro >= 2 ? (
              <CheckCircle2 size={32} strokeWidth={2.3} />
            ) : (
              <Sparkles size={32} strokeWidth={2.3} />
            )}
          </div>
        </div>

        {/* Título y subtítulo */}
        <h3
          style={{
            margin: "0 0 6px",
            fontSize: 20,
            fontWeight: 800,
            color: "#0f172a",
            fontFamily: FONT_DISPLAY,
            lineHeight: 1.25
          }}
        >
          {config.titulo}
        </h3>
        <p
          style={{
            margin: "0 0 16px",
            fontSize: 12.5,
            fontWeight: 600,
            color: "#64748b"
          }}
        >
          {config.subtitulo}
        </p>

        {/* Línea de Progreso Visual de 7 Días */}
        <div
          style={{
            background: "#f8fafc",
            borderRadius: 14,
            padding: "12px 14px 10px",
            marginBottom: 16,
            border: "1px solid #e2e8f0"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#475569" }}>
              {t("Progreso de tu período de prueba (7 días)", idioma)}
            </span>
            <span style={{ fontSize: 11, fontWeight: 800, color: config.iconoColor }}>
              {pruebaExpirada ? t("Cumplido", idioma) : `${diaSeguro}/${DIAS_TOTALES}`}
            </span>
          </div>

          {/* 7 Steps visuales */}
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            {[1, 2, 3, 4, 5, 6, 7].map((d) => {
              const activo = diaSeguro >= d;
              const colorBar = activo
                ? (pruebaExpirada ? "#ef4444" : d === DIAS_TOTALES ? "#f59e0b" : "#10b981")
                : "#cbd5e1";
              return (
                <div key={d} style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4, alignItems: "center" }}>
                  <div
                    style={{
                      width: "100%",
                      height: 6,
                      borderRadius: 99,
                      background: colorBar,
                      transition: "background 0.3s"
                    }}
                  />
                  <span style={{ fontSize: 9, fontWeight: 700, color: activo ? "#0f172a" : "#94a3b8" }}>
                    D{d}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mensaje descriptivo con viñeta destacada */}
        <p
          style={{
            margin: "0 0 14px",
            fontSize: 13,
            lineHeight: 1.5,
            color: "#334155"
          }}
        >
          {config.mensaje}
        </p>

        {/* Caja de aviso o llamada a la acción */}
        <div
          style={{
            background: pruebaExpirada ? "rgba(239, 68, 68, 0.08)" : "rgba(248, 250, 252, 0.9)",
            border: `1px solid ${pruebaExpirada ? "rgba(239, 68, 68, 0.22)" : "#e2e8f0"}`,
            borderRadius: 12,
            padding: "10px 12px",
            marginBottom: 18,
            display: "flex",
            alignItems: "center",
            gap: 10,
            textAlign: "left"
          }}
        >
          <span style={{ fontSize: 18 }}>{pruebaExpirada ? "🔒" : diaSeguro >= DIAS_TOTALES ? "⚡" : "✨"}</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: pruebaExpirada ? "#991b1b" : "#475569", lineHeight: 1.4 }}>
            {config.avisoDestacado}
          </span>
        </div>

        {/* Beneficios clave incluidos */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 20, textAlign: "left" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, color: "#475569" }}>
            <CheckCircle2 size={14} color="#16a34a" strokeWidth={2.5} />
            <span>{t("Reto guiado de 21 días de sanación y desapego", idioma)}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, color: "#475569" }}>
            <CheckCircle2 size={14} color="#16a34a" strokeWidth={2.5} />
            <span>{t("Constelaciones familiares y lectura transgeneracional", idioma)}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, color: "#475569" }}>
            <CheckCircle2 size={14} color="#16a34a" strokeWidth={2.5} />
            <span>{t("Diario emocional con análisis somático y frecuencias", idioma)}</span>
          </div>
        </div>

        {/* Botón Principal: Adquirir Suscripción */}
        <button
          type="button"
          onClick={() => {
            if (onAdquirirSuscripcion) {
              onAdquirirSuscripcion();
            }
          }}
          className="ss-btn"
          style={{
            width: "100%",
            background: config.btnBg,
            color: "#ffffff",
            border: "none",
            borderRadius: 14,
            padding: "13px 18px",
            fontSize: 14,
            fontWeight: 800,
            cursor: "pointer",
            boxShadow: "0 10px 20px -6px rgba(0,0,0,0.25)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            transition: "transform 0.15s, box-shadow 0.15s"
          }}
        >
          <Sparkles size={16} />
          <span>{config.btnTexto}</span>
          <ArrowRight size={15} />
        </button>

        {/* Botón Secundario: permite al usuario continuar sin suscripción */}
        {config.permiteCerrar && onClose && (
          <button
            type="button"
            onClick={onClose}
            style={{
              width: "100%",
              background: "transparent",
              border: "none",
              color: "#475569",
              fontSize: 13,
              fontWeight: 700,
              padding: "10px 0 4px",
              marginTop: 6,
              cursor: "pointer",
              transition: "color 0.2s"
            }}
          >
            {config.textoCerrar}
          </button>
        )}

        {/* Enlace para restaurar compras */}
        {onRestaurarCompras && (
          <button
            type="button"
            onClick={onRestaurarCompras}
            style={{
              width: "100%",
              background: "transparent",
              border: "none",
              color: "#94a3b8",
              fontSize: 11.5,
              fontWeight: 600,
              padding: "6px 0 2px",
              marginTop: 2,
              cursor: "pointer",
              textDecoration: "underline"
            }}
          >
            {esPlataformaIos()
              ? (t("¿Ya te suscribiste en App Store? Restaurar compras", idioma) || "¿Ya te suscribiste en App Store? Restaurar compras")
              : t("¿Ya compraste tu suscripción en Google Play? Restaurar compras", idioma)}
          </button>
        )}

        {/* Indicador de seguridad nativa oficial */}
        <div
          style={{
            marginTop: 14,
            paddingTop: 10,
            borderTop: "1px solid #f1f5f9",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            fontSize: 11,
            color: "#94a3b8"
          }}
        >
          <ShieldCheck size={13} color="#64748b" />
          <span>
            {esPlataformaIos()
              ? (t("Apple In-App Purchase oficial · Sin cargos automáticos sorpresa", idioma) || "Apple In-App Purchase oficial · Sin cargos automáticos sorpresa")
              : t("Google Play Billing oficial · Sin cargos automáticos sorpresa", idioma)}
          </span>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : null;
}
