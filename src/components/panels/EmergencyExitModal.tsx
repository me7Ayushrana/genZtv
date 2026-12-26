import React, { useState, useEffect, useRef } from 'react';
import { ShieldAlert, ArrowLeft, LogOut, Clock } from 'lucide-react';

interface EmergencyExitModalProps {
  onCancel: () => void;
  onConfirmExit: (reason: string) => void;
}

const WAIT_SECONDS = 30;
const MIN_REASON_LENGTH = 5;

export const EmergencyExitModal: React.FC<EmergencyExitModalProps> = ({
  onCancel,
  onConfirmExit,
}) => {
  const [reason, setReason] = useState('');
  const unlockAtRef = useRef<number>(Date.now() + WAIT_SECONDS * 1000);
  const [secondsLeft, setSecondsLeft] = useState<number>(WAIT_SECONDS);

  useEffect(() => {
    const update = () => {
      const remaining = Math.max(0, Math.ceil((unlockAtRef.current - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };
    update();
    const interval = window.setInterval(update, 250);
    return () => window.clearInterval(interval);
  }, []);

  const trimmedReason = reason.trim();
  const canConfirm = secondsLeft === 0 && trimmedReason.length >= MIN_REASON_LENGTH;

  return (
    <div className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <div className="w-full max-w-md bg-aether-surface border border-red-500/40 rounded-xl shadow-2xl p-6 flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center flex-shrink-0">
            <ShieldAlert className="w-5 h-5 text-red-400" />
          </div>
          <div>
            <h2 className="text-base font-bold text-aether-text">Emergency Exit Focus</h2>
            <p className="text-xs text-aether-muted mt-0.5 leading-relaxed">
              Ending your focus block early requires a short reason and a 30-second wait. This will be logged in your Weekly Report.
            </p>
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-aether-muted">
            Reason for exiting early (min {MIN_REASON_LENGTH} characters)
          </span>
          <textarea
            rows={3}
            maxLength={240}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Urgent phone call, feeling unwell, need to wrap up..."
            className="w-full px-3 py-2 text-xs rounded-lg bg-black/40 border border-aether-border/30 text-aether-text placeholder-aether-muted/60 focus:outline-none focus:border-red-400 resize-none"
            autoFocus
          />
          <div className="flex justify-between text-[10px] text-aether-muted font-mono">
            <span>
              {trimmedReason.length < MIN_REASON_LENGTH
                ? `Type ${MIN_REASON_LENGTH - trimmedReason.length} more character(s)`
                : 'Reason ready'}
            </span>
            <span>{trimmedReason.length}/240</span>
          </div>
        </label>

        <div className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-black/30 border border-white/10 text-xs">
          <span className="flex items-center gap-1.5 text-aether-muted">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            Cooldown remaining
          </span>
          <span className={`font-mono font-bold ${secondsLeft === 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
            {secondsLeft === 0 ? 'Unlocked' : `${secondsLeft}s`}
          </span>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 px-3 text-xs font-bold rounded-lg bg-aether-primary text-black hover:bg-aether-primary-hover transition-colors flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Focus
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => onConfirmExit(trimmedReason)}
            className="flex-1 py-2.5 px-3 text-xs font-bold rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            {secondsLeft > 0 ? `Wait ${secondsLeft}s` : 'Confirm Exit'}
          </button>
        </div>

        <p className="text-[10px] text-aether-muted/70 text-center">
          Closing the browser tab is never blocked if you have a real emergency.
        </p>
      </div>
    </div>
  );
};
