/* Registo do service worker (PWA instalável). Falha em silêncio em
   contextos sem suporte (ex.: file://) — a app continua a funcionar. */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((error) => {
      console.warn("Service worker não registado:", error);
    });
  });
}
