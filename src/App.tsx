import { useCallback, useEffect, useRef, useState } from 'react';
import { NissisWebGPUCanvas } from './components/NissisWebGPUCanvas';
import { LandingPage } from './components/LandingPage';
import { ProfessorBookshelfPage } from './components/ProfessorBookshelfPage';
import { CompendiumBookGridPage } from './components/CompendiumBookGridPage';
import { LaughingDoveWebGPUView } from './components/LaughingDoveWebGPUView';
import { TopBar } from './components/TopBar';
import { BottomJourneyRail } from './components/BottomJourneyRail';
import { MonographSheet } from './components/MonographSheet';
import { TerritoriesIndexOverlay } from './components/TerritoriesIndexOverlay';
import { CartographyModal } from './components/CartographyModal';
import { JOURNEY_CHAPTERS, getTerritoryById } from './map/nissisData';
import { stepJourneySelection } from './map/cameraMath';
import { isBookAccessible } from './books/compendiumData';

type SiteSection = 'home' | 'professor' | 'book' | 'dove-3d' | 'nissis';
type ActiveView = 'atlas' | 'territories' | 'cartography';

export default function App() {
  const [siteSection, setSiteSection] = useState<SiteSection>(() => {
    if (typeof window === 'undefined') return 'home';
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || params.get('section') === 'nissis') {
      return 'nissis';
    }
    if (params.get('section') === 'professor') {
      return 'professor';
    }
    if (params.get('section') === 'book-1') {
      return 'book';
    }
    if (params.get('section') === 'laughing-dove') {
      return 'dove-3d';
    }
    return 'home';
  });
  const [activeBookNumber, setActiveBookNumber] = useState<number>(1);

  const [activeTerritoryId, setActiveTerritoryId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && JOURNEY_CHAPTERS.length > 0) {
      return JOURNEY_CHAPTERS[0].id;
    }
    return null;
  });

  const [hoveredTerritoryId, setHoveredTerritoryId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('atlas');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [railCollapsed, setRailCollapsed] = useState<boolean>(false);
  const [backendLabel, setBackendLabel] = useState<string>('WebGPU');
  const [playNissisArrival, setPlayNissisArrival] = useState<boolean>(false);
  const [nissisRevealed, setNissisRevealed] = useState<boolean>(true);

  const wheelLockRef = useRef<number>(0);

  const activeTerritory = activeTerritoryId ? getTerritoryById(activeTerritoryId) ?? null : null;

  const handleEnterNissis = useCallback(() => {
    setPlayNissisArrival(true);
    setNissisRevealed(false);
    setSiteSection('nissis');
    setActiveView('atlas');
    setActiveTerritoryId(null);
  }, []);

  const handleNissisFirstFrameReady = useCallback(() => {
    requestAnimationFrame(() => {
      setNissisRevealed(true);
    });
  }, []);

  useEffect(() => {
    if (siteSection !== 'nissis' || nissisRevealed) return;
    const fallbackTimer = window.setTimeout(() => {
      setNissisRevealed(true);
    }, 1800);
    return () => window.clearTimeout(fallbackTimer);
  }, [siteSection, nissisRevealed]);

  const handleEnterProfessor = useCallback(() => {
    setSiteSection('professor');
  }, []);

  const handleOpenBook = useCallback((bookNumber: number) => {
    if (!isBookAccessible(bookNumber)) return;
    setActiveBookNumber(bookNumber);
    setSiteSection('book');
  }, []);

  const handleReturnHome = useCallback(() => {
    setPlayNissisArrival(false);
    setNissisRevealed(true);
    setSiteSection('home');
    setActiveView('atlas');
    setActiveTerritoryId(null);
  }, []);

  const handleSelectTerritory = useCallback((id: string | null) => {
    setActiveTerritoryId(id);
    setActiveView('atlas');
  }, []);

  const handleStepJourney = useCallback((direction: 1 | -1) => {
    setActiveTerritoryId((prev) => stepJourneySelection(prev, direction));
    setActiveView('atlas');
  }, []);

  // Chartogne-Taillet style wheel-scroll navigation & keyboard shortcuts inside Nissis view
  useEffect(() => {
    if (siteSection !== 'nissis') return;

    const onWheel = (e: WheelEvent) => {
      if (activeView !== 'atlas') return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('.editorial-scroll')) return;

      if (Math.abs(e.deltaY) < 18) return;
      const now = performance.now();
      if (now - wheelLockRef.current < 580) return;
      wheelLockRef.current = now;

      const direction: 1 | -1 = e.deltaY > 0 ? 1 : -1;
      handleStepJourney(direction);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeView !== 'atlas') {
          setActiveView('atlas');
        } else if (activeTerritoryId) {
          setActiveTerritoryId(null);
        }
        return;
      }

      if (activeView !== 'atlas') return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        handleStepJourney(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        handleStepJourney(-1);
      } else if (e.key.toLowerCase() === 'g') {
        setShowGrid((prev) => !prev);
      } else if (e.key.toLowerCase() === 'h') {
        setRailCollapsed((prev) => !prev);
      }
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [siteSection, activeTerritoryId, activeView, handleStepJourney]);

  if (siteSection === 'home') {
    return (
      <LandingPage
        onEnterNissis={handleEnterNissis}
        onEnterProfessor={handleEnterProfessor}
      />
    );
  }

  if (siteSection === 'professor') {
    return (
      <ProfessorBookshelfPage
        onReturnHome={handleReturnHome}
        onOpenBook={handleOpenBook}
      />
    );
  }

  if (siteSection === 'book') {
    return (
      <CompendiumBookGridPage
        bookNumber={activeBookNumber}
        onBackToShelf={() => setSiteSection('professor')}
        onReturnHome={handleReturnHome}
        onOpenBird3D={(birdId) => {
          if (birdId === 'bird-1-laughing-dove') {
            setSiteSection('dove-3d');
          }
        }}
      />
    );
  }

  if (siteSection === 'dove-3d') {
    return (
      <LaughingDoveWebGPUView
        onBackToBook={() => {
          setActiveBookNumber(1);
          setSiteSection('book');
        }}
      />
    );
  }

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#F5F0E6] text-[#1F1C18]"
      data-active-territory={activeTerritoryId ?? 'overview'}
      data-active-view={activeView}
      data-nissis-revealed={nissisRevealed ? 'true' : 'false'}
    >
      {/* Top 3-Zone Editorial Navigation */}
      <TopBar
        activeTerritoryId={activeTerritoryId}
        activeView={activeView}
        revealed={nissisRevealed}
        onReturnHome={handleReturnHome}
        onReturnOverview={() => {
          setActiveView('atlas');
          setActiveTerritoryId(null);
        }}
        onOpenTerritories={() =>
          setActiveView((prev) => (prev === 'territories' ? 'atlas' : 'territories'))
        }
        onOpenChronicles={() => {
          setActiveView('atlas');
          if (!activeTerritoryId && JOURNEY_CHAPTERS.length > 0) {
            setActiveTerritoryId(JOURNEY_CHAPTERS[0].id);
          }
        }}
        onOpenCartography={() =>
          setActiveView((prev) => (prev === 'cartography' ? 'atlas' : 'cartography'))
        }
        onBeginJourney={() => {
          setActiveView('atlas');
          if (JOURNEY_CHAPTERS.length > 0) {
            setActiveTerritoryId(JOURNEY_CHAPTERS[0].id);
          }
        }}
      />

      {/* Full-Viewport 3D WebGPU Atlas */}
      <main className="h-full w-full">
        <NissisWebGPUCanvas
          activeTerritoryId={activeTerritoryId}
          hoveredTerritoryId={hoveredTerritoryId}
          showGrid={showGrid}
          playArrivalSweep={playNissisArrival}
          revealed={nissisRevealed}
          onSelectTerritory={(id) => handleSelectTerritory(id)}
          onHoverTerritory={setHoveredTerritoryId}
          onBackendReady={setBackendLabel}
          onFirstFrameReady={handleNissisFirstFrameReady}
        />

        {/* Quiet Editorial Title Plate on Overview (Centered in Top Margin, Non-Blocking) */}
        {activeView === 'atlas' && !activeTerritory && (
          <div
            className={`pointer-events-none fixed left-1/2 top-[62px] z-10 -translate-x-1/2 text-center transition-all duration-450 ease-out ${
              nissisRevealed
                ? 'translate-y-0 opacity-100 delay-100'
                : 'translate-y-2 opacity-0'
            }`}
          >
            <h1 className="font-serif text-3xl font-semibold leading-none tracking-wide text-[#1F1C18] md:text-4xl">
              Nissis
            </h1>
          </div>
        )}

        {/* Territory Dive Monograph Sheet */}
        {activeView === 'atlas' && activeTerritory && (
          <MonographSheet
            territory={activeTerritory}
            onClose={() => setActiveTerritoryId(null)}
            onSelectTerritory={(id) => handleSelectTerritory(id)}
            onStepNext={() => handleStepJourney(1)}
          />
        )}
      </main>

      {/* Bottom Chartogne-Taillet Journey Rail */}
      {activeView === 'atlas' && (
        <BottomJourneyRail
          activeTerritory={activeTerritory}
          showGrid={showGrid}
          collapsed={railCollapsed}
          revealed={nissisRevealed}
          onSelectTerritory={handleSelectTerritory}
          onStep={handleStepJourney}
          onToggleGrid={() => setShowGrid((prev) => !prev)}
          onToggleCollapse={() => setRailCollapsed((prev) => !prev)}
        />
      )}

      {/* Full-Screen Gazetteer Index Overlay */}
      {activeView === 'territories' && (
        <TerritoriesIndexOverlay
          activeTerritoryId={activeTerritoryId}
          onSelectTerritory={(id) => handleSelectTerritory(id)}
          onClose={() => setActiveView('atlas')}
        />
      )}

      {/* Original Manuscript Cartography Reference View */}
      {activeView === 'cartography' && (
        <CartographyModal
          backendLabel={backendLabel}
          onSelectTerritory={(id) => handleSelectTerritory(id)}
          onClose={() => setActiveView('atlas')}
        />
      )}

      {/* Warm Parchment Mist Veil Lifted Once Atlas WebGPU Frame Is Ready */}
      {playNissisArrival && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-40 bg-[#F5F0E6] transition-opacity duration-450 ease-out ${
            nissisRevealed ? 'opacity-0' : 'opacity-100'
          }`}
        />
      )}
    </div>
  );
}
