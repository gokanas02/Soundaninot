// SoundAniNot AI Music API proxy (Vercel Serverless Function)
// Keep MUSICGPT_API_KEY in Vercel Environment Variables. Never expose it to the browser.
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "GET, POST, OPTIONS");
    return res.status(204).end();
  }
  if (!process.env.MUSICGPT_API_KEY) {
    return res.status(503).json({ success: false, code: "MUSIC_ENGINE_NOT_CONFIGURED", message: "MusicGPT API anahtarı Vercel ortam değişkenlerinde tanımlı değil." });
  }
  const base = "https://api.musicgpt.com/api/public";
  try {
    if (req.method === "GET") {
      if (req.query?.action === "health") return res.status(200).json({ success: true, configured: true, provider: "MusicGPT", models: ["v6", "v6-pro", "v7", "v7-pro"] });
      const taskId = String(req.query?.task_id || "").trim();
      if (!taskId || taskId.length > 160) return res.status(400).json({ success: false, message: "Geçerli task_id gerekli." });
      const upstream = await fetch(base + "/v1/byId?conversionType=MUSIC_AI&task_id=" + encodeURIComponent(taskId), {
        headers: { Authorization: process.env.MUSICGPT_API_KEY }
      });
      const data = await upstream.json().catch(() => ({}));
      return res.status(upstream.status).json(data);
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST, OPTIONS");
      return res.status(405).json({ success: false, message: "Method not allowed." });
    }
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const title = String(body.title || "SoundAniNot Song").trim().slice(0, 100);
    const lyrics = String(body.lyrics || "").trim().slice(0, 5000);
    const negativeTags = String(body.negative_tags || "").trim().slice(0, 500);
    const prompt = String(body.prompt || "").trim().slice(0, 3000);
    const style = String(body.music_style || "").trim().slice(0, 500);
    if (!prompt || !style) return res.status(400).json({ success: false, message: "Müzik tarzı ve üretim açıklaması gerekli." });
    if (!lyrics && body.make_instrumental !== true) return res.status(400).json({ success: false, message: "Vokalli üretim için şarkı sözleri gerekli. Enstrümantal seçeneğini açabilirsin." });
    const models = ["v6", "v6-pro", "v7", "v7-pro"];
    const model = models.includes(body.model) ? body.model : "v7";
    const gender = ["male", "female", "neutral"].includes(body.gender) ? body.gender : "neutral";
    const payload = {
      prompt, music_style: style, negative_tags: negativeTags, lyrics, title, model, gender,
      make_instrumental: body.make_instrumental === true,
      vocal_only: false,
      generate_album_cover: true,
      lyrics_timestamps: true
    };
    const upstream = await fetch(base + "/v2/MusicAI", {
      method: "POST",
      headers: { Authorization: process.env.MUSICGPT_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  } catch (error) {
    return res.status(502).json({ success: false, message: "Müzik sağlayıcısına bağlanılamadı.", detail: String(error?.message || error).slice(0, 300) });
  }
};
