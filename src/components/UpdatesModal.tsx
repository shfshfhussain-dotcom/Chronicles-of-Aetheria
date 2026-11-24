import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Download, Sparkles, Upload, X } from 'lucide-react';
import { useFirebase } from './FirebaseProvider';

interface UpdatesModalProps {
  onClose: () => void;
}

export const UpdatesModal: React.FC<UpdatesModalProps> = ({ onClose }) => {
  const { systemConfig, systemUpdates } = useFirebase();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadPct, setDownloadPct] = useState(0);
  const [installedIds, setInstalledIds] = useState<string[]>([]);

  useEffect(() => {
    if (!downloadingId) return;
    const timer = window.setInterval(() => {
      setDownloadPct((prev) => {
        if (prev >= 100) {
          window.clearInterval(timer);
          setInstalledIds((cur) => (cur.includes(downloadingId) ? cur : [...cur, downloadingId]));
          setDownloadingId(null);
          return 100;
        }
        return Math.min(100, prev + 16);
      });
    }, 120);
    return () => window.clearInterval(timer);
  }, [downloadingId]);

  const startDownload = (id: string) => {
    setDownloadingId(id);
    setDownloadPct(8);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: 0.2 }}
        className="ornate-panel w-full max-w-2xl max-h-[84vh] rounded-sm flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#121824] border-b border-[#c89d54]/30">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#fde047]" />
            <h2 className="font-display font-bold text-lg text-[#f3ead8]">
              Realm Updates &amp; Patch Packages
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close Updates Panel"
            onClick={onClose}
            className="p-1.5 text-[#94a3b8] hover:text-[#f3ead8] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Active Latest Release Banner */}
          <div className="bg-[#141a24] border border-[#c89d54]/50 p-4 rounded-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-[#c89d54] text-[#0b0e14] rounded-sm">
                  {systemConfig.latestVersion}
                </span>
                <h3 className="font-display font-bold text-base text-[#fef08a] mt-1.5">
                  {systemConfig.latestUpdateTitle}
                </h3>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono-num">
                <span className="flex items-center gap-1 text-[#38bdf8]">
                  <Upload className="w-3.5 h-3.5" />
                  {systemConfig.uploadSizeMb} MB
                </span>
                <span className="flex items-center gap-1 text-[#4ade80]">
                  <Download className="w-3.5 h-3.5" />
                  {systemConfig.downloadSizeMb} MB
                </span>
              </div>
            </div>
            <p className="text-xs text-[#cbd5e1] leading-relaxed whitespace-pre-wrap">
              {systemConfig.latestUpdateMessage}
            </p>
            <div className="pt-1 flex items-center gap-3">
              {installedIds.includes('latest') ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4ade80]">
                  <CheckCircle2 className="w-4 h-4" />
                  Patch Package Applied ({systemConfig.downloadSizeMb} MB)
                </span>
              ) : downloadingId === 'latest' ? (
                <div className="w-full space-y-1">
                  <div className="flex justify-between text-[11px] font-mono-num text-[#38bdf8]">
                    <span>Downloading Patch ({systemConfig.downloadSizeMb} MB)...</span>
                    <span>{downloadPct}%</span>
                  </div>
                  <div className="h-2 bg-[#0b0e14] rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#38bdf8] transition-[width] duration-100"
                      style={{ width: `${downloadPct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => startDownload('latest')}
                  className="btn-sovereign px-4 py-1.5 text-[#0b0e14] font-display font-bold text-xs rounded-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Package ({systemConfig.downloadSizeMb} MB)</span>
                </button>
              )}
            </div>
          </div>

          {/* Archive of Admin-Published Updates */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#c89d54]">
              Release Dispatch Log
            </h4>
            {systemUpdates.length === 0 ? (
              <p className="text-xs text-[#94a3b8]">No additional dispatches archived yet.</p>
            ) : (
              systemUpdates.map((upd) => (
                <div
                  key={upd.id}
                  className="bg-[#111622] border border-[#1e293b] p-3.5 rounded-sm space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-display font-bold text-sm text-[#f3ead8]">
                      <span className="text-[#fde047]">{upd.version}</span> · {upd.title}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-mono-num">
                      <span className="text-[#38bdf8]">Upload {upd.uploadSizeMb} MB</span>
                      <span className="text-[#4ade80]">Download {upd.downloadSizeMb} MB</span>
                    </div>
                  </div>
                  <p className="text-xs text-[#cbd5e1] whitespace-pre-wrap">{upd.message}</p>
                  <div className="text-[10px] text-[#64748b] font-mono-num">
                    Published {new Date(upd.createdAtIso).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
