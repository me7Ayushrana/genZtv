import React, { useState, useEffect } from 'react';
import { useProfileStore } from '../../store/useProfile';
import { UserPlus, Lock, ArrowLeft, ShieldAlert, ArrowRight, User, X } from 'lucide-react';

export const ProfileGate: React.FC = () => {
  const { profiles, hasLegacyData, createProfile, selectProfile } = useProfileStore();

  const [mode, setMode] = useState<'select' | 'create'>(profiles.length === 0 ? 'create' : 'select');
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [minimized, setMinimized] = useState(false);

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

  const handleCloseOrBack = () => {
    setError('');
    if (selectedProfileId) {
      setSelectedProfileId(null);
      setUnlockPin('');
      return;
    }
    if (mode === 'create' && profiles.length > 0) {
      setMode('select');
      return;
    }
    setMinimized(true);
  };

  useEffect(() => {
    if (minimized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseOrBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minimized, selectedProfileId, mode, profiles.length]);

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
    <div className="min-h-screen w-screen bg-[#07070b] text-white flex flex-col items-center justify-center p-6 font-sans select-none relative overflow-hidden">
      {/* Rich warm + crimson + violet ambient atmosphere matching genZtv */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div
          className="scene-lamp-glow absolute top-[18%] left-[22%] w-[46%] h-[46%] rounded-full blur-[120px]"
          style={{
            background: 'radial-gradient(circle, rgba(229,9,20,0.22) 0%, transparent 72%)',
          }}
        />
        <div
          className="scene-screen-glow absolute bottom-[10%] right-[18%] w-[52%] h-[52%] rounded-full blur-[140px]"
          style={{
            background: 'radial-gradient(circle, rgba(139,92,246,0.24) 0%, rgba(255,160,80,0.08) 55%, transparent 80%)',
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.6) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
      </div>

      {/* Minimized state after pressing × or Escape */}
      {minimized ? (
        <div className="relative z-10 flex flex-col items-center gap-5 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#e50914] flex items-center justify-center shadow-lg shadow-[#e50914]/30">
            <span className="text-white font-black text-base tracking-tighter">gZ</span>
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold font-serif text-white tracking-tight">genZtv</h1>
            <p className="text-xs text-zinc-400">Your local profiles are locked safely.</p>
          </div>
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="px-5 py-2.5 rounded-lg bg-[#e50914] hover:bg-[#ff1f2d] text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-[#e50914]/25 transition-all hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <User className="w-3.5 h-3.5" aria-hidden="true" />
            Open Profiles
          </button>
        </div>
      ) : (
        <div className="relative z-10 w-full max-w-md flex flex-col gap-5">
          {/* Brand Header */}
          <div className="flex flex-col items-center text-center gap-2.5">
            <div className="w-11 h-11 rounded-xl bg-[#e50914] flex items-center justify-center shadow-lg shadow-[#e50914]/30">
              <span className="text-white font-black text-base tracking-tighter">gZ</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-serif tracking-wide text-white">
              genZtv Local Profiles
            </h1>
            <p className="text-xs text-zinc-300 max-w-xs leading-relaxed">
              Pick a profile or create a new one to keep workspaces, notes, stats, bookmarks, and files separate.
            </p>
          </div>

          {/* Main Card */}
          <div className="relative bg-[#12121a]/92 backdrop-blur-xl border border-white/15 rounded-2xl shadow-2xl p-6 flex flex-col gap-4">
            {/* Close / Minimize × button */}
            <button
              type="button"
              onClick={handleCloseOrBack}
              aria-label={selectedProfileId || (mode === 'create' && profiles.length > 0) ? 'Go back' : 'Minimize profile screen'}
              title={selectedProfileId || (mode === 'create' && profiles.length > 0) ? 'Back (Esc)' : 'Minimize (Esc)'}
              className="absolute top-3.5 right-3.5 w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e50914]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>

            {mode === 'create' ? (
              <>
                <div className="flex items-center justify-between border-b border-white/10 pb-3 pr-8">
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-[#ff4d57]" aria-hidden="true" />
                    <h2 className="text-xs font-bold uppercase tracking-widest text-white">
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
                      className="text-[11px] text-zinc-300 hover:text-white flex items-center gap-1 transition-colors"
                    >
                      <ArrowLeft className="w-3 h-3" aria-hidden="true" /> Back
                    </button>
                  )}
                </div>

                {hasLegacyData && (
                  <div className="p-3 rounded-lg bg-[#e50914]/15 border border-[#e50914]/35 text-[11px] text-zinc-100 leading-relaxed">
                    Existing workspaces, notes, stats, bookmarks, and uploaded files were found in this browser. They will be moved into your first profile automatically.
                  </div>
                )}

                <form onSubmit={handleCreate} className="flex flex-col gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300">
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
                      className="w-full px-3 py-2 text-sm rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-[#e50914] placeholder-zinc-500"
                      autoFocus
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300">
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
                        className="w-full px-3 py-2 text-sm font-mono tracking-[0.4em] text-center rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-[#e50914] placeholder-zinc-500"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300">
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
                        className="w-full px-3 py-2 text-sm font-mono tracking-[0.4em] text-center rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-[#e50914] placeholder-zinc-500"
                      />
                    </label>
                  </div>

                  {error && (
                    <p role="alert" className="text-xs text-red-200 bg-red-500/15 border border-red-500/35 rounded-lg px-3 py-2">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="mt-1 w-full py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg bg-[#e50914] text-white hover:bg-[#ff1f2d] disabled:opacity-50 transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-[#e50914]/20"
                  >
                    {isSubmitting ? 'Creating...' : (
                      <>
                        Create &amp; Enter <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </form>
              </>
            ) : selectedProfile ? (
              <>
                <div className="flex items-center justify-between border-b border-white/10 pb-3 pr-8">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#ff4d57]" aria-hidden="true" />
                    <h2 className="text-xs font-bold uppercase tracking-widest text-white">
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
                    className="text-[11px] text-zinc-300 hover:text-white flex items-center gap-1 transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3" aria-hidden="true" /> Back
                  </button>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/10">
                  <div className="w-10 h-10 rounded-full bg-[#e50914]/20 border border-[#e50914]/45 flex items-center justify-center text-[#ff6b74] font-bold text-sm">
                    {selectedProfile.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {selectedProfile.name}
                    </div>
                    <div className="text-[11px] text-zinc-400">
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
                    className="w-full px-3 py-3 text-lg font-mono tracking-[0.6em] text-center rounded-lg bg-black/50 border border-white/15 text-white focus:outline-none focus:border-[#e50914] placeholder-zinc-500"
                    autoFocus
                  />

                  {error && (
                    <p role="alert" className="text-xs text-red-200 bg-red-500/15 border border-red-500/35 rounded-lg px-3 py-2">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg bg-[#e50914] text-white hover:bg-[#ff1f2d] disabled:opacity-50 transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-[#e50914]/20"
                  >
                    {isSubmitting ? 'Checking...' : (
                      <>
                        Unlock <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-white/10 pb-3 pr-8">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-[#ff4d57]" aria-hidden="true" />
                    <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                      Select Profile
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400">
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
                      className="w-full flex items-center justify-between p-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-[#e50914]/50 transition-all text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e50914]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[#e50914]/20 border border-[#e50914]/40 flex items-center justify-center text-[#ff6b74] font-bold text-sm flex-shrink-0">
                          {profile.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate group-hover:text-[#ff6b74] transition-colors">
                            {profile.name}
                          </div>
                          <div className="text-[11px] text-zinc-400 font-mono">
                            Created {new Date(profile.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      <Lock className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#ff6b74] flex-shrink-0 transition-colors" aria-hidden="true" />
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
                  className="w-full py-2.5 text-xs font-semibold rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e50914]"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" /> Create New Profile
                </button>
              </>
            )}
          </div>

          {/* Mandatory honest local-only notice */}
          <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-100 leading-relaxed">
            <ShieldAlert className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Local to this browser only — profiles and PIN hashes are stored in your device&apos;s browser storage to separate data. This is <strong>not</strong> secure login or cloud authentication.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
