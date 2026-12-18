import { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface TopBarProps {
  activeTerritoryId: string | null;
  activeView: 'atlas' | 'territories' | 'cartography';
  revealed?: boolean;
  onReturnHome?: () => void;
  onReturnOverview: () => void;
  onOpenTerritories: () => void;
  onOpenChronicles: () => void;
  onOpenCartography: () => void;
  onBeginJourney: () => void;
}

export function TopBar({
  activeTerritoryId,
  activeView,
  revealed = true,
  onReturnHome,
  onReturnOverview,
  onOpenTerritories,
  onOpenChronicles,
  onOpenCartography,
  onBeginJourney,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header
      className={`fixed left-0 right-0 top-0 z-50 border-b border-[#1F1C18]/12 bg-[#F5F0E6] px-6 py-3.5 transition-all duration-450 ease-out md:px-10 ${
        revealed
          ? 'translate-y-0 opacity-100 delay-75'
          : 'pointer-events-none -translate-y-2 opacity-0'
      }`}
    >
      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single-line Brand Wordmark (returns to Casita Palaver landing page) */}
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            if (onReturnHome) {
              onReturnHome();
            } else {
              onReturnOverview();
            }
          }}
          className="shrink-0 whitespace-nowrap text-left font-serif text-xl font-semibold tracking-tight text-[#1F1C18] transition-colors hover:text-[#8C3B2B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C3B2B]"
        >
          casitapalaver.com
        </button>

        {/* Zone 2: 4 Clean Single-Line Nav Links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
          <button
            type="button"
            onClick={onReturnOverview}
            className={`shrink-0 whitespace-nowrap border-b pb-0.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C3B2B] ${
              activeView === 'atlas' && !activeTerritoryId
                ? 'border-[#8C3B2B] font-medium text-[#1F1C18]'
                : 'border-transparent text-[#6E6559] hover:border-[#1F1C18]/30 hover:text-[#1F1C18]'
            }`}
          >
            Atlas
          </button>
          <button
            type="button"
            onClick={onOpenTerritories}
            className={`shrink-0 whitespace-nowrap border-b pb-0.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C3B2B] ${
              activeView === 'territories'
                ? 'border-[#8C3B2B] font-medium text-[#1F1C18]'
                : 'border-transparent text-[#6E6559] hover:border-[#1F1C18]/30 hover:text-[#1F1C18]'
            }`}
          >
            Territories
          </button>
          <button
            type="button"
            onClick={onOpenChronicles}
            className={`shrink-0 whitespace-nowrap border-b pb-0.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C3B2B] ${
              activeView === 'atlas' && Boolean(activeTerritoryId)
                ? 'border-[#8C3B2B] font-medium text-[#1F1C18]'
                : 'border-transparent text-[#6E6559] hover:border-[#1F1C18]/30 hover:text-[#1F1C18]'
            }`}
          >
            Chronicles
          </button>
          <button
            type="button"
            onClick={onOpenCartography}
            className={`shrink-0 whitespace-nowrap border-b pb-0.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8C3B2B] ${
              activeView === 'cartography'
                ? 'border-[#8C3B2B] font-medium text-[#1F1C18]'
                : 'border-transparent text-[#6E6559] hover:border-[#1F1C18]/30 hover:text-[#1F1C18]'
            }`}
          >
            Cartography
          </button>
        </nav>

        {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              if (activeTerritoryId) {
                onReturnOverview();
              } else {
                onBeginJourney();
              }
            }}
            className="shrink-0 whitespace-nowrap border border-[#1F1C18] bg-[#1F1C18] px-3.5 py-2 text-xs font-medium tracking-wide text-[#F5F0E6] transition-colors hover:border-[#8C3B2B] hover:bg-[#8C3B2B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C3B2B] md:px-4"
          >
            {activeTerritoryId ? 'Return to Map' : 'Begin Journey'}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className="flex h-9 w-9 items-center justify-center border border-[#1F1C18]/15 text-[#1F1C18] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="mt-3 flex flex-col divide-y divide-[#1F1C18]/10 border-t border-[#1F1C18]/10 pt-2 md:hidden"
        >
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onReturnOverview();
            }}
            className="py-2.5 text-left text-sm font-medium text-[#1F1C18]"
          >
            Atlas
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenTerritories();
            }}
            className="py-2.5 text-left text-sm font-medium text-[#1F1C18]"
          >
            Territories
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenChronicles();
            }}
            className="py-2.5 text-left text-sm font-medium text-[#1F1C18]"
          >
            Chronicles
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenCartography();
            }}
            className="py-2.5 text-left text-sm font-medium text-[#1F1C18]"
          >
            Cartography
          </button>
        </nav>
      )}
    </header>
  );
}
