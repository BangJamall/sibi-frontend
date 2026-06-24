/**
 * StatusPanel
 * Menampilkan informasi real-time dari hasil prediksi backend:
 * - Status teks (mis. "ISYARAT: A (85%)")
 * - Progress bar stabilitas huruf & spasi
 * - Kalimat yang sudah terkumpul
 *
 * Props: result (object dari useSibiSocket), connected (boolean)
 */
export default function StatusPanel({ result, connected }) {
  const status = result?.status ?? "Menghubungkan ke server...";
  const persenStabil = result?.persen_stabil ?? 0;
  const persenSpasi = result?.persen_spasi ?? 0;
  const kalimat = result?.kalimat ?? "";
  const confidence = result?.confidence ?? 0;

  return (
    <div className="w-full max-w-2xl mx-auto mt-6 space-y-4">
      {/* Indikator koneksi */}
      <div className="flex items-center gap-2 text-sm">
        <span
          className={`w-2.5 h-2.5 rounded-full ${
            connected ? "bg-emerald-400" : "bg-red-500"
          }`}
        />
        <span className="text-slate-400">
          {connected ? "Terhubung ke server" : "Tidak terhubung"}
        </span>
      </div>

      {/* Status deteksi */}
      <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
        <p className="text-lg font-semibold text-slate-100">{status}</p>

        {confidence > 0 && (
          <div className="mt-2">
            <ProgressBar
              label="Stabil"
              percent={persenStabil}
              color="bg-cyan-400"
            />
          </div>
        )}

        {persenSpasi > 0 && (
          <div className="mt-2">
            <ProgressBar
              label="Spasi"
              percent={persenSpasi}
              color="bg-yellow-400"
            />
          </div>
        )}
      </div>

      {/* Kalimat terkumpul */}
      <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 min-h-[80px]">
        <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">
          Kalimat
        </p>
        <p className="text-2xl font-mono text-white break-words">
          {kalimat || <span className="text-slate-600">—</span>}
        </p>
      </div>


    </div>
  );
}

function ProgressBar({ label, percent, color }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-slate-400 w-12">{label}</span>
      <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
        <div
          className={`h-full ${color} transition-all duration-100`}
          style={{ width: `${Math.min(percent * 100, 100)}%` }}
        />
      </div>
      <span className="text-xs text-slate-400 w-10 text-right">
        {Math.round(percent * 100)}%
      </span>
    </div>
  );
}
