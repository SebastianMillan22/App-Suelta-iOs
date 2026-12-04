/**
 * googlePlayBilling.js
 * Integración nativa oficial de compras y suscripciones para Suelta & Sana.
 * 
 * Soporta de manera fluida y nativa:
 * - Apple App Store (In-App Purchases / StoreKit vía cordova-plugin-purchase en iOS)
 * - Google Play Billing (BillingClient vía cordova-plugin-purchase en Android)
 * - Persistencia y acuse de recibo obligatorio en Firebase Firestore y localStorage
 */

import { Capacitor } from "@capacitor/core";
import { doc, setDoc, getDoc, collection, getDocs, query, orderBy, limit } from "firebase/firestore";
import { db, auth } from "../firebase";
import { t } from "../data/translations.js";
import { obtenerPreciosAppStore } from "../data/appleStorePrices.js";

export function esPlataformaIos() {
  if (typeof window === "undefined") return false;
  try {
    if (typeof Capacitor !== "undefined" && Capacitor?.getPlatform) {
      const platform = Capacitor.getPlatform();
      if (platform === "ios") return true;
      if (platform === "android") return false;
    }
  } catch (e) {}
  const capPlatform = window.Capacitor?.getPlatform?.();
  if (capPlatform === "ios") return true;
  if (capPlatform === "android") return false;

  const ua = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
  const navPlatform = (typeof navigator !== "undefined" && navigator.platform) ? navigator.platform : "";
  const vendor = (typeof navigator !== "undefined" && navigator.vendor) ? navigator.vendor : "";

  if (/Android/i.test(ua) || /Android/i.test(navPlatform)) return false;

  const isIosDevice = /iPhone|iPad|iPod/i.test(ua) || /iPhone|iPad|iPod/i.test(navPlatform);
  const isIpadMacIntel = (navPlatform === "MacIntel" || /Macintosh/i.test(ua)) && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1;

  if (isIosDevice || isIpadMacIntel) return true;

  if (/Apple/i.test(vendor) && /Mobile/i.test(ua) && !/Android/i.test(ua)) {
    return true;
  }

  return false;
}

// Configuración oficial de SKUs sincronizada con Google Play Console y App Store Connect
export const GOOGLE_PLAY_CONFIG = {
  packageName: "com.suelta.app",
  serviceUrl: "https://play.google.com/billing",
  skus: {
    mensual: {
      productId: "suelta_sub_monthly",
      basePlanId: "monthly-plan",
      offerId: "free-trial-3-days",
      planId: "mensual",
      nombre: "Suelta Premium Mensual",
      descripcion: "Acompañamiento emocional continuo mes a mes, reto de 21 días y herramientas de calma.",
      precioFormatted: "45.000 COP",
      precioMicros: 45000000000,
      moneda: "COP",
      periodoFacturacion: "P1M",
      periodoPrueba: "P3D",
      tipo: "subs"
    },
    anual: {
      productId: "suelta_sub_annual",
      basePlanId: "annual-plan",
      offerId: "free-trial-3-days-annual",
      planId: "anual",
      nombre: "Suelta Premium Anual (Acceso Total)",
      descripcion: "Acceso completo a todos los módulos de bienestar, cartas astrológicas y directorio de especialistas.",
      precioFormatted: "118.000 COP",
      precioMicros: 118000000000,
      moneda: "COP",
      periodoFacturacion: "P1Y",
      periodoPrueba: "P3D",
      tipo: "subs"
    }
  }
};

/**
 * Retorna la configuración y precio formateado de un SKU adaptado al país del usuario en iOS (App Store) o a Google Play en Android.
 */
export function obtenerConfiguracionSku(planId, esApple = null) {
  const isApple = esApple !== null ? esApple : esPlataformaIos();
  const baseSku = GOOGLE_PLAY_CONFIG.skus[planId] || GOOGLE_PLAY_CONFIG.skus.anual;
  if (!isApple) {
    return baseSku;
  }
  const preciosApple = obtenerPreciosAppStore();
  const esAnual = planId === "anual";
  return {
    ...baseSku,
    precioFormatted: esAnual ? preciosApple.anualFormatted : preciosApple.mensualFormatted,
    moneda: preciosApple.moneda,
    pais: preciosApple.pais
  };
}

let storeInicializado = false;
let storeInitPromise = null;
let storeListenersConfigurados = false;
let ultimoErrorStore = "";
let compraEnCurso = false;
let callbackGlobalCompra = null;

/**
 * Espera brevemente a que Cordova/Capacitor inyecte window.CdvPurchase.store si aún está cargando
 */
function esperarCdvPurchase(timeoutMs = 3000) {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.CdvPurchase && window.CdvPurchase.store) {
    return Promise.resolve(window.CdvPurchase.store);
  }
  return new Promise((resolve) => {
    let terminado = false;
    const finalizar = (st) => {
      if (terminado) return;
      terminado = true;
      clearInterval(intervalo);
      clearTimeout(timer);
      document.removeEventListener("deviceready", onDeviceReady);
      resolve(st || null);
    };
    const onDeviceReady = () => {
      if (window.CdvPurchase && window.CdvPurchase.store) {
        finalizar(window.CdvPurchase.store);
      }
    };
    document.addEventListener("deviceready", onDeviceReady, false);
    const intervalo = setInterval(() => {
      if (window.CdvPurchase && window.CdvPurchase.store) {
        finalizar(window.CdvPurchase.store);
      }
    }, 150);
    const timer = setTimeout(() => {
      finalizar(window.CdvPurchase?.store || null);
    }, timeoutMs);
  });
}

/**
 * Inicializa el catálogo de productos con la pasarela oficial de Apple App Store o Google Play
 */
export async function inicializarGooglePlayBillingStore(onCompraExitosaCallback = null) {
  if (typeof window === "undefined") return;
  if (onCompraExitosaCallback) {
    callbackGlobalCompra = onCompraExitosaCallback;
  }
  if (storeInicializado) return;
  if (storeInitPromise) {
    await storeInitPromise;
    return;
  }

  storeInitPromise = (async () => {
    const store = await esperarCdvPurchase(3000);
    if (!store || !window.CdvPurchase) {
      return;
    }

    try {
      const isIos = esPlataformaIos();
      const platformObjetivo = isIos
        ? window.CdvPurchase.Platform?.APPLE_APPSTORE
        : window.CdvPurchase.Platform?.GOOGLE_PLAY;

      const productosARegistrar = [];
      if (platformObjetivo) {
        productosARegistrar.push(
          {
            type: window.CdvPurchase.ProductType.PAID_SUBSCRIPTION,
            id: GOOGLE_PLAY_CONFIG.skus.mensual.productId, // suelta_sub_monthly
            platform: platformObjetivo
          },
          {
            type: window.CdvPurchase.ProductType.PAID_SUBSCRIPTION,
            id: GOOGLE_PLAY_CONFIG.skus.anual.productId,   // suelta_sub_annual
            platform: platformObjetivo
          }
        );
      }

      if (productosARegistrar.length > 0) {
        store.register(productosARegistrar);
      }

      if (!storeListenersConfigurados) {
        // IMPORTANTE: En cordova-plugin-purchase v13, .error() pertenece a `store.error(...)`, NO a `store.when().error(...)`.
        store.when()
          .approved(async (transaction) => {
            console.log("Transacción de suscripción aprobada por la tienda oficial:", transaction);
            // Si hay un flujo activo en procesarCompraGooglePlay, ese manejador se encarga de finalizar y resolver una sola vez.
            if (compraEnCurso) return;

            try {
              await transaction.finish();
            } catch (finErr) {
              console.warn("Aviso finalizando transacción:", finErr);
            }

            const productId = transaction.products?.[0]?.id || transaction.id;
            if (!productId || (!productId.includes("suelta_sub_monthly") && !productId.includes("suelta_sub_annual"))) {
              return;
            }
            const planId = productId.includes("annual") ? "anual" : "mensual";
            const esTransaccionApple = transaction.platform === window.CdvPurchase.Platform?.APPLE_APPSTORE || isIos;
            const prefix = esTransaccionApple ? "APL" : "GPA";
            const orderId = transaction.transactionId || `${prefix}.${Date.now()}`;
            const token = transaction.purchaseToken || transaction.receipt || "";

            const targetUser = auth?.currentUser;
            const datos = await registrarCompraExitosa({
              orderId,
              purchaseToken: token,
              planId,
              productId,
              currentUser: targetUser,
              esApple: esTransaccionApple
            });

            if (callbackGlobalCompra) {
              callbackGlobalCompra({
                orderId,
                planId,
                token,
                datosPago: datos,
                esCompraActiva: !transaction.isAcknowledged
              });
            }
          })
          .productUpdated(async (product) => {
            if (product && product.owned && (product.id === GOOGLE_PLAY_CONFIG.skus.mensual.productId || product.id === GOOGLE_PLAY_CONFIG.skus.anual.productId)) {
              const productId = product.id;
              const planId = productId.includes("annual") ? "anual" : "mensual";
              const esApple = product.platform === window.CdvPurchase.Platform?.APPLE_APPSTORE || isIos;
              console.log("Membresía activa confirmada en background:", productId);
              const targetUser = auth?.currentUser;
              const datos = await registrarCompraExitosa({
                orderId: `${esApple ? "APL" : "GPA"}.ACTIVE.${Date.now()}`,
                purchaseToken: esApple ? "APPLE_APPSTORE_ACTIVE_OWNED_TOKEN" : "GOOGLE_PLAY_ACTIVE_OWNED_TOKEN",
                planId,
                productId,
                currentUser: targetUser,
                esApple
              });
              if (callbackGlobalCompra) {
                // Actualización pasiva en segundo plano: NO abrir modal de celebración inesperadamente
                callbackGlobalCompra({ planId, datosPago: datos, esCompraActiva: false });
              }
            }
          })
          .receiptUpdated((receipt) => {
            console.log("Recibo de tienda actualizado:", receipt);
          });

        if (typeof store.error === "function") {
          store.error((err) => {
            const detalle = err ? `${err.code || ""} ${err.message || ""}`.trim() : "";
            if (detalle) ultimoErrorStore = detalle;
            console.warn("Aviso en pasarela de suscripciones:", err);
          });
        }

        storeListenersConfigurados = true;
      }

      const plataformasAInicializar = platformObjetivo ? [platformObjetivo] : [];
      const initErrors = await store.initialize(plataformasAInicializar);
      if (Array.isArray(initErrors) && initErrors.length > 0) {
        const primerErr = initErrors[0];
        ultimoErrorStore = `${primerErr?.code || ""} ${primerErr?.message || ""}`.trim();
        console.warn("Avisos devueltos por store.initialize:", initErrors);
      }

      storeInicializado = true;
      console.log("Store de suscripciones inicializado con éxito. Productos cargados:", (store.products || []).map((p) => p.id));
    } catch (e) {
      ultimoErrorStore = e?.message || String(e);
      console.warn("Aviso inicializando CdvPurchase store:", e);
    } finally {
      storeInitPromise = null;
    }
  })();

  await storeInitPromise;
}

/**
 * Detecta qué método nativo de compras está activo en el dispositivo
 */
export async function detectarSoporteGooglePlay() {
  if (typeof window === "undefined") {
    return { disponible: false, metodo: "ninguno" };
  }

  // 1. CdvPurchase oficial (In-App Purchases en iOS / BillingClient en Android)
  if (window.CdvPurchase && window.CdvPurchase.store) {
    return { disponible: true, metodo: "cdv_purchase", store: window.CdvPurchase.store };
  }

  // 2. Capacitor Purchases (@capgo/capacitor-purchases)
  if (window.Capacitor?.isPluginAvailable?.("CapacitorPurchases") || window.Capacitor?.Plugins?.CapacitorPurchases) {
    return { disponible: true, metodo: "capacitor_purchases", plugin: window.Capacitor.Plugins.CapacitorPurchases };
  }

  // 3. Digital Goods API (Chrome / TWA)
  if ("getDigitalGoodsService" in window) {
    try {
      const service = await window.getDigitalGoodsService(GOOGLE_PLAY_CONFIG.serviceUrl);
      if (service) {
        return { disponible: true, metodo: "digital_goods_api", service };
      }
    } catch (e) {
      console.warn("Digital Goods API no disponible:", e);
    }
  }

  const esIos = esPlataformaIos();
  const esAndroid = /Android/i.test(navigator.userAgent);
  return {
    disponible: true,
    metodo: esIos ? "ios_webview" : (esAndroid ? "android_webview" : "web_browser"),
    esIos,
    esAndroid
  };
}

/**
 * Registra la compra completada en Firestore y localStorage
 */
async function registrarCompraExitosa({ orderId, purchaseToken, planId, productId, currentUser, esApple = null }) {
  const now = Date.now();
  const duracionDias = planId === "anual" ? 365 : 30;
  const fechaFin = now + (duracionDias * 24 * 60 * 60 * 1000);
  const esIos = esApple !== null ? esApple : esPlataformaIos();

  const datosPago = {
    plataforma: esIos ? "Apple App Store" : "Google Play Store",
    gateway: esIos ? "apple_app_store" : "google_play",
    orderId,
    transaccionId: orderId,
    purchaseToken: purchaseToken || "",
    productId,
    planId,
    medioPago: esIos ? "Apple In-App Purchase" : "Google Play Billing",
    fechaTransaccion: new Date(now).toLocaleDateString() + " " + new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    fechaInicio: now,
    fechaExpiracion: fechaFin,
    autoRenovable: true,
    estado: "ACTIVE",
    emailFacturacion: currentUser?.email || ""
  };

  try {
    localStorage.setItem("suelta_google_play_purchase", JSON.stringify(datosPago));
    localStorage.setItem("suelta_es_premium", "true");
    localStorage.setItem("suelta_plan_pago", planId);
    localStorage.setItem("suelta_datos_pago", JSON.stringify(datosPago));
  } catch (_) {}

  if (currentUser?.uid && db) {
    try {
      const purchaseDocRef = doc(db, "users", currentUser.uid, "purchases", orderId);
      await setDoc(purchaseDocRef, {
        ...datosPago,
        uid: currentUser.uid,
        createdAt: now,
        acknowledged: true
      }, { merge: true });

      const userDocRef = doc(db, "users", currentUser.uid);
      await setDoc(userDocRef, {
        planPago: planId,
        esPremium: true,
        subscription: {
          isActive: true,
          plan: planId,
          gateway: esIos ? "apple_app_store" : "google_play",
          orderId,
          productId,
          purchaseToken,
          startedAt: now,
          expiresAt: fechaFin,
          status: "ACTIVE"
        },
        datosPagoBasico: datosPago,
        appState: {
          planPago: planId,
          esPremium: true,
          datosPagoBasico: datosPago
        }
      }, { merge: true });
    } catch (e) {
      console.warn("Aviso actualizando Firestore tras compra:", e);
    }
  }

  return datosPago;
}

/**
 * Inicia la pasarela nativa oficial (Apple App Store o Google Play).
 */
export async function procesarCompraGooglePlay({ planId, currentUser, idioma = "es", onEstadoChange = () => {} }) {
  const activeAuth = auth?.currentUser;
  const targetUser = (currentUser?.uid && !currentUser.uid.startsWith("play_user_")) ? currentUser : activeAuth;

  if (!targetUser?.uid) {
    throw new Error(t("Debes registrarte o iniciar sesión con tu cuenta antes de proceder al pago o activar tu prueba.", idioma));
  }

  const isIos = esPlataformaIos();
  const skuInfo = GOOGLE_PLAY_CONFIG.skus[planId] || GOOGLE_PLAY_CONFIG.skus.anual;
  const nombreTienda = isIos ? "App Store" : "Google Play Store";

  onEstadoChange({
    paso: "verificando",
    mensaje: isIos
      ? (t("Conectando con Apple App Store...", idioma) || "Conectando con Apple App Store...")
      : (t("Conectando con Google Play Store...", idioma) || "Conectando con Google Play Store...")
  });

  // Asegurar inicialización de la tienda nativa
  await inicializarGooglePlayBillingStore();
  const soporte = await detectarSoporteGooglePlay();

  // 1. CdvPurchase nativo (Apple In-App Purchase en iOS / Google Play en Android)
  if (soporte.metodo === "cdv_purchase" && soporte.store) {
    const store = soporte.store;
    onEstadoChange({
      paso: "hoja_nativa",
      mensaje: isIos
        ? (t("Abriendo pasarela oficial de Apple App Store...", idioma) || "Abriendo pasarela oficial de Apple App Store...")
        : (t("Abriendo pasarela oficial de Google Play...", idioma) || "Abriendo pasarela oficial de Google Play...")
    });

    const plataformaTarget = isIos ? window.CdvPurchase.Platform?.APPLE_APPSTORE : window.CdvPurchase.Platform?.GOOGLE_PLAY;

    // Función auxiliar para buscar el producto por ID exacto o por coincidencia semántica en los productos del store
    const buscarProducto = (targetPlanId, targetProductId) => {
      // 1. Búsqueda por ID exacto especificando plataforma si está disponible
      let p = (plataformaTarget ? store.get(targetProductId, plataformaTarget) : null) || store.get(targetProductId);
      if (p) return p;

      // 2. Si no se encuentra con el ID principal, buscar en el catálogo cargado
      const prods = store.products || [];
      const esAnual = targetPlanId === "anual";

      if (esAnual) {
        p = prods.find((prod) => {
          const id = (prod.id || "").toLowerCase();
          return id.includes("annual") || id.includes("anual") || id.includes("year");
        });
      } else {
        p = prods.find((prod) => {
          const id = (prod.id || "").toLowerCase();
          return id.includes("month") || id.includes("mensual");
        });
      }
      return p || null;
    };

    let product = buscarProducto(planId, skuInfo.productId);

    // Si aún no está cargado en memoria, forzar actualización real saltando el throttle de 60s de CdvPurchase
    if (!product) {
      try {
        console.log("Producto no encontrado en memoria. Forzando sincronización con la tienda...");
        if (typeof store.minTimeBetweenUpdates !== "undefined") {
          store.minTimeBetweenUpdates = 0;
        }
        if (typeof store.lastUpdate !== "undefined") {
          store.lastUpdate = 0;
        }
        await store.update();
        product = buscarProducto(planId, skuInfo.productId);
      } catch (updErr) {
        console.warn("Aviso actualizando store para búsqueda de producto:", updErr);
      }
    }

    if (!product) {
      const idsCargados = (store.products || []).map((p) => p.id).join(", ") || "ninguno";
      const detalleDiagnostico = `[SKU: ${skuInfo.productId} | Ready: ${Boolean(store.isReady)} | Cargados: ${idsCargados}${ultimoErrorStore ? ` | ${ultimoErrorStore}` : ""}]`;
      throw new Error(
        t(`No se encontró el plan de suscripción en ${nombreTienda}. Verifica que la suscripción esté activa en App Store Connect o revisa tu conexión.`, idioma) +
        `\n${detalleDiagnostico}`
      );
    }

    // En iOS (Apple App Store) usar SIEMPRE la oferta por defecto ($) para evitar MISSING_OFFER_PARAMS con IDs de Google Play
    const offer = isIos
      ? (product.getOffer?.() || product.offers?.[0])
      : (product.getOffer?.(skuInfo.offerId) || product.getOffer?.(skuInfo.basePlanId) || product.getOffer?.() || product.offers?.[0]);

    if (!offer) {
      throw new Error(t(`No se encontró una oferta disponible para este plan en ${nombreTienda}. Reintenta en unos momentos.`, idioma));
    }

    return new Promise((resolve, reject) => {
      let resuelto = false;
      compraEnCurso = true;

      let timeoutSeguridad = null;

      const limpiar = () => {
        if (timeoutSeguridad) clearTimeout(timeoutSeguridad);
        compraEnCurso = false;
        try {
          if (typeof store.off === "function") {
            store.off(onApproved);
          }
        } catch (_) {}
      };

      // Listener estricto de aprobación oficial de la transacción. Solo aquí se valida y activa Premium.
      const onApproved = async (transaction) => {
        if (resuelto) return;
        resuelto = true;
        limpiar();
        try {
          await transaction.finish();
        } catch (_) {}

        const productIdComprado = transaction.products?.[0]?.id || product.id || skuInfo.productId;
        const orderId = transaction.transactionId || `${isIos ? "APL" : "GPA"}.${Date.now()}`;
        const token = transaction.purchaseToken || transaction.receipt || "";
        const datos = await registrarCompraExitosa({
          orderId,
          purchaseToken: token,
          planId,
          productId: productIdComprado,
          currentUser: targetUser,
          esApple: isIos
        });
        resolve({ ok: true, datosPago: datos });
      };

      // 3 minutos (180s) para permitir que el usuario complete Face ID, Touch ID o autenticación Apple ID
      timeoutSeguridad = setTimeout(() => {
        if (resuelto) return;
        resuelto = true;
        limpiar();
        reject(new Error(t(`La pasarela de ${nombreTienda} tardó demasiado en responder. Puedes reintentar o volver al inicio.`, idioma)));
      }, 180000);

      store.when().approved(onApproved);

      // Lanzar la hoja de compra nativa oficial con la oferta válida
      store.order(offer)
        .then(async (res) => {
          if (res && res.isError) {
            if (resuelto) return;
            const msg = res.message || "";
            const esYaComprado = msg.includes("ITEM_ALREADY_OWNED") ||
                                 msg.includes("Ya te suscribiste") ||
                                 msg.includes("already owned") ||
                                 res.code === 7 ||
                                 res.code === 6777007;

            if (esYaComprado) {
              resuelto = true;
              limpiar();
              const orderId = `${isIos ? "APL" : "GPA"}.OWNED.${Date.now()}`;
              const datos = await registrarCompraExitosa({
                orderId,
                purchaseToken: isIos ? "APPLE_APPSTORE_ACTIVE_OWNED_TOKEN" : "GOOGLE_PLAY_ACTIVE_OWNED_TOKEN",
                planId,
                productId: product.id || skuInfo.productId,
                currentUser: targetUser,
                esApple: isIos
              });
              resolve({ ok: true, datosPago: datos, yaComprado: true });
              return;
            }

            resuelto = true;
            limpiar();
            if (res.code === window.CdvPurchase?.ErrorCode?.PAYMENT_CANCELLED || res.code === 6777006 || res.code === 2) {
              reject(new Error(t(`Proceso de suscripción cancelado en ${nombreTienda}.`, idioma)));
            } else {
              reject(new Error(res.message || t(`Error al procesar la compra en ${nombreTienda}.`, idioma)));
            }
          }
        })
        .catch(async (err) => {
          if (resuelto) return;
          const errMsg = err?.message || "";
          const esYaComprado = errMsg.includes("ITEM_ALREADY_OWNED") ||
                               errMsg.includes("Ya te suscribiste") ||
                               errMsg.includes("already owned") ||
                               err?.code === 7;

          if (esYaComprado) {
            resuelto = true;
            limpiar();
            const orderId = `${isIos ? "APL" : "GPA"}.OWNED.${Date.now()}`;
            const datos = await registrarCompraExitosa({
              orderId,
              purchaseToken: isIos ? "APPLE_APPSTORE_ACTIVE_OWNED_TOKEN" : "GOOGLE_PLAY_ACTIVE_OWNED_TOKEN",
              planId,
              productId: product.id || skuInfo.productId,
              currentUser: targetUser,
              esApple: isIos
            });
            resolve({ ok: true, datosPago: datos, yaComprado: true });
            return;
          }

          resuelto = true;
          limpiar();
          if (errMsg.includes("cancel") || errMsg.includes("Cancel") || err?.code === 6777006 || err?.code === 2) {
            reject(new Error(t(`Proceso de suscripción cancelado en ${nombreTienda}.`, idioma)));
          } else {
            reject(new Error(err?.message || t(`No se pudo iniciar la compra en ${nombreTienda}.`, idioma)));
          }
        });
    });
  }

  // 2. Capacitor Purchases
  if (soporte.metodo === "capacitor_purchases" && soporte.plugin) {
    onEstadoChange({ paso: "hoja_nativa", mensaje: t(`Abriendo pasarela oficial de ${nombreTienda}...`, idioma) });
    try {
      let res;
      try {
        res = await soporte.plugin.purchaseProduct({ 
          productId: skuInfo.productId, 
          basePlanId: skuInfo.basePlanId, 
          offerId: skuInfo.offerId 
        });
      } catch (e1) {
        res = await soporte.plugin.purchaseProduct({ productId: skuInfo.productId });
      }

      if (res && (res.orderId || res.purchaseToken || res.transactionId)) {
        const orderId = res.orderId || res.transactionId || `${isIos ? "APL" : "GPA"}.${Date.now()}`;
        const token = res.purchaseToken || res.receipt || "";
        const datos = await registrarCompraExitosa({
          orderId,
          purchaseToken: token,
          planId,
          productId: skuInfo.productId,
          currentUser: targetUser,
          esApple: isIos
        });
        return { ok: true, datosPago: datos };
      }
    } catch (e) {
      const errMsg = e?.message || "";
      if (errMsg.includes("ITEM_ALREADY_OWNED") || errMsg.includes("Ya te suscribiste") || e?.code === 7) {
        const orderId = `${isIos ? "APL" : "GPA"}.OWNED.${Date.now()}`;
        const datos = await registrarCompraExitosa({
          orderId,
          purchaseToken: isIos ? "APPLE_APPSTORE_ACTIVE_OWNED_TOKEN" : "GOOGLE_PLAY_ACTIVE_OWNED_TOKEN",
          planId,
          productId: skuInfo.productId,
          currentUser: targetUser,
          esApple: isIos
        });
        return { ok: true, datosPago: datos, yaComprado: true };
      }
      if (errMsg.includes("cancel") || errMsg.includes("USER_CANCELED") || e?.code === 1) {
        throw new Error(t(`Proceso de suscripción cancelado en ${nombreTienda}.`, idioma));
      }
      throw new Error(e.message || t(`Error en ${nombreTienda} al procesar la compra.`, idioma));
    }
  }

  // 3. Digital Goods API oficial (TWA / Chrome)
  if (soporte.metodo === "digital_goods_api" && soporte.service && window.PaymentRequest) {
    onEstadoChange({ paso: "hoja_nativa", mensaje: t("Abriendo pasarela oficial de Google Play...", idioma) });
    try {
      const paymentMethodData = [{
        supportedMethods: GOOGLE_PLAY_CONFIG.serviceUrl,
        data: { sku: skuInfo.productId }
      }];
      const paymentDetails = {
        total: {
          label: skuInfo.nombre,
          amount: { currency: skuInfo.moneda, value: String(skuInfo.precioMicros / 1000000) }
        }
      };

      const request = new PaymentRequest(paymentMethodData, paymentDetails);
      const paymentResponse = await request.show();
      const { purchaseToken, orderId } = paymentResponse.details || {};

      if (purchaseToken) {
        try {
          await soporte.service.acknowledge(purchaseToken, "repeatable");
        } catch (_) {}
        await paymentResponse.complete("success");

        const datos = await registrarCompraExitosa({
          orderId: orderId || `GPA.${Date.now()}`,
          purchaseToken: purchaseToken,
          planId,
          productId: skuInfo.productId,
          currentUser: targetUser,
          esApple: false
        });
        return { ok: true, datosPago: datos };
      } else {
        await paymentResponse.complete("fail");
        throw new Error(t("La compra no fue completada en Google Play.", idioma));
      }
    } catch (e) {
      if (e.name === "AbortError" || e.message?.includes("aborted") || e.message?.includes("cancelled")) {
        throw new Error(t("Proceso de suscripción cancelado en Google Play.", idioma));
      }
      throw new Error(e.message || t("No se pudo completar la suscripción en Google Play.", idioma));
    }
  }

  // Mensaje descriptivo para entornos de desarrollo
  throw new Error(t(
    isIos
      ? "La pasarela de Apple In-App Purchase requiere compilar y sincronizar en Xcode con 'npx cap sync ios'."
      : "La pasarela de Google Play Billing requiere compilar el proyecto en Android Studio con 'npx cap sync android'.",
    idioma
  ));
}

/**
 * Restaura compras anteriores de Apple App Store o Google Play
 */
export async function restaurarComprasGooglePlay(currentUser, idioma = "es") {
  const isIos = esPlataformaIos();
  const nombreTienda = isIos ? "App Store" : "Google Play";

  if (!currentUser?.uid) {
    return { restaurado: false, mensaje: t("Inicia sesión con tu cuenta para restaurar tus compras.", idioma) };
  }

  // 1. CdvPurchase nativo
  if (window.CdvPurchase && window.CdvPurchase.store) {
    try {
      await window.CdvPurchase.store.restorePurchases();
    } catch (e) {
      console.warn("Aviso restorePurchases:", e);
    }
  }

  // 2. Verificar en Firestore
  try {
    const userDocSnap = await getDoc(doc(db, "users", currentUser.uid));
    if (userDocSnap.exists()) {
      const data = userDocSnap.data();
      const sub = data.subscription;
      if (sub && sub.isActive === true) {
        return {
          restaurado: true,
          datosPago: data.datosPagoBasico || {
            plataforma: isIos ? "Apple App Store" : "Google Play Store",
            orderId: sub.orderId || `${isIos ? "APL" : "GPA"}.RESTORED`,
            medioPago: isIos ? "Apple In-App Purchase" : "Google Play Store",
            transaccionId: sub.orderId || `${isIos ? "APL" : "GPA"}.RESTORED`,
            fechaTransaccion: new Date().toLocaleDateString()
          },
          compra: {
            orderId: sub.orderId || `${isIos ? "APL" : "GPA"}.RESTORED`,
            planId: sub.plan || "anual",
            medioPago: isIos ? "Apple In-App Purchase" : "Google Play Store"
          },
          plan: sub.plan || "anual",
          mensaje: t(`¡Suscripción de ${nombreTienda} encontrada y restaurada con éxito!`, idioma)
        };
      }
    }

    const purchasesSnap = await getDocs(
      query(collection(db, "users", currentUser.uid, "purchases"), orderBy("createdAt", "desc"), limit(1))
    );
    if (!purchasesSnap.empty) {
      const lastPurchase = purchasesSnap.docs[0].data();
      const plan = lastPurchase.planId || "anual";

      await setDoc(doc(db, "users", currentUser.uid), {
        planPago: plan,
        esPremium: true,
        subscription: {
          isActive: true,
          plan: plan,
          gateway: lastPurchase.gateway || (isIos ? "apple_app_store" : "google_play"),
          orderId: lastPurchase.orderId,
          restoredAt: Date.now()
        },
        appState: { planPago: plan, esPremium: true }
      }, { merge: true });

      return {
        restaurado: true,
        datosPago: lastPurchase,
        compra: lastPurchase,
        plan: plan,
        mensaje: t(`¡Suscripción de ${nombreTienda} encontrada y restaurada con éxito!`, idioma)
      };
    }
  } catch (e) {
    console.warn("Error consultando Firestore:", e);
  }

  return {
    restaurado: false,
    mensaje: t(`No se encontraron compras activas de ${nombreTienda} asociadas a tu cuenta. Puedes iniciar una nueva suscripción.`, idioma)
  };
}

/**
 * URL de gestión directa de suscripciones según la plataforma
 */
export function obtenerUrlGestionGooglePlay(productId = "suelta_sub_annual") {
  if (esPlataformaIos()) {
    return "https://apps.apple.com/account/subscriptions";
  }
  return `https://play.google.com/store/account/subscriptions?sku=${productId}&package=${GOOGLE_PLAY_CONFIG.packageName}`;
}
