import { useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

/**
 * ControlButtons
 * Tombol kontrol manual yang memanggil REST endpoint backend:
 * - Hapus huruf terakhir
 * - Reset kalimat
 * - Baca kalimat (panggil /api/tts, lalu mainkan audio base64)
 *
 * Catatan: "Kunci manual" sengaja tidak disediakan karena sistem
 * sudah auto-lock berdasarkan stabilitas+confidence. Tombol ini
 * untuk koreksi cepat saat demo, bukan untuk operasi utama.
 *
 * Props: sessionId (string), kalimat (string)
 */
export default function ControlButtons({ sessionId, kalimat }) {
  const [loadingTts, setLoadingTts] = useState(false);

  async function callControl(endpoint) {
    if (!sessionId) return;
    try {
      await fetch(`${API_BASE}/api/control/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId }),
      });
    } catch (err) {
      console.error(`Gagal panggil /api/control/${endpoint}:`, err);
    }
  }

  async function bacaKalimat() {
    if (!kalimat?.trim()) return;
    setLoadingTts(true);
    try {
      const res = await fetch(`${API_BASE}/api/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: kalimat, lang: "id" }),
      });
      const data = await res.json();
      const audio = new Audio(`data:${data.mime};base64,${data.audio_base64}`);
      await audio.play();
    } catch (err) {
      console.error("Gagal memainkan TTS:", err);
    } finally {
      setLoadingTts(false);
    }
  }

  return (
    <div className="w-full max-w-2xl mx-auto mt-4 flex gap-3 justify-center flex-wrap">
      <button
        onClick={bacaKalimat}
        disabled={loadingTts || !kalimat?.trim()}
        className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400
                   disabled:bg-slate-700 disabled:text-slate-500
                   text-slate-900 font-semibold transition-colors"
      >
        {loadingTts ? "Memutar..." : "🔊 Baca Kalimat"}
      </button>

      <button
        onClick={() => callControl("hapus")}
        className="px-10 py-2.5 rounded-lg bg-slate-700 hover:bg-slate-600
                   text-slate-100 font-semibold transition-colors"
      >
        ⌫ Hapus
      </button>

      <button
        onClick={() => callControl("reset")}
        className="px-5 py-2.5 rounded-lg bg-red-500/20 hover:bg-red-500/30
                   text-red-300 font-semibold transition-colors border border-red-500/40"
      >
        Reset
      </button>
    </div>
  );
}
