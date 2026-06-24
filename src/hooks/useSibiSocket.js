import { useEffect, useRef, useState, useCallback } from "react";

/**
 * useSibiSocket
 * Mengelola koneksi WebSocket ke backend FastAPI.
 * Bertugas:
 * - Connect/reconnect otomatis
 * - Terima session_id saat init
 * - Terima hasil prediksi (status, huruf, kalimat, landmark, dll)
 * - Expose fungsi sendFrame(base64) untuk dipanggil dari komponen kamera
 */
export function useSibiSocket(wsUrl) {
  const wsRef = useRef(null);
  const sessionIdRef = useRef(null);

  const [connected, setConnected] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let reconnectTimer = null;

    function connect() {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setError(null);
        console.log("[WS] Terhubung ke backend");
      };

      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);

        if (data.type === "init") {
          sessionIdRef.current = data.session_id;
          console.log("[WS] Session ID:", data.session_id);
          return;
        }

        if (data.type === "error") {
          setError(data.message);
          return;
        }

        if (data.type === "result") {
          setResult(data);
        }
      };

      ws.onerror = (err) => {
        console.error("[WS] Error:", err);
        setError("Koneksi WebSocket bermasalah");
      };

      ws.onclose = () => {
        setConnected(false);
        console.log("[WS] Terputus, mencoba reconnect dalam 2 detik...");
        reconnectTimer = setTimeout(connect, 2000);
      };
    }

    connect();

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [wsUrl]);

  const sendFrame = useCallback((base64Frame) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "frame", frame: base64Frame }));
    }
  }, []);

  return {
    connected,
    result,
    error,
    sendFrame,
    sessionId: sessionIdRef.current,
  };
}
