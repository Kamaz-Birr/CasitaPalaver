import { useEffect, useState } from 'react';
import { X, ArrowRight } from 'lucide-react';
import { LandingSphereCanvas } from './LandingSphereCanvas';

interface LandingPageProps {
  onEnterNissis: () => void;
  onEnterProfessor: () => void;
}

type ChapterOverlayId = 'labrador' | 'ecetera';

interface ChapterDetail {
  id: ChapterOverlayId;
  linkLabel: string;
  title: string;
  subtitle: string;
  paragraphs: string[];
}

const LANDING_LINKS: Array<{
  id: 'professor' | 'nissis' | 'labrador' | 'ecetera';
  label: string;
}> = [
  { id: 'professor', label: 'professor know-a-lot' },
  { id: 'nissis', label: 'nissis' },
  { id: 'labrador', label: 'dr labrador' },
  { id: 'ecetera', label: 'ecetera' },
];

const CHAPTER_DETAILS: Record<ChapterOverlayId, ChapterDetail> = {
  labrador: {
    id: 'labrador',
    linkLabel: 'dr labrador',
    title: 'Dr Labrador',
    subtitle: 'Field correspondence, optical studies, and specimen logs.',
    paragraphs: [
      'Dispatches recorded beside salt tidepools and lantern benches—tracking refraction, coral dust, and slow currents moving along coastal shelves.',
      'All survey routes south of Eglantine and Cragnor’s Beach cross back into the main atlas folio of Nissis.',
    ],
  },
  ecetera: {
    id: 'ecetera',
    linkLabel: 'ecetera',
    title: 'Ecetera',
    subtitle: 'Sketches, instruments, and unfinished studies.',
    paragraphs: [
      'Fragments between chapters: spherical particle studies, ink studies on cotton rag, and prototypes left open on the workbench.',
      'Step into Nissis to explore the complete interactive terrain plate, animated waterfall, and territory chronicles.',
    ],
  },
};

export function LandingPage({ onEnterNissis, onEnterProfessor }: LandingPageProps) {
  const [hoveredLinkId, setHoveredLinkId] = useState<string | null>(null);
  const [openOverlayId, setOpenOverlayId] = useState<ChapterOverlayId | null>(null);
  const [transitionTarget, setTransitionTarget] = useState<'professor' | 'nissis' | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openOverlayId && !transitionTarget) {
        setOpenOverlayId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openOverlayId, transitionTarget]);

  useEffect(() => {
    if (!transitionTarget) return;
    if (transitionTarget === 'professor') {
      const id = window.setTimeout(() => {
        onEnterProfessor();
      }, 320);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => {
      onEnterNissis();
    }, 440);
    return () => window.clearTimeout(id);
  }, [transitionTarget, onEnterProfessor, onEnterNissis]);

  const activeDetail = openOverlayId ? CHAPTER_DETAILS[openOverlayId] : null;
  const isDivingToNissis = transitionTarget === 'nissis';
  const isLeavingToProfessor = transitionTarget === 'professor';

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden bg-[#000000] text-[#ffffff] select-none transition-all duration-300 ease-out ${
        isLeavingToProfessor ? 'scale-[1.015] opacity-0' : 'scale-100 opacity-100'
      }`}
      data-page="casita-landing"
      data-transitioning={transitionTarget ?? 'idle'}
    >
      {/* Fullscreen Interactive 3D Sphere on Black Canvas */}
      <LandingSphereCanvas hoveredLinkId={hoveredLinkId} divingToNissis={isDivingToNissis} />

      {/* Centered Hero Typography & Minimal Horizontal Navigation */}
      <main className="relative z-10 flex h-full w-full flex-col items-center justify-center px-4">
        {/* Centered Major Mono Display Wordmark in Crisp White */}
        <h1
          className={`pointer-events-none text-center font-major font-normal text-[#ffffff] transition-all duration-500 ease-out ${
            isDivingToNissis
              ? 'scale-110 tracking-[0.34em] opacity-0'
              : 'scale-100 tracking-[0.18em] opacity-100 sm:tracking-[0.24em] md:tracking-[0.28em]'
          }`}
          style={{
            fontSize: 'clamp(1.65rem, 4.4vw, 3.85rem)',
            lineHeight: 1.1,
            textShadow: '0 0 18px rgba(0, 0, 0, 0.92), 0 0 6px rgba(0, 0, 0, 0.95)',
          }}
        >
          Casita Palaver
        </h1>

        {/* Lower Chord Navigation Bar (All Lowercase Major Mono Display, Red Underline + Enlarge on Hover, Zero Box/Rectangle) */}
        <nav
          aria-label="Casita Palaver chapters"
          className={`fixed bottom-[10%] left-0 right-0 z-20 flex flex-wrap items-center justify-center gap-x-8 gap-y-4 px-6 transition-all duration-300 ease-out sm:gap-x-12 md:bottom-[13%] md:gap-x-16 lg:gap-x-20 ${
            isDivingToNissis ? 'pointer-events-none translate-y-3 opacity-0' : 'translate-y-0 opacity-100'
          }`}
        >
          {LANDING_LINKS.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={Boolean(transitionTarget)}
              onClick={() => {
                if (item.id === 'nissis') {
                  setOpenOverlayId(null);
                  setTransitionTarget('nissis');
                } else if (item.id === 'professor') {
                  setOpenOverlayId(null);
                  setTransitionTarget('professor');
                } else {
                  setOpenOverlayId(item.id);
                }
              }}
              onMouseEnter={() => setHoveredLinkId(item.id)}
              onMouseLeave={() => setHoveredLinkId(null)}
              onFocus={() => setHoveredLinkId(item.id)}
              onBlur={() => setHoveredLinkId(null)}
              className="group relative inline-block origin-center cursor-pointer whitespace-nowrap border-0 bg-transparent px-2 py-2 font-major text-[13px] tracking-[0.14em] text-[#ffffff] outline-none transition-transform duration-200 hover:scale-110 focus:outline-none focus-visible:scale-110 sm:text-sm md:text-base"
              style={{
                textShadow:
                  '0 0 14px rgba(0, 0, 0, 0.96), 0 0 4px rgba(0, 0, 0, 0.98)',
              }}
            >
              <span>{item.label}</span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 left-2 right-2 h-[1.5px] origin-left scale-x-0 bg-[#dc2626] transition-transform duration-200 group-hover:scale-x-100 group-focus-visible:scale-x-100"
              />
            </button>
          ))}
        </nav>
      </main>

      {/* Dark Editorial Modal for Secondary Chapters */}
      {activeDetail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeDetail.title}
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#000000]/80 p-6 backdrop-blur-xs transition-opacity duration-200"
          onClick={() => setOpenOverlayId(null)}
        >
          <div
            className="w-full max-w-lg border border-[#ffffff]/15 bg-[#0b0b0c] p-8 text-[#ffffff] shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-major text-2xl tracking-[0.12em] text-[#ffffff]">
                  {activeDetail.linkLabel}
                </h2>
                <p className="mt-2 font-didot didot-body text-sm italic text-[#a1a1aa]">
                  {activeDetail.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenOverlayId(null)}
                aria-label="Close panel"
                className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#ffffff]/20 text-[#ffffff] transition-colors hover:border-[#dc2626] hover:text-[#dc2626]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-6 space-y-4 font-didot didot-body text-[15px] leading-[1.7] text-[#e4e4e7]">
              {activeDetail.paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>

            <div className="mt-8 flex items-center justify-between border-t border-[#ffffff]/12 pt-5">
              <button
                type="button"
                onClick={() => setOpenOverlayId(null)}
                className="font-major text-xs tracking-[0.14em] text-[#a1a1aa] transition-colors hover:text-[#ffffff]"
              >
                back
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenOverlayId(null);
                  setTransitionTarget('nissis');
                }}
                className="inline-flex items-center gap-2 border border-[#ffffff] bg-[#ffffff] px-4 py-2 font-major text-xs tracking-[0.14em] text-[#000000] transition-colors hover:border-[#dc2626] hover:bg-[#dc2626] hover:text-[#ffffff]"
              >
                <span>enter nissis</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Atmospheric Warm Parchment Mist Crossfade Into Nissis */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-50 bg-[#F5F0E6] transition-opacity duration-250 ease-in-out ${
          isDivingToNissis ? 'opacity-100 delay-180' : 'opacity-0'
        }`}
      />
    </div>
  );
}
