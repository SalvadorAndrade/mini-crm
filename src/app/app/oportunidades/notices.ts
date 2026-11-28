// Outcome notices after a redirect (?aviso=…); fixed texts only, nothing from the URL is echoed.
export const NOTICES: Record<string, string> = {
  conflicto: "Otra persona cambió esta oportunidad. Revisa los datos actuales e inténtalo de nuevo.",
  invalido: "No se pudo aplicar el cambio: elige una etapa abierta o un responsable activo.",
  "no-existe": "La oportunidad ya no existe.",
  cerrada: "Esta oportunidad está cerrada y no admite cambios; si es una perdida, reábrela primero.",
};
