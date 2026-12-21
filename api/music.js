export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const key = process.env.FAL_KEY;
  if (!key) return res.status(503).json({ error: "Müzik servisi henüz etkinleştirilmedi. Vercel'de FAL_KEY tanımlanmalı." });
  if (req.method === "POST") {
    const body = req.body || {};
    const lyrics = typeof body.lyrics === "string" ? body.lyrics.trim() : "";
    const tags = typeof body.tags === "string" ? body.tags.trim() : "";
    const duration = Number(body.duration || 120);
    if (!lyrics || lyrics.length > 5000) return res.status(400).json({ error: "Şarkı sözleri gerekli (en fazla 5000 karakter)." });
    if (!tags || tags.length > 1000) return res.status(400).json({ error: "Müzik tarzı bilgisi gerekli." });
    if (!Number.isFinite(duration) || duration < 5 || duration > 240) return res.status(400).json({ error: "Süre 5–240 saniye arasında olmalı." });
    const upstream = await fetch("https://queue.fal.run/fal-ai/ace-step", {
      method: "POST",
      headers: { "Authorization": "Key " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ lyrics, tags, duration, enable_safety_checker: true })
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return res.status(upstream.status).json({ error: data.detail || data.message || "Müzik isteği gönderilemedi." });
    return res.status(200).json(data);
  }
  if (req.method === "GET") {
    const id = String(req.query.request_id || "");
    if (!/^[0-9a-f-]{20,64}$/i.test(id)) return res.status(400).json({ error: "Geçersiz üretim numarası." });
    const base = "https://queue.fal.run/fal-ai/ace-step/requests/" + encodeURIComponent(id);
    const action = req.query.result === "1" ? "" : "/status";
    const upstream = await fetch(base + action, { headers: { "Authorization": "Key " + key } });
    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  }
  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed" });
}