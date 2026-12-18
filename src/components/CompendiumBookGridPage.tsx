import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  BOOK_ONE_BIRDS,
  type BirdEntry,
  COMPENDIUM_BOOKS,
} from '../books/compendiumData';

interface CompendiumBookGridPageProps {
  bookNumber: number;
  onBackToShelf: () => void;
  onReturnHome: () => void;
  onOpenBird3D?: (birdId: string) => void;
}

export function CompendiumBookGridPage({
  bookNumber,
  onBackToShelf,
  onReturnHome,
  onOpenBird3D,
}: CompendiumBookGridPageProps) {
  const book =
    COMPENDIUM_BOOKS.find((b) => b.number === bookNumber) ?? COMPENDIUM_BOOKS[0];
  const [selectedBirdIdx, setSelectedBirdIdx] = useState<number | null>(null);
  const selectedBird: BirdEntry | null =
    selectedBirdIdx !== null ? BOOK_ONE_BIRDS[selectedBirdIdx] ?? null : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (selectedBirdIdx === null) return;
      if (e.key === 'Escape') {
        setSelectedBirdIdx(null);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedBirdIdx((idx) =>
          idx === null ? null : (idx + 1) % BOOK_ONE_BIRDS.length
        );
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedBirdIdx((idx) =>
          idx === null ? null : (idx - 1 + BOOK_ONE_BIRDS.length) % BOOK_ONE_BIRDS.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedBirdIdx]);

  return (
    <div
      className="animate-page-reveal editorial-scroll relative h-screen w-screen overflow-x-hidden overflow-y-auto bg-[#ffffff] text-[#18181b]"
      data-page="compendium-book-grid"
    >
      {/* Top 3-Zone Editorial Bar */}
      <header className="sticky top-0 z-20 border-b border-[#18181b]/10 bg-[#ffffff]/95">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-8 px-6 py-4 sm:px-10">
          <button
            type="button"
            onClick={onBackToShelf}
            className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap text-xs font-medium tracking-[0.12em] text-[#52525b] uppercase transition-colors hover:text-[#111111]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Bookshelf</span>
          </button>

          <span className="hidden whitespace-nowrap font-serif text-sm tracking-wide text-[#52525b] sm:inline">
            {book.subtitle} · {BOOK_ONE_BIRDS.length} Bird Plates
          </span>

          <button
            type="button"
            onClick={onReturnHome}
            className="cursor-pointer whitespace-nowrap font-major text-xs tracking-[0.14em] text-[#52525b] transition-colors hover:text-[#111111]"
          >
            casitapalaver.com
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-10 sm:px-10 sm:py-14">
        {/* Compact Book Header with Optimized Cover Thumbnail */}
        <section className="flex flex-col gap-6 border-b border-[#18181b]/10 pb-10 sm:flex-row sm:items-end sm:gap-8">
          {book.coverThumb && (
            <img
              src={book.coverThumb}
              alt={`Thumbnail cover of ${book.title}`}
              referrerPolicy="no-referrer"
              className="w-28 shrink-0 border border-[#18181b]/15 object-cover shadow-md sm:w-32"
            />
          )}
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[0.2em] text-[#9a5b2c]">
              Professor Know-a-Lot&apos;s Extraordinary Compendium · {book.subtitle}
            </p>
            <h1
              className="mt-2 font-serif text-3xl font-semibold leading-tight text-[#18181b] sm:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              {book.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#52525b]">
              {book.summary} Select any illustrated specimen plate below to inspect field
              notes and alcove placement details.
            </p>
          </div>
        </section>

        {/* Bird Plates Grid */}
        <section
          aria-label="Birds contained in Volume I"
          className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-4"
        >
          {BOOK_ONE_BIRDS.map((bird, index) => (
            <button
              key={bird.id}
              type="button"
              data-testid={`bird-card-${index + 1}`}
              onClick={() => {
                if (bird.id === 'bird-1-laughing-dove' && onOpenBird3D) {
                  onOpenBird3D(bird.id);
                  return;
                }
                setSelectedBirdIdx(index);
              }}
              className="group flex cursor-pointer flex-col overflow-hidden border border-[#18181b]/12 bg-[#ffffff] text-left transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#9a5b2c]/50 hover:shadow-[0_14px_30px_rgba(24,24,27,0.08)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9a5b2c]"
            >
              <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#f5efe6]">
                <img
                  src={bird.imageUrl}
                  alt={`${bird.commonName} (${bird.scientificName})`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <h2 className="font-serif text-xl font-semibold leading-snug text-[#18181b]">
                    {bird.commonName}
                  </h2>
                  <p className="mt-1 font-serif text-sm italic text-[#52525b]">
                    {bird.scientificName}
                  </p>
                </div>

                <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-[#52525b]">
                  {bird.fieldNote}
                </p>
              </div>
            </button>
          ))}
        </section>
      </main>

      {/* Clean Editorial Plate Inspection Modal */}
      {selectedBird && selectedBirdIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedBird.commonName}
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#ffffff]/85 p-6"
          onClick={() => setSelectedBirdIdx(null)}
        >
          <div
            className="animate-slider-in relative grid w-full max-w-3xl grid-cols-1 overflow-hidden border border-[#18181b]/15 bg-[#ffffff] shadow-[0_28px_72px_rgba(17,17,17,0.16)] sm:grid-cols-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedBirdIdx(null)}
              aria-label="Close bird specimen details"
              className="absolute right-3 top-3 z-20 flex h-8 w-8 cursor-pointer items-center justify-center border border-[#18181b]/15 bg-[#ffffff] text-[#52525b] transition-colors hover:border-[#18181b] hover:text-[#111111]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="aspect-[4/5] w-full bg-[#f5efe6] sm:aspect-auto">
              <img
                src={selectedBird.imageUrl}
                alt={`${selectedBird.commonName} specimen plate`}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>

            <div className="flex flex-col justify-between p-7 sm:p-8">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-[#9a5b2c]">
                  {selectedBird.plateNumber} · {book.subtitle}
                </p>
                <h2 className="mt-2 font-serif text-3xl font-semibold text-[#18181b]">
                  {selectedBird.commonName}
                </h2>
                <p className="mt-1 font-serif text-base italic text-[#52525b]">
                  {selectedBird.scientificName}
                </p>

                <dl className="mt-6 space-y-4 border-t border-[#18181b]/10 pt-5 text-sm">
                  <div>
                    <dt className="text-[11px] uppercase tracking-[0.16em] text-[#71717a]">
                      Range
                    </dt>
                    <dd className="mt-1 text-[#27272a]">{selectedBird.region}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-[0.16em] text-[#71717a]">
                      Cover Niche
                    </dt>
                    <dd className="mt-1 text-[#27272a]">{selectedBird.alcovePosition}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] uppercase tracking-[0.16em] text-[#71717a]">
                      Field Observation
                    </dt>
                    <dd className="mt-1 leading-relaxed text-[#27272a]">
                      {selectedBird.fieldNote}
                    </dd>
                  </div>
                </dl>

                {selectedBird.id === 'bird-1-laughing-dove' && onOpenBird3D && (
                  <button
                    type="button"
                    onClick={() => onOpenBird3D(selectedBird.id)}
                    className="mt-5 inline-flex cursor-pointer items-center gap-2 border border-[#18181b] bg-[#18181b] px-4 py-2 text-xs font-medium uppercase tracking-[0.12em] text-[#ffffff] transition-colors hover:border-[#9a5b2c] hover:bg-[#9a5b2c]"
                  >
                    <span>Explore Interactive 3D Specimen</span>
                  </button>
                )}
              </div>

              <div className="mt-8 flex items-center justify-between border-t border-[#18181b]/10 pt-4">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedBirdIdx(
                      (selectedBirdIdx - 1 + BOOK_ONE_BIRDS.length) % BOOK_ONE_BIRDS.length
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-[#52525b] transition-colors hover:text-[#111111]"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <span className="text-xs tabular-nums text-[#71717a]">
                  {selectedBirdIdx + 1} / {BOOK_ONE_BIRDS.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedBirdIdx((selectedBirdIdx + 1) % BOOK_ONE_BIRDS.length)
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs uppercase tracking-[0.12em] text-[#52525b] transition-colors hover:text-[#111111]"
                >
                  <span>Next</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
