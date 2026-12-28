import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Brain,
  Sparkles,
  BookOpen,
  Plus,
  Trash2,
  Check,
  Loader2,
  AlertTriangle,
  ShieldCheck,
  RotateCw,
  Edit3,
  Search,
} from 'lucide-react';
import {
  useFlashcardsStore,
  DAILY_AI_FLASHCARD_LIMIT,
  MAX_AI_INPUT_CHARS,
  type Flashcard,
} from '../../store/useFlashcards';
import { useWorkspaceStore } from '../../store/useWorkspace';
import { formatIntervalPreview, type ReviewRating } from '../../utils/sm2';
import { htmlToPlainText, extractTextFromPdfBlob } from '../../utils/textExtract';
import { getFileBlob } from '../../utils/db';

interface FlashcardsModalProps {
  onClose: () => void;
}

type TabId = 'review' | 'library' | 'generate';

interface DraftItem {
  id: string;
  selected: boolean;
  front: string;
  back: string;
  hint: string;
}

interface SourceOption {
  id: string;
  kind: 'note' | 'pdf';
  label: string;
  workspaceName: string;
  noteHtml?: string;
  pdfStorageKey?: string;
}

export const FlashcardsModal: React.FC<FlashcardsModalProps> = ({ onClose }) => {
  const {
    cards,
    addCards,
    updateCard,
    deleteCard,
    reviewCard,
    getDueCards,
    getRemainingAiUses,
    recordAiUsage,
  } = useFlashcardsStore();
  const workspaces = useWorkspaceStore((s) => s.workspaces);

  const [tab, setTab] = useState<TabId>(() => (getDueCards().length > 0 ? 'review' : 'generate'));
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // Review state
  const [showAnswer, setShowAnswer] = useState(false);
  const dueCards = useMemo(() => getDueCards(), [cards]);
  const activeReviewCard = dueCards[0] || null;

  // Library state
  const [libSearch, setLibSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFront, setEditFront] = useState('');
  const [editBack, setEditBack] = useState('');
  const [editHint, setEditHint] = useState('');
  const [manualFront, setManualFront] = useState('');
  const [manualBack, setManualBack] = useState('');
  const [manualHint, setManualHint] = useState('');
  const [manualDeck, setManualDeck] = useState('General');
  const [showManualForm, setShowManualForm] = useState(false);

  // AI Generation state
  const [selectedSourceId, setSelectedSourceId] = useState<string>('paste');
  const [sourceText, setSourceText] = useState('');
  const [sourceTitle, setSourceTitle] = useState('Study Notes');
  const [deckName, setDeckName] = useState('General');
  const [cardCount, setCardCount] = useState(8);
  const [extracting, setExtracting] = useState(false);
  const [extractNote, setExtractNote] = useState<string | null>(null);
  const [aiConsent, setAiConsent] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const remainingAiUses = getRemainingAiUses();

  // Gather available Notes tiles and local PDFs across all workspaces
  const sourceOptions = useMemo<SourceOption[]>(() => {
    const opts: SourceOption[] = [];
    for (const ws of workspaces) {
      for (const tile of ws.tiles) {
        if (tile.type === 'note' && tile.settings.noteContent) {
          opts.push({
            id: `note-${tile.id}`,
            kind: 'note',
            label: tile.title,
            workspaceName: ws.name,
            noteHtml: tile.settings.noteContent,
          });
        }
        if (tile.type === 'pdf' && tile.contentUrl?.startsWith('local-file:')) {
          opts.push({
            id: `pdf-tile-${tile.id}`,
            kind: 'pdf',
            label: tile.title,
            workspaceName: ws.name,
            pdfStorageKey: tile.contentUrl.substring('local-file:'.length),
          });
        }
        if (tile.type === 'file' && Array.isArray(tile.settings.files)) {
          for (const f of tile.settings.files) {
            if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) {
              opts.push({
                id: `pdf-file-${tile.id}-${f.id}`,
                kind: 'pdf',
                label: f.name,
                workspaceName: ws.name,
                pdfStorageKey: `file-data-${tile.id}-${f.id}`,
              });
            }
          }
        }
      }
    }
    return opts;
  }, [workspaces]);

  useEffect(() => {
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (tab === 'review' && activeReviewCard) {
        const activeEl = document.activeElement as HTMLElement | null;
        const tag = (activeEl?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        if ((e.key === ' ' || e.key === 'Enter') && !showAnswer) {
          e.preventDefault();
          setShowAnswer(true);
        } else if (showAnswer) {
          const map: Record<string, ReviewRating> = {
            '1': 'again',
            '2': 'hard',
            '3': 'good',
            '4': 'easy',
          };
          if (map[e.key]) {
            e.preventDefault();
            handleRate(map[e.key]);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, tab, activeReviewCard, showAnswer]);

  const handleRate = (rating: ReviewRating) => {
    if (!activeReviewCard) return;
    reviewCard(activeReviewCard.id, rating);
    setShowAnswer(false);
  };

  const handleSelectSource = async (id: string) => {
    setSelectedSourceId(id);
    setExtractNote(null);
    setAiError(null);
    setSaveNotice(null);
    setAiConsent(false);

    if (id === 'paste') {
      setSourceTitle('Custom Notes');
      return;
    }

    const opt = sourceOptions.find((o) => o.id === id);
    if (!opt) return;
    setSourceTitle(opt.label);
    setDeckName(opt.label.slice(0, 32) || 'General');

    if (opt.kind === 'note') {
      const text = htmlToPlainText(opt.noteHtml).slice(0, MAX_AI_INPUT_CHARS);
      setSourceText(text);
      if (!text) {
        setExtractNote('This note appears empty. Add text or paste study material below.');
      }
      return;
    }

    if (opt.kind === 'pdf' && opt.pdfStorageKey) {
      setExtracting(true);
      try {
        const blob = await getFileBlob(opt.pdfStorageKey);
        if (!blob) {
          setExtractNote('Could not find this PDF in local browser storage.');
          setSourceText('');
        } else {
          const extracted = (await extractTextFromPdfBlob(blob)).slice(0, MAX_AI_INPUT_CHARS);
          setSourceText(extracted);
          if (extracted.length < 40) {
            setExtractNote(
              'Little or no selectable text was found (this PDF may be scanned or use custom font encoding). Paste the key text below to generate cards.'
            );
          } else {
            setExtractNote(`Extracted ${extracted.length.toLocaleString()} characters from "${opt.label}". Review/edit before sending.`);
          }
        }
      } catch {
        setExtractNote('Could not read this PDF automatically. Paste text below instead.');
      } finally {
        setExtracting(false);
      }
    }
  };

  const handleGenerate = async () => {
    setAiError(null);
    setSaveNotice(null);

    if (!aiConsent) {
      setAiError('Please check the consent box before sending content to the AI service.');
      return;
    }
    if (remainingAiUses <= 0) {
      setAiError(`Daily AI limit reached (${DAILY_AI_FLASHCARD_LIMIT}/day). Come back tomorrow or add cards manually.`);
      return;
    }
    const trimmed = sourceText.trim();
    if (trimmed.length < 20) {
      setAiError('Enter at least 20 characters of study material.');
      return;
    }

    setIsGenerating(true);
    try {
      const res = await fetch('/api/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: trimmed.slice(0, MAX_AI_INPUT_CHARS),
          count: cardCount,
          consent: true,
          sourceTitle,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        cards?: Array<{ front: string; back: string; hint?: string }>;
        error?: string;
      };

      if (!res.ok) {
        setAiError(
          data.error ||
            (res.status === 404
              ? 'AI endpoint (/api/flashcards) is only available when deployed with serverless functions (e.g., Vercel). You can add & review flashcards manually anytime.'
              : `Failed to generate flashcards (${res.status}).`)
        );
        return;
      }

      if (!Array.isArray(data.cards) || data.cards.length === 0) {
        setAiError('No flashcards were returned. Try editing or shortening the text.');
        return;
      }

      recordAiUsage();
      setDrafts(
        data.cards.map((c, idx) => ({
          id: `draft-${Date.now()}-${idx}`,
          selected: true,
          front: c.front,
          back: c.back,
          hint: c.hint || '',
        }))
      );
      setAiConsent(false);
    } catch {
      setAiError(
        'Could not reach /api/flashcards. Check your connection or add flashcards manually in the Library tab.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveDrafts = () => {
    const chosen = drafts.filter((d) => d.selected && d.front.trim() && d.back.trim());
    if (chosen.length === 0) return;
    const saved = addCards(
      chosen.map((d) => ({
        front: d.front,
        back: d.back,
        hint: d.hint,
        deck: deckName || 'General',
        sourceTitle,
      }))
    );
    setDrafts([]);
    setSaveNotice(`Saved ${saved} flashcard(s) to "${deckName || 'General'}".`);
  };

  const filteredCards = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.front.toLowerCase().includes(q) ||
        c.back.toLowerCase().includes(q) ||
        c.deck.toLowerCase().includes(q)
    );
  }, [cards, libSearch]);

  const startEdit = (card: Flashcard) => {
    setEditingId(card.id);
    setEditFront(card.front);
    setEditBack(card.back);
    setEditHint(card.hint || '');
  };

  const saveEdit = (id: string) => {
    if (!editFront.trim() || !editBack.trim()) return;
    updateCard(id, {
      front: editFront.trim(),
      back: editBack.trim(),
      hint: editHint.trim() || undefined,
    });
    setEditingId(null);
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualFront.trim() || !manualBack.trim()) return;
    addCards([
      {
        front: manualFront,
        back: manualBack,
        hint: manualHint,
        deck: manualDeck || 'General',
        sourceTitle: 'Manual',
      },
    ]);
    setManualFront('');
    setManualBack('');
    setManualHint('');
    setShowManualForm(false);
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="flashcards-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-aether-surface border border-aether-border/50 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-aether-border/30 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-aether-primary/15 border border-aether-primary/30 flex items-center justify-center flex-shrink-0">
              <Brain className="w-4 h-4 text-aether-primary" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="flashcards-modal-title" className="text-sm font-semibold text-aether-text truncate">
                Flashcards &amp; Spaced Repetition
              </h2>
              <p className="text-[11px] text-aether-muted truncate">
                {dueCards.length} due now · {cards.length} total saved
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close flashcards"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Flashcards views"
          className="px-5 pt-3 pb-2 border-b border-aether-border/25 flex items-center gap-1.5 flex-shrink-0"
        >
          {[
            { id: 'review' as const, label: `Review (${dueCards.length})`, icon: RotateCw },
            { id: 'generate' as const, label: 'AI Generate', icon: Sparkles },
            { id: 'library' as const, label: `Library (${cards.length})`, icon: BookOpen },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                  active
                    ? 'bg-aether-text/[0.12] text-aether-text'
                    : 'text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.05]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin p-5">
          {/* REVIEW TAB */}
          {tab === 'review' && (
            <div className="flex flex-col items-center gap-4 py-2">
              {!activeReviewCard ? (
                <div className="text-center py-10 space-y-3 max-w-sm">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
                    <Check className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                  </div>
                  <h3 className="text-sm font-semibold text-aether-text">All caught up</h3>
                  <p className="text-xs text-aether-muted leading-relaxed">
                    {cards.length === 0
                      ? 'Create flashcards manually or generate editable drafts from your notes and PDFs.'
                      : 'No cards are due right now. Come back when your next SM-2 review opens.'}
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setTab('generate')}
                      className="px-3.5 py-2 rounded-lg bg-aether-primary hover:bg-aether-primary-hover text-white text-xs font-medium transition-colors"
                    >
                      Generate from Notes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTab('library');
                        setShowManualForm(true);
                      }}
                      className="px-3.5 py-2 rounded-lg border border-aether-border/60 text-aether-text hover:bg-aether-text/[0.06] text-xs font-medium transition-colors"
                    >
                      Add Manually
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="w-full flex items-center justify-between text-[11px] text-aether-muted">
                    <span>Deck: <strong className="text-aether-text">{activeReviewCard.deck}</strong></span>
                    <span className="font-mono">{dueCards.length} remaining</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAnswer((prev) => !prev)}
                    className="w-full min-h-[200px] p-6 rounded-2xl bg-aether-bg/50 border border-aether-border/50 hover:border-aether-border/80 flex flex-col items-center justify-center text-center gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                  >
                    <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-aether-muted">
                      {showAnswer ? 'Answer' : 'Question'}
                    </span>
                    <p className="text-base font-medium text-aether-text leading-relaxed whitespace-pre-wrap">
                      {showAnswer ? activeReviewCard.back : activeReviewCard.front}
                    </p>
                    {!showAnswer && activeReviewCard.hint && (
                      <p className="text-xs text-aether-muted italic mt-1">
                        Hint: {activeReviewCard.hint}
                      </p>
                    )}
                    {!showAnswer && (
                      <span className="text-[11px] text-aether-muted/75 mt-2">
                        Click or press Space to reveal answer
                      </span>
                    )}
                  </button>

                  {showAnswer && (
                    <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          ['again', 'Again', '1', 'bg-red-500/15 border-red-500/35 text-red-200 hover:bg-red-500/25'],
                          ['hard', 'Hard', '2', 'bg-amber-500/15 border-amber-500/35 text-amber-200 hover:bg-amber-500/25'],
                          ['good', 'Good', '3', 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200 hover:bg-emerald-500/25'],
                          ['easy', 'Easy', '4', 'bg-sky-500/15 border-sky-500/35 text-sky-200 hover:bg-sky-500/25'],
                        ] as const
                      ).map(([rating, label, shortcut, cls]) => (
                        <button
                          key={rating}
                          type="button"
                          onClick={() => handleRate(rating)}
                          className={`py-2.5 px-2 rounded-lg border text-xs font-semibold flex flex-col items-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${cls}`}
                        >
                          <span>
                            {label} <kbd className="font-mono text-[10px] opacity-70">[{shortcut}]</kbd>
                          </span>
                          <span className="text-[10px] font-mono opacity-80">
                            {formatIntervalPreview(activeReviewCard, rating)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* AI GENERATE TAB */}
          {tab === 'generate' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                <span className="text-aether-muted">
                  Choose a note, uploaded PDF, or paste study text.
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-aether-text/[0.06] border border-aether-border/40 text-aether-text">
                  {remainingAiUses} / {DAILY_AI_FLASHCARD_LIMIT} AI runs left today
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="fc-source" className="text-[10px] font-semibold uppercase tracking-wider text-aether-muted">
                    Source
                  </label>
                  <select
                    id="fc-source"
                    value={selectedSourceId}
                    onChange={(e) => handleSelectSource(e.target.value)}
                    className="w-full bg-aether-bg/60 border border-aether-border/50 rounded-lg px-2.5 py-2 text-xs text-aether-text focus:outline-none focus:border-aether-primary"
                  >
                    <option value="paste">Paste custom text</option>
                    {sourceOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        [{opt.kind.toUpperCase()}] {opt.label} — {opt.workspaceName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="fc-count" className="text-[10px] font-semibold uppercase tracking-wider text-aether-muted">
                    Cards
                  </label>
                  <select
                    id="fc-count"
                    value={cardCount}
                    onChange={(e) => setCardCount(parseInt(e.target.value, 10))}
                    className="w-full bg-aether-bg/60 border border-aether-border/50 rounded-lg px-2.5 py-2 text-xs text-aether-text focus:outline-none focus:border-aether-primary"
                  >
                    <option value={5}>5 cards</option>
                    <option value={8}>8 cards</option>
                    <option value={12}>12 cards</option>
                    <option value={15}>15 cards</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="fc-text" className="text-[10px] font-semibold uppercase tracking-wider text-aether-muted">
                    Study Text Preview (Editable)
                  </label>
                  <span className="text-[10px] font-mono text-aether-muted">
                    {sourceText.length.toLocaleString()} / {MAX_AI_INPUT_CHARS.toLocaleString()} chars
                  </span>
                </div>
                <textarea
                  id="fc-text"
                  rows={5}
                  maxLength={MAX_AI_INPUT_CHARS}
                  value={sourceText}
                  onChange={(e) => {
                    setSourceText(e.target.value);
                    setAiConsent(false);
                  }}
                  placeholder={extracting ? 'Extracting text...' : 'Paste or edit notes / PDF excerpts here...'}
                  className="w-full bg-aether-bg/60 border border-aether-border/50 rounded-lg p-3 text-xs text-aether-text placeholder-aether-muted/60 focus:outline-none focus:border-aether-primary resize-y"
                />
                {extractNote && (
                  <p className="text-[11px] text-aether-muted">{extractNote}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="fc-deck" className="text-[10px] font-semibold uppercase tracking-wider text-aether-muted">
                  Save to Deck
                </label>
                <input
                  id="fc-deck"
                  type="text"
                  maxLength={40}
                  value={deckName}
                  onChange={(e) => setDeckName(e.target.value)}
                  className="w-full sm:w-64 bg-aether-bg/60 border border-aether-border/50 rounded-lg px-2.5 py-1.5 text-xs text-aether-text focus:outline-none focus:border-aether-primary"
                />
              </div>

              {/* Explicit Privacy & Consent Gate */}
              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-100 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={aiConsent}
                  onChange={(e) => setAiConsent(e.target.checked)}
                  className="mt-0.5 accent-emerald-500 w-4 h-4 flex-shrink-0"
                />
                <span className="leading-relaxed">
                  <ShieldCheck className="w-3.5 h-3.5 inline mr-1 text-emerald-400" aria-hidden="true" />
                  I consent to sending the <strong>{sourceText.trim().length.toLocaleString()} characters</strong> above to genZtv&rsquo;s server-side AI endpoint (<code>/api/flashcards</code>) to draft flashcards. No API keys are stored in the browser.
                </span>
              </label>

              {aiError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200"
                >
                  <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{aiError}</span>
                </div>
              )}

              {saveNotice && (
                <div
                  role="status"
                  className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200"
                >
                  <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" aria-hidden="true" />
                  <span>{saveNotice}</span>
                </div>
              )}

              {!isOnline && (
                <div
                  role="status"
                  className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200"
                >
                  <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    You are offline. AI flashcard generation requires internet — you can still review saved cards and add new ones manually in the <strong>Library</strong> tab.
                  </span>
                </div>
              )}

              <button
                type="button"
                disabled={!isOnline || isGenerating || extracting || !aiConsent || remainingAiUses <= 0 || sourceText.trim().length < 20}
                onClick={handleGenerate}
                className="w-full min-h-[40px] px-4 py-2 rounded-lg bg-aether-primary hover:bg-aether-primary-hover disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> Generating Draft Cards...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" aria-hidden="true" /> Consent &amp; Generate Flashcards
                  </>
                )}
              </button>

              {/* Editable Draft Review Before Saving */}
              {drafts.length > 0 && (
                <div className="pt-4 border-t border-aether-border/35 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-aether-text">
                      Review &amp; Edit Drafts ({drafts.filter((d) => d.selected).length}/{drafts.length} selected)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setDrafts([])}
                      className="text-[11px] text-aether-muted hover:text-red-400 transition-colors"
                    >
                      Discard all
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-72 overflow-y-auto scrollbar-thin pr-1">
                    {drafts.map((d, idx) => (
                      <div
                        key={d.id}
                        className="p-3 rounded-xl bg-aether-bg/50 border border-aether-border/40 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[11px] text-aether-muted cursor-pointer">
                            <input
                              type="checkbox"
                              checked={d.selected}
                              onChange={(e) =>
                                setDrafts((prev) =>
                                  prev.map((item) =>
                                    item.id === d.id ? { ...item, selected: e.target.checked } : item
                                  )
                                )
                              }
                              className="accent-aether-primary"
                            />
                            <span>Card {idx + 1}</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setDrafts((prev) => prev.filter((item) => item.id !== d.id))}
                            aria-label={`Remove draft card ${idx + 1}`}
                            className="p-1 text-aether-muted hover:text-red-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={d.front}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((item) =>
                                item.id === d.id ? { ...item, front: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Question / Front"
                          className="w-full bg-aether-surface/70 border border-aether-border/40 rounded px-2.5 py-1.5 text-xs text-aether-text focus:outline-none focus:border-aether-primary"
                        />
                        <textarea
                          rows={2}
                          value={d.back}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((item) =>
                                item.id === d.id ? { ...item, back: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Answer / Back"
                          className="w-full bg-aether-surface/70 border border-aether-border/40 rounded px-2.5 py-1.5 text-xs text-aether-text focus:outline-none focus:border-aether-primary resize-none"
                        />
                        <input
                          type="text"
                          value={d.hint}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((item) =>
                                item.id === d.id ? { ...item, hint: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Optional hint"
                          className="w-full bg-aether-surface/50 border border-aether-border/30 rounded px-2.5 py-1 text-[11px] text-aether-muted focus:outline-none focus:border-aether-primary"
                        />
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={drafts.filter((d) => d.selected && d.front.trim() && d.back.trim()).length === 0}
                    onClick={handleSaveDrafts}
                    className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" /> Save Selected Flashcards
                  </button>
                </div>
              )}
            </div>
          )}

          {/* LIBRARY TAB */}
          {tab === 'library' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <div className="flex-1 relative">
                  <Search className="w-3.5 h-3.5 text-aether-muted absolute left-2.5 top-2.5" aria-hidden="true" />
                  <input
                    type="text"
                    value={libSearch}
                    onChange={(e) => setLibSearch(e.target.value)}
                    placeholder="Search flashcards or decks..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-aether-bg/60 border border-aether-border/50 text-xs text-aether-text placeholder-aether-muted/70 focus:outline-none focus:border-aether-primary"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowManualForm((prev) => !prev)}
                  className="px-3 py-1.5 rounded-lg bg-aether-primary hover:bg-aether-primary-hover text-white text-xs font-medium flex items-center gap-1 flex-shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" /> New Card
                </button>
              </div>

              {showManualForm && (
                <form
                  onSubmit={handleAddManual}
                  className="p-3.5 rounded-xl bg-aether-bg/50 border border-aether-border/50 space-y-2"
                >
                  <div className="text-[11px] font-semibold text-aether-text">Add Flashcard Manually</div>
                  <input
                    type="text"
                    required
                    value={manualFront}
                    onChange={(e) => setManualFront(e.target.value)}
                    placeholder="Front (question / prompt)"
                    className="w-full bg-aether-surface/70 border border-aether-border/40 rounded px-2.5 py-1.5 text-xs text-aether-text focus:outline-none focus:border-aether-primary"
                  />
                  <textarea
                    rows={2}
                    required
                    value={manualBack}
                    onChange={(e) => setManualBack(e.target.value)}
                    placeholder="Back (answer)"
                    className="w-full bg-aether-surface/70 border border-aether-border/40 rounded px-2.5 py-1.5 text-xs text-aether-text focus:outline-none focus:border-aether-primary resize-none"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={manualHint}
                      onChange={(e) => setManualHint(e.target.value)}
                      placeholder="Hint (optional)"
                      className="bg-aether-surface/60 border border-aether-border/35 rounded px-2.5 py-1 text-[11px] text-aether-text focus:outline-none focus:border-aether-primary"
                    />
                    <input
                      type="text"
                      value={manualDeck}
                      onChange={(e) => setManualDeck(e.target.value)}
                      placeholder="Deck name"
                      className="bg-aether-surface/60 border border-aether-border/35 rounded px-2.5 py-1 text-[11px] text-aether-text focus:outline-none focus:border-aether-primary"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowManualForm(false)}
                      className="px-2.5 py-1 rounded text-xs text-aether-muted hover:text-aether-text"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 rounded bg-aether-primary hover:bg-aether-primary-hover text-white text-xs font-medium"
                    >
                      Save Card
                    </button>
                  </div>
                </form>
              )}

              {filteredCards.length === 0 ? (
                <div className="py-10 text-center text-xs text-aether-muted">
                  No flashcards yet. Add one manually or generate drafts in the AI Generate tab.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredCards.map((card) => (
                    <div
                      key={card.id}
                      className="p-3 rounded-xl bg-aether-bg/45 border border-aether-border/35 space-y-1.5"
                    >
                      {editingId === card.id ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editFront}
                            onChange={(e) => setEditFront(e.target.value)}
                            className="w-full bg-aether-surface/70 border border-aether-border/40 rounded px-2 py-1 text-xs text-aether-text"
                          />
                          <textarea
                            rows={2}
                            value={editBack}
                            onChange={(e) => setEditBack(e.target.value)}
                            className="w-full bg-aether-surface/70 border border-aether-border/40 rounded px-2 py-1 text-xs text-aether-text resize-none"
                          />
                          <input
                            type="text"
                            value={editHint}
                            onChange={(e) => setEditHint(e.target.value)}
                            placeholder="Hint (optional)"
                            className="w-full bg-aether-surface/60 border border-aether-border/30 rounded px-2 py-1 text-[11px] text-aether-muted"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="text-xs text-aether-muted hover:text-aether-text px-2 py-1"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEdit(card.id)}
                              className="text-xs bg-aether-primary text-white rounded px-2.5 py-1 font-medium"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-aether-text">{card.front}</div>
                              <div className="text-xs text-aether-muted mt-0.5 whitespace-pre-wrap">{card.back}</div>
                            </div>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() => startEdit(card)}
                                aria-label="Edit flashcard"
                                className="p-1 rounded text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08]"
                              >
                                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteCard(card.id)}
                                aria-label="Delete flashcard"
                                className="p-1 rounded text-aether-muted hover:text-red-400 hover:bg-red-500/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-aether-muted/80 font-mono">
                            <span className="px-1.5 py-0.5 rounded bg-aether-text/[0.05]">{card.deck}</span>
                            <span>
                              {card.dueAt <= Date.now()
                                ? 'Due now'
                                : `Due ${new Date(card.dueAt).toLocaleDateString()}`}
                            </span>
                            <span>EF {card.easeFactor}</span>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
