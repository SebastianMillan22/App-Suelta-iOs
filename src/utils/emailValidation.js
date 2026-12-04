/**
 * emailValidation.js
 * Validación inteligente de correos para registro (balance UX vs. Seguridad):
 * - Formato estricto (sin espacios, TLD real, sin puntos consecutivos)
 * - Detección de errores de tipeo en dominios populares con sugerencia de corrección en 1 toque
 * - Bloqueo de dominios temporales / desechables y correos falsos obvios
 */

const DOMINIOS_TYPO = {
  "gamil.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gmil.com": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.om": "gmail.com",
  "gmail.es": "gmail.com",
  "gnail.com": "gmail.com",
  "hotmial.com": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "hotmaill.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "hotmail.cm": "hotmail.com",
  "hotmil.com": "hotmail.com",
  "htmail.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "outlook.con": "outlook.com",
  "outlook.cm": "outlook.com",
  "otlook.com": "outlook.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "yhoo.com": "yahoo.com",
  "iclod.com": "icloud.com",
  "icoud.com": "icloud.com",
  "icloud.con": "icloud.com",
  "icloud.cm": "icloud.com",
  "live.con": "live.com"
};

const DOMINIOS_BLOQUEADOS = new Set([
  // Temporales / desechables populares
  "mailinator.com",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
  "10minutemail.com",
  "10minutemail.net",
  "guerrillamail.com",
  "guerrillamail.net",
  "guerrillamail.org",
  "sharklasers.com",
  "grr.la",
  "temp-mail.org",
  "tempmail.com",
  "tempmail.net",
  "tempmailo.com",
  "trashmail.com",
  "dispostable.com",
  "fakeinbox.com",
  "getnada.com",
  "maildrop.cc",
  "mohmal.com",
  "throwawaymail.com",
  "mintemail.com",
  "mailnesia.com",
  "mytemp.email",
  // Dominios de prueba / basura obvios
  "test.com",
  "testing.com",
  "example.com",
  "example.org",
  "example.net",
  "fake.com",
  "fake.co",
  "asdf.com",
  "asd.com",
  "aaa.com",
  "abc.com",
  "123.com",
  "1234.com",
  "a.com",
  "b.com",
  "correo.com",
  "email.com",
  "prueba.com",
  "nada.com",
  "none.com",
  "null.com",
  "noemail.com",
  "sinemail.com"
]);

export function validarCorreoRegistro(rawEmail) {
  const email = (rawEmail || "").trim().toLowerCase();

  if (!email) {
    return { valido: false, motivo: "Ingresa un correo electrónico válido.", sugerencia: "" };
  }

  if (/\s/.test(email) || email.includes("..")) {
    return { valido: false, motivo: "El correo no puede contener espacios ni puntos seguidos.", sugerencia: "" };
  }

  const partes = email.split("@");
  if (partes.length !== 2) {
    return { valido: false, motivo: "El correo electrónico no es válido. Ej: nombre@gmail.com", sugerencia: "" };
  }

  const [localPart, domainPart] = partes;

  // Validar parte local y estructura de dominio con TLD real (mínimo 2 letras)
  const regexEstricto = /^[a-z0-9._%+-]{2,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,12}$/i;
  if (!regexEstricto.test(email) || localPart.startsWith(".") || localPart.endsWith(".")) {
    return { valido: false, motivo: "El correo electrónico no tiene un formato válido. Ej: nombre@gmail.com", sugerencia: "" };
  }

  // Detectar errores de tipeo en dominios comunes y sugerir corrección en 1 toque
  if (DOMINIOS_TYPO[domainPart]) {
    const sugerencia = `${localPart}@${DOMINIOS_TYPO[domainPart]}`;
    return {
      valido: false,
      motivo: `Parece un error de escritura. ¿Quisiste decir ${sugerencia}?`,
      sugerencia
    };
  }

  // Bloquear dominios desechables o de prueba obvios
  if (DOMINIOS_BLOQUEADOS.has(domainPart)) {
    return {
      valido: false,
      motivo: "Usa tu correo personal real (Gmail, Hotmail, iCloud, Outlook, etc.) para proteger tu cuenta y tu progreso.",
      sugerencia: ""
    };
  }

  // Bloquear dominios de 1 sola letra antes del punto (ej. a@a.co, x@z.com) excepto dominios conocidos
  const dominioBase = domainPart.split(".")[0];
  if (dominioBase.length < 2 && domainPart !== "x.com" && domainPart !== "me.com") {
    return {
      valido: false,
      motivo: "Ingresa un dominio de correo real. Ej: nombre@gmail.com",
      sugerencia: ""
    };
  }

  return { valido: true, motivo: "", sugerencia: "", emailNormalizado: email };
}
