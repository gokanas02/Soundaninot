export const config = { maxDuration: 300 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: "Google Lyria bağlantısı etkin değil. Vercel'de GEMINI_API_KEY tanımlanmalı." });

  const body = req.body || {};
  const lyrics = typeof body.lyrics === "string" ? body.lyrics.trim() : "";
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "SoundAniNot";
  const style = typeof body.style === "string" ? body.style.trim() : "";
  const language = typeof body.language === "string" ? body.language.trim() : "Turkish";
  const duration = Math.max(45, Math.min(300, Number(body.duration) || 180));
  if (!lyrics || lyrics.length > 5000) return res.status(400).json({ error: "Şarkı sözleri gerekli (en fazla 5000 karakter)." });
  if (!style || style.length > 1200) return res.status(400).json({ error: "Müzik tarzı bilgisi gerekli." });

  const prompt = [
    "Create a complete original song with expressive lead vocals and professional studio production. Target duration: about " + duration + " seconds.",
    "Title: " + title,
    "Genre, style, mood, tempo, instruments and production: " + style,
    "Sing in " + language + ".",
    "IMPORTANT: Sing the exact user-provided lyrics below. Do not summarize, translate, rewrite, omit, or replace any lines. Preserve section labels and order. Compose melody, rhythm, arrangement, intro, verses, chorus, bridge and outro around these lyrics.",
    "Lyrics:\n" + lyrics
  ].join("\n\n");

  try {
    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Api-Revision": "2026-05-20", "x-goog-api-key": key },
      body: JSON.stringify({ model: "lyria-4", input: prompt }),
      signal: AbortSignal.timeout(300000)
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const providerMessage = data.error?.message || data.message || data.error?.status || "";
      const message = upstream.status === 403 || upstream.status === 429
        ? "Google Lyria 4 ücretli API erişimi gerektiriyor. Google AI Studio projesinde ücretli kullanım/faturalandırmayı etkinleştir ve limitleri kontrol et. Sağlayıcı ayrıntısı: " + (providerMessage || "erişim reddedildi")
        : "Google API hatası (" + upstream.status + "): " + (providerMessage || JSON.stringify(data).slice(0, 700) || "ayrıntı yok");
      return res.status(upstream.status).json({ error: message, provider_status: upstream.status });
    }
    let audioData = data.output_audio?.data || null;
    let mimeType = data.output_audio?.mime_type || "audio/mpeg";
    if (!audioData && Array.isArray(data.steps)) {
      for (const step of data.steps) for (const part of (step.content || [])) {
        if (part.type === "audio" && part.data) { audioData = part.data; mimeType = part.mime_type || mimeType; }
      }
    }
    if (!audioData) return res.status(502).json({ error: "Google Lyria yanıt verdi ancak ses dosyası bulunamadı." });
    const audio = Buffer.from(audioData, "base64");
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Length", String(audio.length));
    res.setHeader("Content-Disposition", 'inline; filename="soundaninot-lyria-song.mp3"');
    return res.status(200).send(audio);
  } catch (error) {
    const timedOut = error.name === "TimeoutError" || error.name === "AbortError";
    return res.status(timedOut ? 504 : 502).json({ error: timedOut ? "Google Lyria üretimi zaman aşımına uğradı. Daha kısa bir şarkı dene." : "Google Lyria servisine ulaşılamadı: " + (error.message || "bilinmeyen hata") });
  }
}