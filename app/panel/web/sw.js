// Fábrica de Shorts IA en segundo plano. Hace una sola cosa: cuando el servidor da un toque (un vídeo ha terminado, un
// guion espera, algo ha fallado), le pide lo que hay que avisar y lo enseña como notificación, aunque el panel esté cerrado.
// No guarda páginas ni se mete en las peticiones: el panel siempre se carga del servidor.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

const huella = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))]
  .map((b) => b.toString(16).padStart(2, "0")).join("");

self.addEventListener("push", (e) => e.waitUntil((async () => {
  let avisos = [];
  try {
    const sub = await self.registration.pushManager.getSubscription();
    if (sub) {
      const r = await fetch("/api/empuje/cola/" + (await huella(sub.endpoint)), { cache: "no-store" });
      if (r.ok) avisos = (await r.json()).avisos || [];
    }
  } catch { /* sin red: se avisa igual, sin detalle */ }
  if (!avisos.length) avisos = [{ titulo: "Fábrica de Shorts IA", texto: "Hay novedades en tus vídeos", video: "" }];
  await Promise.all(avisos.map((a) => self.registration.showNotification(a.titulo, {
    body: a.texto, tag: a.video || "fabrica", renotify: !a.repetido, silent: !!a.repetido,
    icon: "/icono-192.png", badge: "/insignia.png", lang: "es", data: { ir: a.video ? "#/v/" + a.video : "#/videos" } })));
})()));

// al tocar la notificación: al panel, en la ficha de ese vídeo (en la ventana que ya haya, o en una nueva)
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const ir = (e.notification.data && e.notification.data.ir) || "#/";
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const v of ventanas) {
      if ("focus" in v) { try { await v.focus(); } catch { /* no deja: se abre otra */ continue; } v.postMessage({ ir }); return; }
    }
    await self.clients.openWindow("/" + ir);
  })());
});
