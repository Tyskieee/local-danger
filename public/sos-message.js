export function buildSosMessage(em) {
  const lat = Number(em.lat).toFixed(5);
  const lng = Number(em.lng).toFixed(5);
  const where = em.address ? `${lat}, ${lng} (${em.address})` : `${lat}, ${lng}`;
  const intro = "I am in distress and need help.";
  const locLabel = "My location";
  return `${intro} ${locLabel}: ${where}. Map: https://www.google.com/maps?q=${lat},${lng}`;
}

if (typeof window !== "undefined") {
  window.SosMessage = { buildSosMessage };
}