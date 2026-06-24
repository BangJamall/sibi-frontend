import { useCallback, useEffect, useRef } from "react";
import CameraFeed from "./components/cameraFeed";
import StatusPanel from "./components/statusPanel";
import ControlButtons from "./components/controlButton";
import { useSibiSocket } from "./hooks/useSibiSocket";

const WS_URL = import.meta.env.VITE_WS_URL || "ws://localhost:8000/ws/sibi";
const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

function App() {
  const { connected, result, error, sendFrame, sessionId } = useSibiSocket(WS_URL);
  const lastTtsAtRef = useRef(0);

  const handleSendFrame = useCallback(
    (base64) => sendFrame(base64),
    [sendFrame]
  );

  // ── Auto-play TTS saat backend mengirim trigger_tts: true ───────────
  // (dipicu oleh gestur pistol yang dideteksi server)
  useEffect(() => {
    if (!result?.trigger_tts) return;

    // Debounce sisi frontend juga, jaga-jaga dari beberapa event beruntun
    const now = Date.now();
    if (now - lastTtsAtRef.current < 1500) return;
    lastTtsAtRef.current = now;

    const teks = result.kalimat;
    if (!teks?.trim()) return;

    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/tts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: teks, lang: "id" }),
        });
        const data = await res.json();
        const audio = new Audio(`data:${data.mime};base64,${data.audio_base64}`);
        audio.play();
      } catch (err) {
        console.error("Gagal auto-play TTS:", err);
      }
    })();
  }, [result]);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 py-8 px-4">
      <header className="text-center mb-8">
        <h1 className="text-3xl font-bold tracking-tight">
          Penerjemah SIBI Real-time
        </h1>
        <p className="text-slate-400 mt-1">
          Sistem Isyarat Bahasa Indonesia &middot; Klasifikasi 24 Huruf Statis
        </p>
        {/* Panduan gesture */}
        <div className="text-md text-slate-400 text-center mt-2">
          Tahan huruf 1 detik untuk kunci otomatis &middot; <span className="bg-green-500 text-slate-800 px-2 py-1 rounded-md font-bold">Telapak terbuka = spasi</span> &middot; <span className="bg-blue-500 text-slate-800 px-2 py-1 rounded-md font-bold">Gestur pistol = baca kalimat</span>
        </div>
      </header>

      <main>
        <CameraFeed onSendFrame={handleSendFrame} landmarks={result?.landmarks} />
        <StatusPanel result={result} connected={connected} />
        <ControlButtons sessionId={sessionId} kalimat={result?.kalimat} />

        {error && (
          <p className="text-center text-red-400 text-sm mt-4">{error}</p>
        )}
      </main>

      <footer className="text-center text-xs text-slate-600 mt-12">
        Expo &middot; Politeknik Negeri Ujung Pandang
      </footer>
    </div>
  );
}

export default App;
