export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return res.status(503).json({ error: "ElevenLabs bağlantısı etkin değil. Vercel'de ELEVENLABS_API_KEY tanımlanmalı." });

  const body = req.body || {};
  const lyrics = typeof body.lyrics === "string" ? body.lyrics.trim() : "";
  const style = typeof body.style === "string" ? body.style.trim() : "";
  const title = typeof body.title === "string" ? body.title.trim() : "SoundAniNot";
  const language = typeof body.language === "string" ? body.language.trim() : "Turkish";
  if (!lyrics || lyrics.length > 2500) return res.status(400).json({ error: "Şarkı sözleri gerekli (en fazla 2500 karakter)." });
  if (!style || style.length > 700) return res.status(400).json({ error: "Müzik tarzı bilgisi gerekli." });

  const prompt = [
    "Create an original complete song with lead singing and professional studio production.",
    "Song title: " + title,
    "Language: " + language + ". Sing in this language.",
    "Style, genre, mood, tempo and instruments: " + style,
    "Use the following user-provided lyrics as the actual sung lyrics. Preserve the wording; do not summarize, translate, or replace them. Follow section labels such as [Verse], [Chorus], [Bridge] as song structure:",
    lyrics
  ].join("\n\n");
  if (prompt.length > 4100) return res.status(400).json({ error: "Şarkı sözleri ve tarz açıklaması toplamı çok uzun. Sözleri kısaltıp tekrar dene." });

  try {
    const upstream = await fetch("https://api.elevenlabs.io/v1/music?output_format=mp3_48000_192", {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg" },
      body: JSON.stringify({ prompt, music_length_ms: 180000, model_id: "music_v2_5", force_instrumental: false })
    });
    if (!upstream.ok) {
      const detail = await upstream.json().catch(() => ({}));
      const message = detail.detail?.message || detail.detail || detail.message || "ElevenLabs müzik üretimi başarısız.";
      return res.status(upstream.status).json({ error: typeof message === "string" ? message : JSON.stringify(message) });
    }
    const audio = Buffer.from(await upstream.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Length", String(audio.length));
    res.setHeader("Content-Disposition", 'inline; filename="soundaninot-song.mp3"');
    return res.status(200).send(audio);
  } catch (error) {
    return res.status(502).json({ error: "Müzik servisine ulaşılamadı: " + (error.message || "bilinmeyen hata") });
  }
}