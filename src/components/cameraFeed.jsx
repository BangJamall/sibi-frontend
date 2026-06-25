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

// Ukuran kotak target (Region of Interest)
const BOX_SIZE = 280;

/**
 * CameraFeed
 * - Akses webcam browser
 * - Crop area kotak target di tengah, convert ke base64, kirim via sendFrame
 * - Gambar frame video, kotak target (ROI), dan landmark tangan secara real-time di atas satu canvas
 *
 * Props:
 * - onSendFrame(base64): callback untuk kirim frame ke WebSocket
 * - landmarks: array [{x,y}] dari hasil prediksi terakhir (rasio 0-1)
 * - fps: target FPS pengiriman frame ke server (default 10)
 */
export default function CameraFeed({ onSendFrame, landmarks, fps = 10 }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const captureCanvasRef = useRef(null); // canvas tersembunyi untuk encode JPEG mentah (ROI saja)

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

  // ── Kirim frame terpotong (cropped ROI) secara periodik ke backend ────
  useEffect(() => {
    const interval = setInterval(() => {
      const video = videoRef.current;
      const captureCanvas = captureCanvasRef.current;
      if (!video || !captureCanvas || video.readyState !== 4) return;

      const ctx = captureCanvas.getContext("2d");
      
      // Hitung posisi kotak di tengah video
      const x_offset = (video.videoWidth - BOX_SIZE) / 2;
      const y_offset = (video.videoHeight - BOX_SIZE) / 2;

      captureCanvas.width = BOX_SIZE;
      captureCanvas.height = BOX_SIZE;

      // Ambil hanya gambar di dalam kotak target dan flip horizontal (efek cermin)
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(
        video,
        x_offset, y_offset, BOX_SIZE, BOX_SIZE, // Source (potongan tengah dari video)
        -BOX_SIZE, 0, BOX_SIZE, BOX_SIZE       // Destination (di canvas pengirim)
      );
      ctx.restore();

      const base64 = captureCanvas.toDataURL("image/jpeg", 0.85);
      onSendFrame(base64);
    }, 1000 / fps);

    return () => clearInterval(interval);
  }, [onSendFrame, fps]);

  // ── Render Loop Utama (Video + Target Box + Landmark pada Satu Canvas) ──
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

          // Hitung posisi kotak di tengah canvas
          const x_offset = (canvas.width - BOX_SIZE) / 2;
          const y_offset = (canvas.height - BOX_SIZE) / 2;

          // 2. Gambar overlay gelap di luar kotak target (efek scanner)
          ctx.fillStyle = "rgba(15, 23, 42, 0.5)"; // Slate-900 semi-transparan
          // Bagian Atas
          ctx.fillRect(0, 0, canvas.width, y_offset);
          // Bagian Bawah
          ctx.fillRect(0, y_offset + BOX_SIZE, canvas.width, canvas.height - (y_offset + BOX_SIZE));
          // Bagian Kiri
          ctx.fillRect(0, y_offset, x_offset, BOX_SIZE);
          // Bagian Kanan
          ctx.fillRect(x_offset + BOX_SIZE, y_offset, canvas.width - (x_offset + BOX_SIZE), BOX_SIZE);

          // 3. Gambar garis tepi kotak target
          ctx.strokeStyle = "rgba(16, 185, 129, 0.8)"; // Emerald-500
          ctx.lineWidth = 2;
          ctx.strokeRect(x_offset, y_offset, BOX_SIZE, BOX_SIZE);

          // Gambar sudut-sudut kotak (corner brackets) agar terlihat futuristik
          ctx.strokeStyle = "#34d399"; // Emerald-400
          ctx.lineWidth = 4;
          const bracketLen = 15;

          // Kiri Atas
          ctx.beginPath();
          ctx.moveTo(x_offset, y_offset + bracketLen);
          ctx.lineTo(x_offset, y_offset);
          ctx.lineTo(x_offset + bracketLen, y_offset);
          ctx.stroke();

          // Kanan Atas
          ctx.beginPath();
          ctx.moveTo(x_offset + BOX_SIZE, y_offset + bracketLen);
          ctx.lineTo(x_offset + BOX_SIZE, y_offset);
          ctx.lineTo(x_offset + BOX_SIZE - bracketLen, y_offset);
          ctx.stroke();

          // Kiri Bawah
          ctx.beginPath();
          ctx.moveTo(x_offset, y_offset + BOX_SIZE - bracketLen);
          ctx.lineTo(x_offset, y_offset + BOX_SIZE);
          ctx.lineTo(x_offset + bracketLen, y_offset + BOX_SIZE);
          ctx.stroke();

          // Kanan Bawah
          ctx.beginPath();
          ctx.moveTo(x_offset + BOX_SIZE, y_offset + BOX_SIZE - bracketLen);
          ctx.lineTo(x_offset + BOX_SIZE, y_offset + BOX_SIZE);
          ctx.lineTo(x_offset + BOX_SIZE - bracketLen, y_offset + BOX_SIZE);
          ctx.stroke();

          // Teks Petunjuk
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 14px Inter, system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("Posisikan Tangan di Dalam Kotak Ini", canvas.width / 2, y_offset - 12);

          // 4. Ambil koordinat landmark terbaru
          const currentLandmarks = landmarksRef.current;

          if (currentLandmarks && currentLandmarks.length > 0) {
            // Gambar garis skeleton jika mendeteksi 21 titik tangan MediaPipe
            if (currentLandmarks.length === 21) {
              ctx.strokeStyle = "rgba(52, 211, 153, 0.8)"; // Emerald-400 transparan
              ctx.lineWidth = 3.5;
              ctx.lineCap = "round";
              ctx.lineJoin = "round";

              HAND_CONNECTIONS.forEach(([startIdx, endIdx]) => {
                const startPt = currentLandmarks[startIdx];
                const endPt = currentLandmarks[endIdx];
                if (startPt && endPt) {
                  // Map koordinat landmark dari kotak target [0, 1] ke canvas penuh
                  const x1 = x_offset + (startPt.x * BOX_SIZE);
                  const y1 = y_offset + (startPt.y * BOX_SIZE);
                  const x2 = x_offset + (endPt.x * BOX_SIZE);
                  const y2 = y_offset + (endPt.y * BOX_SIZE);

                  ctx.beginPath();
                  ctx.moveTo(x1, y1);
                  ctx.lineTo(x2, y2);
                  ctx.stroke();
                }
              });
            }

            // Gambar titik-titik sendi landmark
            currentLandmarks.forEach((lm) => {
              // Map koordinat landmark dari kotak target [0, 1] ke canvas penuh
              const x = x_offset + (lm.x * BOX_SIZE);
              const y = y_offset + (lm.y * BOX_SIZE);

              // Gambar lingkar luar (glow border)
              ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
              ctx.beginPath();
              ctx.arc(x, y, 6, 0, 2 * Math.PI);
              ctx.fill();

              // Gambar lingkar dalam (titik hijau inti)
              ctx.fillStyle = "#10b981"; // Emerald-500
              ctx.beginPath();
              ctx.arc(x, y, 3.5, 0, 2 * Math.PI);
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
  }, []);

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
      {/* Canvas tersembunyi yang digunakan untuk meng-encode frame mentah (hanya area ROI) */}
      <canvas 
        ref={captureCanvasRef} 
        style={{ display: "none" }} 
      />
    </div>
  );
}

