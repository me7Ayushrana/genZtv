import React, { useState } from 'react';
import { useProfileStore } from '../../store/useProfile';
import { UserPlus, Lock, ArrowLeft, ShieldAlert, ArrowRight, User } from 'lucide-react';

export const ProfileGate: React.FC = () => {
  const { profiles, hasLegacyData, createProfile, selectProfile } = useProfileStore();

  const [mode, setMode] = useState<'select' | 'create'>(profiles.length === 0 ? 'create' : 'select');
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);

  // Create form state
  const [nameInput, setNameInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');

  // Unlock form state
  const [unlockPin, setUnlockPin] = useState('');

  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedProfile = profiles.find((p) => p.id === selectedProfileId) || null;

  const sanitizePin = (value: string) => value.replace(/\D/g, '').slice(0, 4);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!nameInput.trim()) {
      setError('Please enter a profile name.');
      return;
    }
    if (pinInput.length !== 4) {
      setError('PIN must be exactly 4 digits.');
      return;
    }
    if (pinInput !== confirmPinInput) {
      setError('PINs do not match.');
      return;
    }

    setIsSubmitting(true);
    const res = await createProfile(nameInput, pinInput);
    setIsSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Could not create profile.');
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfile) return;
    setError('');

    if (unlockPin.length !== 4) {
      setError('Please enter your 4-digit PIN.');
      return;
    }

    setIsSubmitting(true);
    const res = await selectProfile(selectedProfile.id, unlockPin);
    setIsSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Incorrect PIN.');
      setUnlockPin('');
    }
  };

  return (
    <div className="min-h-screen w-screen bg-[#07070a] text-aether-text flex flex-col items-center justify-center p-6 font-sans select-none relative overflow-hidden">
      {/* Ambient background glow matching landing page */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-15%] left-[-10%] w-[50%] h-[50%] rounded-full bg-aether-primary/5 blur-[120px]" />
        <div className="absolute bottom-[-15%] right-[-10%] w-[55%] h-[55%] rounded-full bg-purple-500/5 blur-[140px]" />
      </div>

      <div className="relative z-10 w-full max-w-md flex flex-col gap-5">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-11 h-11 rounded-lg bg-aether-primary flex items-center justify-center shadow-lg shadow-aether-primary/20">
            <span className="text-white font-black text-base tracking-tighter">gZ</span>
          </div>
          <h1 className="text-2xl font-bold font-serif tracking-wide text-aether-text">
            genZtv Local Profiles
          </h1>
          <p className="text-xs text-aether-muted max-w-xs leading-relaxed">
            Pick a profile or create a new one to keep workspaces, notes, stats, bookmarks, and files separate.
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-[#0f0f15]/90 backdrop-blur-md border border-aether-border/20 rounded-xl shadow-2xl p-6 flex flex-col gap-4">
          {mode === 'create' ? (
            <>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-aether-primary" />
                  <h2 className="text-xs font-bold uppercase tracking-widest text-aether-text">
                    Create Profile
                  </h2>
                </div>
                {profiles.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('select');
                      setError('');
                    }}
                    className="text-[11px] text-aether-muted hover:text-aether-text flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3 h-3" /> Back
                  </button>
                )}
              </div>

              {hasLegacyData && (
                <div className="p-3 rounded-lg bg-aether-primary/10 border border-aether-primary/30 text-[11px] text-aether-text leading-relaxed">
                  Existing workspaces, notes, stats, bookmarks, and uploaded files were found in this browser. They will be moved into your first profile automatically.
                </div>
              )}

              <form onSubmit={handleCreate} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-aether-muted">
                    Profile Name
                  </span>
                  <input
                    type="text"
                    maxLength={32}
                    placeholder="e.g. Ayush, Study, Work"
                    value={nameInput}
                    onChange={(e) => {
                      setNameInput(e.target.value);
                      if (error) setError('');
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-black/40 border border-aether-border/30 text-aether-text focus:outline-none focus:border-aether-primary placeholder-aether-muted/60"
                    autoFocus
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-aether-muted">
                      4-Digit PIN
                    </span>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="••••"
                      value={pinInput}
                      onChange={(e) => {
                        setPinInput(sanitizePin(e.target.value));
                        if (error) setError('');
                      }}
                      className="w-full px-3 py-2 text-sm font-mono tracking-[0.4em] text-center rounded-lg bg-black/40 border border-aether-border/30 text-aether-text focus:outline-none focus:border-aether-primary placeholder-aether-muted/60"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-aether-muted">
                      Confirm PIN
                    </span>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="••••"
                      value={confirmPinInput}
                      onChange={(e) => {
                        setConfirmPinInput(sanitizePin(e.target.value));
                        if (error) setError('');
                      }}
                      className="w-full px-3 py-2 text-sm font-mono tracking-[0.4em] text-center rounded-lg bg-black/40 border border-aether-border/30 text-aether-text focus:outline-none focus:border-aether-primary placeholder-aether-muted/60"
                    />
                  </label>
                </div>

                {error && (
                  <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="mt-1 w-full py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg bg-aether-primary text-white hover:bg-aether-primary-hover disabled:opacity-50 transition-all flex items-center justify-center gap-1.5"
                >
                  {isSubmitting ? 'Creating...' : (
                    <>
                      Create &amp; Enter <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </form>
            </>
          ) : selectedProfile ? (
            <>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-aether-primary" />
                  <h2 className="text-xs font-bold uppercase tracking-widest text-aether-text">
                    Unlock Profile
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProfileId(null);
                    setUnlockPin('');
                    setError('');
                  }}
                  className="text-[11px] text-aether-muted hover:text-aether-text flex items-center gap-1"
                >
                  <ArrowLeft className="w-3 h-3" /> Back
                </button>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-lg bg-black/30 border border-white/5">
                <div className="w-10 h-10 rounded-full bg-aether-primary/20 border border-aether-primary/40 flex items-center justify-center text-aether-primary font-bold text-sm">
                  {selectedProfile.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-aether-text truncate">
                    {selectedProfile.name}
                  </div>
                  <div className="text-[10px] text-aether-muted font-mono">
                    Enter your 4-digit PIN to open
                  </div>
                </div>
              </div>

              <form onSubmit={handleUnlock} className="flex flex-col gap-3">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="••••"
                  value={unlockPin}
                  onChange={(e) => {
                    setUnlockPin(sanitizePin(e.target.value));
                    if (error) setError('');
                  }}
                  className="w-full px-3 py-3 text-lg font-mono tracking-[0.6em] text-center rounded-lg bg-black/40 border border-aether-border/30 text-aether-text focus:outline-none focus:border-aether-primary placeholder-aether-muted/50"
                  autoFocus
                />

                {error && (
                  <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg bg-aether-primary text-white hover:bg-aether-primary-hover disabled:opacity-50 transition-all flex items-center justify-center gap-1.5"
                >
                  {isSubmitting ? 'Checking...' : (
                    <>
                      Unlock <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-aether-primary" />
                  <h2 className="text-xs font-bold uppercase tracking-widest text-aether-text">
                    Select Profile
                  </h2>
                </div>
                <span className="text-[10px] font-mono text-aether-muted">
                  {profiles.length} local
                </span>
              </div>

              <div className="flex flex-col gap-2 max-h-60 overflow-y-auto pr-1">
                {profiles.map((profile) => (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => {
                      setSelectedProfileId(profile.id);
                      setUnlockPin('');
                      setError('');
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-lg bg-black/30 hover:bg-white/5 border border-white/10 hover:border-aether-primary/40 transition-all text-left group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-aether-primary/15 border border-aether-primary/30 flex items-center justify-center text-aether-primary font-bold text-sm flex-shrink-0">
                        {profile.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-aether-text truncate group-hover:text-aether-primary transition-colors">
                          {profile.name}
                        </div>
                        <div className="text-[10px] text-aether-muted font-mono">
                          Created {new Date(profile.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                    <Lock className="w-3.5 h-3.5 text-aether-muted group-hover:text-aether-primary flex-shrink-0" />
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setMode('create');
                  setNameInput('');
                  setPinInput('');
                  setConfirmPinInput('');
                  setError('');
                }}
                className="w-full py-2.5 text-xs font-bold rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-aether-text transition-colors flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" /> Create New Profile
              </button>
            </>
          )}
        </div>

        {/* Mandatory honest local-only notice */}
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-amber-500/5 border border-amber-500/20 text-[11px] text-amber-200/80 leading-relaxed">
          <ShieldAlert className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
          <span>
            Local to this browser only — profiles and PIN hashes are stored in your device&apos;s browser storage to separate data. This is <strong>not</strong> secure login or cloud authentication.
          </span>
        </div>
      </div>
    </div>
  );
};
