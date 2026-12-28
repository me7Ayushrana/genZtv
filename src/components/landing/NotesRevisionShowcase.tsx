import React from 'react';
import { BookOpen, Clock, Layers, Check } from 'lucide-react';

interface NotesRevisionShowcaseProps {
  onStartClick: () => void;
}

export const NotesRevisionShowcase: React.FC<NotesRevisionShowcaseProps> = ({
  onStartClick,
}) => {
  return (
    <section
      id="scene-notes-revision"
      className="max-w-6xl mx-auto w-full px-6 py-12 md:py-16 grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-center"
    >
      {/* Interactive CSS Floating Note Cards Scene (left side — alternates cleanly with above section) */}
      <div className="md:col-span-7 md:order-1">
        <div className="scene-card group relative rounded-2xl overflow-hidden border border-white/[0.08] bg-gradient-to-br from-[#0e0c14] via-[#100a14] to-[#0a0a0f] shadow-2xl transition-all duration-500 ease-out hover:-translate-y-1.5 hover:border-violet-400/40 hover:shadow-[0_24px_60px_-15px_rgba(139,92,246,0.25),0_12px_40px_-12px_rgba(229,9,20,0.18)]">
          <div className="relative aspect-[16/9] w-full flex items-center justify-center p-6 sm:p-10 overflow-hidden">
            {/* Warm lamp + red/violet ambient backdrop glows matching the generated 3D scenes */}
            <div
              aria-hidden="true"
              className="scene-lamp-glow absolute top-[18%] left-[18%] w-[45%] h-[45%] rounded-full blur-3xl pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,196,112,0.28) 0%, transparent 72%)',
              }}
            />
            <div
              aria-hidden="true"
              className="scene-screen-glow absolute bottom-[8%] right-[12%] w-[48%] h-[48%] rounded-full blur-3xl pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(139,92,246,0.34) 0%, rgba(229,9,20,0.2) 55%, transparent 80%)',
              }}
            />

            {/* Layered stacked books base (minimalist CSS 3D depth) */}
            <div className="relative w-full max-w-md h-full flex items-center justify-center">
              {/* Back-left card: Timestamped Lecture Note */}
              <div className="absolute left-0 sm:left-2 top-[12%] w-[54%] p-3.5 sm:p-4 rounded-xl bg-white/[0.06] backdrop-blur-xl border border-white/[0.12] shadow-xl -rotate-6 transition-transform duration-500 group-hover:-translate-y-2 group-hover:-rotate-3">
                <div className="flex items-center justify-between text-[10px] text-amber-200/80 mb-2">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <BookOpen className="w-3 h-3" aria-hidden="true" /> Lecture Note
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono px-1.5 py-0.5 rounded bg-aether-primary/20 border border-aether-primary/40 text-red-200">
                    <Clock className="w-2.5 h-2.5" aria-hidden="true" /> 14:28
                  </span>
                </div>
                <div className="space-y-1.5">
                  <div className="h-2 w-4/5 rounded bg-white/25" />
                  <div className="h-1.5 w-full rounded bg-white/12" />
                  <div className="h-1.5 w-11/12 rounded bg-white/12" />
                  <div className="h-1.5 w-2/3 rounded bg-white/10" />
                </div>
              </div>

              {/* Front-right card: SM-2 Flashcard */}
              <div className="relative z-10 ml-auto mr-0 sm:mr-2 mt-[14%] w-[56%] p-4 sm:p-5 rounded-xl bg-[#16131f]/90 backdrop-blur-xl border border-violet-400/25 shadow-2xl rotate-3 transition-transform duration-500 group-hover:-translate-y-3 group-hover:rotate-1">
                <div className="flex items-center justify-between text-[10px] text-violet-200/85 mb-2.5">
                  <span className="inline-flex items-center gap-1 font-medium">
                    <Layers className="w-3 h-3" aria-hidden="true" /> Active Recall
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-emerald-300">
                    <Check className="w-3 h-3" aria-hidden="true" /> SM-2
                  </span>
                </div>
                <div className="space-y-2 mb-3">
                  <div className="h-2.5 w-3/4 rounded bg-amber-100/35" />
                  <div className="h-1.5 w-full rounded bg-white/15" />
                  <div className="h-1.5 w-5/6 rounded bg-white/10" />
                </div>
                <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-white/[0.08]">
                  <div className="h-5 rounded bg-red-500/25 border border-red-400/30" />
                  <div className="h-5 rounded bg-amber-500/25 border border-amber-400/30" />
                  <div className="h-5 rounded bg-emerald-500/25 border border-emerald-400/30" />
                  <div className="h-5 rounded bg-sky-500/25 border border-sky-400/30" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Copy Column */}
      <div className="md:col-span-5 md:order-2 flex flex-col gap-4">
        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-aether-primary">
          Notes &amp; Revision
        </span>
        <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold font-serif text-aether-text leading-tight">
          Notes that jump right back to the moment
        </h2>
        <p className="text-sm text-aether-muted leading-relaxed">
          Write structured documents in WordDeck, drop clickable video timestamps inline, and turn your study material into spaced-repetition flashcards.
        </p>

        <ul className="space-y-2 pt-1">
          {[
            'Rich WordDeck editor with .docx export and import',
            'One-click timestamp pills that seek straight to the video',
            'Editable AI flashcard drafts with consent prompt & SM-2 review',
          ].map((item) => (
            <li
              key={item}
              className="text-xs sm:text-[13px] text-aether-text/85 flex items-start gap-2.5"
            >
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-gradient-to-tr from-aether-primary to-violet-400 mt-1.5 flex-shrink-0"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="pt-2">
          <button
            type="button"
            onClick={onStartClick}
            className="px-5 py-2.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] hover:border-aether-primary/50 text-xs font-semibold text-aether-text transition-all hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
          >
            Open Notes Workspace
          </button>
        </div>
      </div>
    </section>
  );
};
