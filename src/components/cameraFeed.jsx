import { useEffect, useRef } from "react";

// Koneksi garis sendi tangan untuk model MediaPipe Hands (21 titik koordinat)
const HAND_CONNECTIONS = [
  // Ibu Jari (Thumb)
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Jari Telunjuk (Index)
  [0, 5], [5, 6], [6, 7], [7, 8],
  // Jari Tengah (Middle)
  [9, 10], [10, 11], [11, 12],
  // Jari Manis (Ring)
  [13, 14], [14, 15], [15, 16],
  // Jari Kelingking (Pinky)
  [0, 17], [17, 18], [18, 19], [19, 20],
  // Hubungan Telapak Tangan (Palm base)
  [5, 9], [9, 13], [13, 17]
];

/**
 * CameraFeed
 * - Akses webcam browser
 * - Capture frame setiap interval tertentu, convert ke base64, kirim via sendFrame
 * - Gambar frame video dan landmark tangan secara real-time di atas satu canvas tunggal
 *
 * Props:
 * - onSendFrame(base64): callback untuk kirim frame ke WebSocket
 * - landmarks: array [{x,y}] dari hasil prediksi terakhir (rasio 0-1)
 * - fps: target FPS pengiriman frame ke server (default 10)
 */
export default function CameraFeed({ onSendFrame, landmarks, fps = 10 }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const captureCanvasRef = useRef(null); // canvas tersembunyi untuk encode JPEG mentah

  // Simpan landmarks di ref agar render loop animasi tidak perlu di-restart setiap kali landmarks berubah
  const landmarksRef = useRef(landmarks);
  useEffect(() => {
    landmarksRef.current = landmarks;
  }, [landmarks]);

  // ── Setup webcam ──────────────────────────────────────────────────────
  useEffect(() => {
    let stream;

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" },
          audio: false,
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        console.error("Gagal akses webcam:", err);
      }
    }

    startCamera();

    return () => {
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // ── Kirim frame mentah secara periodik ke backend ────────────────────
  useEffect(() => {
    const interval = setInterval(() => {
      const video = videoRef.current;
      const captureCanvas = captureCanvasRef.current;
      if (!video || !captureCanvas || video.readyState !== 4) return;

      const ctx = captureCanvas.getContext("2d");
      captureCanvas.width = video.videoWidth;
      captureCanvas.height = video.videoHeight;

      // Flip horizontal agar seperti cermin (lebih natural untuk gesture)
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(video, -captureCanvas.width, 0, captureCanvas.width, captureCanvas.height);
      ctx.restore();

      const base64 = captureCanvas.toDataURL("image/jpeg", 0.7);
      onSendFrame(base64);
    }, 1000 / fps);

    return () => clearInterval(interval);
  }, [onSendFrame, fps]);

  // ── Render Loop Utama (Video + Landmark Overlay pada Satu Canvas) ────
  useEffect(() => {
    let animationFrameId;
    const video = videoRef.current;
    const canvas = canvasRef.current;

    function render() {
      if (video && canvas) {
        const ctx = canvas.getContext("2d");

        if (video.readyState === 4) {
          // Set ukuran resolusi internal canvas agar sesuai dengan video
          if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
          }

          // Bersihkan canvas
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          // 1. Gambar frame video webcam dengan efek cermin (horizontal flip)
          ctx.save();
          ctx.scale(-1, 1);
          ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
          ctx.restore();

          // 2. Ambil koordinat landmark terbaru
          const currentLandmarks = landmarksRef.current;

          if (currentLandmarks && currentLandmarks.length > 0) {
            // Gambar garis skeleton jika mendeteksi 21 titik tangan MediaPipe
            if (currentLandmarks.length === 21) {
              ctx.strokeStyle = "rgba(34, 197, 94, 0.65)"; // Hijau emerald transparan
              ctx.lineWidth = 3.5;
              ctx.lineCap = "round";
              ctx.lineJoin = "round";

              HAND_CONNECTIONS.forEach(([startIdx, endIdx]) => {
                const startPt = currentLandmarks[startIdx];
                const endPt = currentLandmarks[endIdx];
                if (startPt && endPt) {
                  ctx.beginPath();
                  ctx.moveTo(startPt.x * canvas.width, startPt.y * canvas.height);
                  ctx.lineTo(endPt.x * canvas.width, endPt.y * canvas.height);
                  ctx.stroke();
                }
              });
            }

            // Gambar titik-titik sendi landmark
            currentLandmarks.forEach((lm) => {
              const x = lm.x * canvas.width;
              const y = lm.y * canvas.height;

              // Gambar lingkar luar (glow border)
              ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
              ctx.beginPath();
              ctx.arc(x, y, 6.5, 0, 2 * Math.PI);
              ctx.fill();

              // Gambar lingkar dalam (titik hijau inti)
              ctx.fillStyle = "#10b981"; // Emerald-500
              ctx.beginPath();
              ctx.arc(x, y, 4, 0, 2 * Math.PI);
              ctx.fill();
            });
          }
        } else {
          // Placeholder layar loading sebelum video webcam menyala
          if (canvas.width !== 640 || canvas.height !== 480) {
            canvas.width = 640;
            canvas.height = 480;
          }
          ctx.fillStyle = "#0f172a"; // Slate-900
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          ctx.fillStyle = "#94a3b8"; // Slate-400
          ctx.font = "600 16px Inter, system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("Menghubungkan ke Kamera...", canvas.width / 2, canvas.height / 2);
        }
      }

      animationFrameId = requestAnimationFrame(render);
    }

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []); // Cukup dijalankan sekali saat komponen dipasang (mount)

  return (
    <div 
      className="relative w-full max-w-2xl mx-auto rounded-2xl overflow-hidden shadow-2xl border border-slate-700 bg-slate-950"
      style={{
        position: "relative",
        width: "100%",
        maxWidth: "640px",
        margin: "0 auto",
        borderRadius: "16px",
        overflow: "hidden",
        boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
        border: "1px solid #334155",
        backgroundColor: "#020617"
      }}
    >
      {/* Video element disembunyikan secara visual, tetapi tetap aktif berjalan di DOM */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{ display: "none" }}
      />
      {/* Canvas utama yang menggabungkan rendering video dan landmark tangan */}
      <canvas
        ref={canvasRef}
        style={{
          width: "100%",
          height: "auto",
          display: "block"
        }}
      />
      {/* Canvas tersembunyi yang digunakan untuk meng-encode frame mentah */}
      <canvas 
        ref={captureCanvasRef} 
        style={{ display: "none" }} 
      />
    </div>
  );
}

