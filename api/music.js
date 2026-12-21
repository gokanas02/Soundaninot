export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: "GEMINI_API_KEY tanımlı değil." });

  const body = req.body || {};
  const idea = typeof body.idea === "string" ? body.idea.trim().slice(0, 1500) : "";
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 100) : "";
  const genre = typeof body.genre === "string" ? body.genre.trim().slice(0, 120) : "Pop";
  const mood = typeof body.mood === "string" ? body.mood.trim().slice(0, 120) : "Duygusal";
  const language = typeof body.language === "string" ? body.language.trim().slice(0, 60) : "Türkçe";
  const tempo = typeof body.tempo === "string" ? body.tempo.trim().slice(0, 60) : "Orta tempo";
  const instruments = typeof body.instruments === "string" ? body.instruments.trim().slice(0, 300) : "";
  const lyrics = typeof body.lyrics === "string" ? body.lyrics.trim().slice(0, 5000) : "";
  if (!idea && !lyrics) return res.status(400).json({ error: "Bir şarkı fikri veya söz taslağı gir." });

  const prompt = [
    "Sen profesyonel bir besteci, söz yazarı, aranjör ve müzik teorisyenisin.",
    "Kullanıcı için tamamen özgün bir şarkı taslağı hazırla. Ses dosyası üretme; yalnızca yazılı beste ve söz çıktısı ver.",
    "Yanıtı Türkçe yaz. Kullanıcı başka dil belirtmişse şarkı sözlerini o dilde yaz.",
    "Başlık: " + (title || "Özgün şarkı"),
    "Dil: " + language,
    "Tür: " + genre,
    "Duygu: " + mood,
    "Tempo: " + tempo,
    "Enstrümanlar: " + instruments,
    "Kullanıcının fikri: " + idea,
    "Mevcut söz taslağı (varsa, ana anlamı ve kullanıcının ifadelerini koru): " + (lyrics || "Yok; sıfırdan yaz."),
    "Çıktı başlıkları sırasıyla: 1) Şarkının kimliği ve kısa konsepti, 2) Tonalite ve BPM, 3) Akor yürüyüşleri (intro, kıta, ön nakarat, nakarat, köprü, outro; her bölüm için akorlar), 4) Melodi rehberi (ölçü, ritmik his, kıta ve nakarat için nota adlarıyla örnek motif; ör. C4-D4-E4; vokal aralığı), 5) Tam şarkı sözleri (Intro, Kıta 1, Ön Nakarat, Nakarat, Kıta 2, Köprü, Son Nakarat, Outro), 6) Aranje ve enstrüman giriş planı, 7) Besteci notları.",
    "Akorları tonaliteyle uyumlu ve icra edilebilir seç. Melodi örneklerini nota adları ve yaklaşık sürelerle belirt. Şarkı sözleri özgün, kafiyeli, doğal ve söylenebilir olsun. Kullanıcı mevcut söz verdiyse mümkün olduğunca aynen koru; yeni kıta/bağlantı gerekiyorsa ekle."
  ].join("\n\n");

  try {
    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.9, maxOutputTokens: 6000 }
      }),
      signal: AbortSignal.timeout(120000)
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const detail = data.error?.message || data.error?.status || "Bilinmeyen Google API hatası";
      return res.status(upstream.status).json({ error: "Gemini yazı üretimi hatası (" + upstream.status + "): " + detail });
    }
    const text = (data.candidates || []).flatMap(c => c.content?.parts || []).map(p => p.text || "").join("\n").trim();
    if (!text) return res.status(502).json({ error: "Gemini yanıt verdi ancak beste metni boş." });
    return res.status(200).json({ composition: text, model: "gemini-3.8-flash" });
  } catch (error) {
    return res.status(502).json({ error: "Gemini servisine ulaşılamadı: " + (error.message || "Bilinmeyen hata") });
  }
}