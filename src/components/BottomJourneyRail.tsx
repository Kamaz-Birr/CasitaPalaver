import { ChevronLeft, ChevronRight, Compass, Eye, EyeOff, Grid3X3 } from 'lucide-react';
import { JOURNEY_CHAPTERS, Territory } from '../map/nissisData';

interface BottomJourneyRailProps {
  activeTerritory: Territory | null;
  showGrid: boolean;
  collapsed: boolean;
  revealed?: boolean;
  onSelectTerritory: (id: string | null) => void;
  onStep: (direction: 1 | -1) => void;
  onToggleGrid: () => void;
  onToggleCollapse: () => void;
}

export function BottomJourneyRail({
  activeTerritory,
  showGrid,
  collapsed,
  revealed = true,
  onSelectTerritory,
  onStep,
  onToggleGrid,
  onToggleCollapse,
}: BottomJourneyRailProps) {
  const activeChapterIdx = activeTerritory
    ? JOURNEY_CHAPTERS.findIndex((t) => t.id === activeTerritory.id)
    : -1;

  return (
    <div
      className={`pointer-events-none fixed bottom-4 left-1/2 z-20 flex w-[min(960px,94vw)] -translate-x-1/2 flex-col items-center transition-all duration-450 ease-out ${
        revealed ? 'translate-y-0 opacity-100 delay-150' : 'translate-y-4 opacity-0'
      }`}
    >
      {/* Collapse / Expand Rail Toggle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        className="pointer-events-auto mb-1.5 flex items-center gap-1.5 border border-[#1F1C18]/15 bg-[#FAF6EE]/95 px-3 py-1 text-[11px] font-medium text-[#6E6559] transition-colors hover:text-[#1F1C18] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C3B2B]"
      >
        {collapsed ? (
          <>
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Show Journey Rail</span>
          </>
        ) : (
          <>
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto flex w-full items-center justify-between gap-3 border border-[#1F1C18]/15 bg-[#FAF6EE]/95 px-3 py-2.5 shadow-sm md:px-5">
          {/* Overview / Chapter Indicator */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectTerritory(null)}
              aria-label="Return to full Nissis overview"
              className={`flex shrink-0 items-center gap-1.5 px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#8C3B2B] ${
                !activeTerritory
                  ? 'bg-[#1F1C18] text-[#F5F0E6]'
                  : 'text-[#6E6559] hover:text-[#1F1C18]'
              }`}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nissis</span>
            </button>

            <div className="hidden h-4 w-px bg-[#1F1C18]/15 sm:block" aria-hidden="true" />

            <div className="min-w-0 truncate text-xs text-[#1F1C18]">
              {activeTerritory ? (
                <span className="flex items-center gap-2 truncate">
                  <span className="font-mono text-[11px] text-[#8C3B2B] tabular-nums">
                    {activeTerritory.gridRef}
                  </span>
                  <span aria-hidden="true" className="text-[#1F1C18]/30">
                    ·
                  </span>
                  <span className="truncate font-serif text-sm font-semibold">
                    {activeTerritory.name}
                  </span>
                </span>
              ) : (
                <span className="text-[#6E6559]">
                  Scroll or pick a territory to dive
                </span>
              )}
            </div>
          </div>

          {/* Chapter Scrubber Dots (Desktop) */}
          <nav
            aria-label="Territory journey chapters"
            className="hidden items-center gap-1 lg:flex"
          >
            {JOURNEY_CHAPTERS.map((chapter, idx) => {
              const isCurrent = idx === activeChapterIdx;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => onSelectTerritory(chapter.id)}
                  title={`${chapter.name} (${chapter.gridRef})`}
                  aria-label={`Dive to ${chapter.name}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="group flex h-7 items-center px-1 focus-visible:outline-2 focus-visible:outline-[#8C3B2B]"
                >
                  <span
                    className={`block transition-all duration-150 ${
                      isCurrent
                        ? 'h-2.5 w-6 bg-[#8C3B2B]'
                        : 'h-1.5 w-2.5 bg-[#1F1C18]/25 group-hover:bg-[#1F1C18]/70'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Step Controls & Grid Toggle */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleGrid}
              aria-pressed={showGrid}
              aria-label={showGrid ? 'Hide coordinate grid' : 'Show coordinate grid'}
              className={`flex h-8 items-center gap-1.5 border px-2.5 text-xs transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#8C3B2B] ${
                showGrid
                  ? 'border-[#1F1C18]/25 bg-[#EFE9DC] text-[#1F1C18]'
                  : 'border-transparent text-[#6E6559] hover:border-[#1F1C18]/15 hover:text-[#1F1C18]'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Grid</span>
            </button>

            <button
              type="button"
              onClick={() => onStep(-1)}
              aria-label="Previous territory"
              className="flex h-8 w-8 items-center justify-center border border-[#1F1C18]/15 text-[#1F1C18] transition-colors hover:bg-[#EFE9DC] focus-visible:outline-2 focus-visible:outline-[#8C3B2B]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onStep(1)}
              aria-label="Next territory"
              className="flex h-8 w-8 items-center justify-center border border-[#1F1C18]/15 text-[#1F1C18] transition-colors hover:bg-[#EFE9DC] focus-visible:outline-2 focus-visible:outline-[#8C3B2B]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
