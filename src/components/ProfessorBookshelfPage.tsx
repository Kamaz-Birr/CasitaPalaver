import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  COMPENDIUM_BOOKS,
  type CompendiumBook,
  getSliderDirectionState,
  stepBookSlider,
} from '../books/compendiumData';

interface ProfessorBookshelfPageProps {
  onReturnHome: () => void;
  onOpenBook: (bookNumber: number) => void;
}

function GreyUnavailableCoverPlate({ book }: { book: CompendiumBook }) {
  return (
    <div
      className="relative flex aspect-[23/24] w-full flex-col justify-between overflow-hidden border border-[#d4d4d8] bg-[#f4f4f5] p-6 text-[#52525b] select-none"
      aria-label={`${book.subtitle}: ${book.title} (unavailable)`}
    >
      <div className="text-center">
        <p className="font-serif text-xs uppercase tracking-[0.22em] text-[#71717a]">
          Professor Know-a-Lot
        </p>
        <h3 className="mt-1 font-serif text-xl font-semibold text-[#3f3f46]">
          {book.subtitle}
        </h3>
      </div>

      {/* Minimalist muted grey alcove motif matching Book I architecture */}
      <div className="mx-auto my-4 grid w-full max-w-[260px] grid-cols-3 gap-3 opacity-75">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-16 rounded-t-full border border-[#d4d4d8] bg-gradient-to-b from-[#e4e4e7] to-[#f4f4f5]"
          />
        ))}
      </div>

      <div className="border-t border-[#d4d4d8] pt-4 text-center">
        <p className="font-serif text-base font-medium text-[#27272a]">{book.title}</p>
        <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[#71717a]">
          Unavailable · In Preparation
        </p>
      </div>
    </div>
  );
}

export function ProfessorBookshelfPage({
  onReturnHome,
  onOpenBook,
}: ProfessorBookshelfPageProps) {
  const [sliderBookNumber, setSliderBookNumber] = useState<number | null>(null);
  const [isClosingSlider, setIsClosingSlider] = useState<boolean>(false);
  const [coverFailed, setCoverFailed] = useState<boolean>(false);

  const dismissCooldownUntilRef = useRef<number>(0);
  const closeTimerRef = useRef<number>(0);

  const directionState = getSliderDirectionState(sliderBookNumber, COMPENDIUM_BOOKS.length);
  const activeSliderBook =
    sliderBookNumber !== null
      ? COMPENDIUM_BOOKS.find((b) => b.number === sliderBookNumber) ?? null
      : null;

  const openSliderForBook = useCallback((bookNumber: number, bypassCooldown = false) => {
    if (!bypassCooldown && performance.now() < dismissCooldownUntilRef.current) {
      return;
    }
    window.clearTimeout(closeTimerRef.current);
    setIsClosingSlider(false);
    setSliderBookNumber(bookNumber);
  }, []);

  const dismissSlider = useCallback(() => {
    if (sliderBookNumber === null || isClosingSlider) return;
    dismissCooldownUntilRef.current = performance.now() + 420;
    setIsClosingSlider(true);
    window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setSliderBookNumber(null);
      setIsClosingSlider(false);
    }, 240);
  }, [sliderBookNumber, isClosingSlider]);

  useEffect(() => {
    return () => window.clearTimeout(closeTimerRef.current);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (sliderBookNumber === null) return;
      if (e.key === 'Escape') {
        dismissSlider();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSliderBookNumber((prev) => (prev === null ? null : stepBookSlider(prev, 1)));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSliderBookNumber((prev) => (prev === null ? null : stepBookSlider(prev, -1)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sliderBookNumber, dismissSlider]);

  return (
    <div
      className="animate-page-reveal relative flex h-screen w-screen flex-col overflow-x-hidden overflow-y-auto bg-[#ffffff] text-[#18181b]"
      data-page="professor-bookshelf"
    >
      {/* Minimal Single-Row Header */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-8 px-6 py-5 sm:px-10">
        <button
          type="button"
          onClick={onReturnHome}
          className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap font-major text-xs tracking-[0.16em] text-[#52525b] transition-colors hover:text-[#111111]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>casitapalaver.com</span>
        </button>

        <p className="whitespace-nowrap text-xs uppercase tracking-[0.16em] text-[#71717a]">
          3 Volumes · 6 Books
        </p>
      </header>

      {/* Main Centered Gallery Shelf Layout */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-6 pb-16 pt-4 sm:px-10">
        {/* Heading Above Bookshelf */}
        <div className="max-w-3xl text-center">
          <h1
            className="font-serif text-3xl font-semibold leading-tight tracking-tight text-[#18181b] sm:text-4xl md:text-5xl"
            style={{ textWrap: 'balance' }}
          >
            Professor Know-a-Lot&apos;s Extraordinary Compendium of Birds in Nigeria
          </h1>
        </div>

        {/* Simplified Minimalist Bookshelf */}
        <section
          aria-label="Compendium bookshelf with six volumes"
          className="relative mt-14 w-full max-w-4xl"
        >
          <div className="grid grid-cols-3 items-end gap-3 px-2 sm:grid-cols-6 sm:gap-5 sm:px-8">
            {COMPENDIUM_BOOKS.map((book) => {
              const isAvailable = book.available;
              const isSliderFocused = sliderBookNumber === book.number && !isClosingSlider;

              return (
                <button
                  key={book.number}
                  type="button"
                  data-testid={`shelf-book-${book.number}`}
                  aria-label={
                    isAvailable
                      ? `Book ${book.number} (${book.subtitle}): ${book.title} (Available — open birds grid)`
                      : `Book ${book.number} (${book.subtitle}): ${book.title} (Unavailable)`
                  }
                  onMouseEnter={() => openSliderForBook(book.number)}
                  onFocus={() => openSliderForBook(book.number, true)}
                  onClick={() => {
                    if (isAvailable) {
                      onOpenBook(book.number);
                    } else {
                      openSliderForBook(book.number, true);
                    }
                  }}
                  className={`group relative flex w-full flex-col justify-between overflow-hidden rounded-t-[3px] border text-left transition-all duration-300 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18181b] ${
                    isAvailable
                      ? 'h-[244px] cursor-pointer border-[#7a451f] shadow-[0_14px_28px_rgba(122,69,31,0.18)] hover:-translate-y-2.5 sm:h-[268px]'
                      : 'h-[222px] cursor-default border-[#d4d4d8] bg-[#e4e4e7] shadow-xs hover:-translate-y-1 sm:h-[244px]'
                  } ${isSliderFocused ? '-translate-y-2' : ''}`}
                  style={
                    isAvailable
                      ? {
                          background:
                            'linear-gradient(135deg, #b56c37 0%, #9a5b2c 52%, #723f1b 100%)',
                          color: book.spineTextColor,
                        }
                      : {
                          backgroundColor: book.spineColor,
                          color: book.spineTextColor,
                        }
                  }
                >
                  {/* Top Binding Line & Sequence Number + Volume Roman Numeral */}
                  <div className="w-full px-3 pt-4">
                    <div
                      className="mb-3 h-[1px] w-full opacity-55"
                      style={{ backgroundColor: book.spineAccent }}
                    />
                    <div className="flex items-baseline justify-between">
                      <span
                        className="font-serif text-2xl font-semibold tabular-nums leading-none"
                        style={{ color: book.spineTextColor }}
                      >
                        {book.number}
                      </span>
                      <span
                        className="font-serif text-[11px] uppercase tracking-[0.18em] opacity-85"
                        style={{ color: book.spineTextColor }}
                      >
                        {book.roman}
                      </span>
                    </div>
                  </div>

                  {/* Subtle Spine Title */}
                  <div className="px-3 py-2">
                    <p
                      className={`line-clamp-4 font-serif text-xs leading-snug ${
                        isAvailable ? 'font-medium text-[#fff9f0]' : 'font-normal text-[#71717a]'
                      }`}
                    >
                      {book.title}
                    </p>
                  </div>

                  {/* Clean Bottom Spine Rule (no OPEN FOLIO badge) */}
                  <div className="w-full px-3 pb-3.5">
                    {!isAvailable && (
                      <p className="text-[10px] uppercase tracking-[0.16em] text-[#8e8e93]">
                        Unavailable
                      </p>
                    )}
                    <div
                      className="mt-2 h-[1px] w-full opacity-55"
                      style={{ backgroundColor: book.spineAccent }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Minimalist Horizontal Shelf Ledge */}
          <div
            aria-hidden="true"
            className="relative z-10 h-[12px] w-full rounded-[2px] border border-[#d4d4d8] bg-gradient-to-b from-[#f4f4f5] to-[#e4e4e7] shadow-[0_12px_28px_rgba(0,0,0,0.08)]"
          />
        </section>
      </main>

      {/* Wide Hover-Opened Cover Slider Covering Entire Bookshelf Footprint */}
      {sliderBookNumber !== null && activeSliderBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Volume cover slider"
          data-testid="book-cover-slider-backdrop"
          className={`fixed inset-0 z-40 flex items-center justify-center bg-[#ffffff]/88 px-6 py-6 sm:px-10 ${
            isClosingSlider ? 'animate-slider-backdrop-out' : 'animate-slider-backdrop-in'
          }`}
          onClick={dismissSlider}
        >
          {/* Wide Slider Frame spanning across all 6 shelf positions */}
          <div
            data-testid="book-cover-slider"
            className={`relative w-full max-w-[940px] border border-[#18181b]/15 bg-[#ffffff] p-5 shadow-[0_32px_84px_rgba(17,17,17,0.16)] sm:p-8 ${
              isClosingSlider ? 'animate-slider-out' : 'animate-slider-in'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Subtle Close Action Clear of Artwork */}
            <button
              type="button"
              onClick={dismissSlider}
              aria-label="Close cover preview"
              className="absolute -right-3.5 -top-3.5 z-30 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#18181b]/18 bg-[#ffffff] text-[#52525b] shadow-sm transition-colors hover:border-[#18181b] hover:text-[#111111]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Left Margin Bobbing & Pulsing Arrow (when books exist to the left) */}
            {directionState.hasLeft && directionState.prevBookNumber !== null && (
              <button
                type="button"
                data-testid="slider-arrow-left"
                aria-label={`Previous volume (${directionState.prevBookNumber})`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSliderBookNumber((prev) =>
                    prev === null ? 1 : stepBookSlider(prev, -1)
                  );
                }}
                className="animate-bob-left absolute -left-5 top-1/2 z-30 flex h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#9a5b2c]/45 bg-[#ffffff] text-[#18181b] transition-colors hover:border-[#9a5b2c] hover:text-[#9a5b2c] sm:-left-6"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
            )}

            {/* Right Margin Bobbing & Pulsing Arrow (when books exist to the right) */}
            {directionState.hasRight && directionState.nextBookNumber !== null && (
              <button
                type="button"
                data-testid="slider-arrow-right"
                aria-label={`Next volume (${directionState.nextBookNumber})`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSliderBookNumber((prev) =>
                    prev === null ? 1 : stepBookSlider(prev, 1)
                  );
                }}
                className="animate-bob-right absolute -right-5 top-1/2 z-30 flex h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#9a5b2c]/45 bg-[#ffffff] text-[#18181b] transition-colors hover:border-[#9a5b2c] hover:text-[#9a5b2c] sm:-right-6"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            )}

            {/* Smooth Sliding Viewport Track Across All 6 Books */}
            <div className="overflow-hidden">
              <div
                className="flex transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform: `translateX(-${(sliderBookNumber - 1) * 100}%)`,
                }}
              >
                {COMPENDIUM_BOOKS.map((book) => (
                  <div key={book.number} className="w-full shrink-0">
                    {book.available && book.coverImage ? (
                      <button
                        type="button"
                        data-testid={`slider-open-book-${book.number}`}
                        onClick={() => onOpenBook(book.number)}
                        className="group grid w-full cursor-pointer grid-cols-1 items-center gap-6 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9a5b2c] md:grid-cols-[380px_1fr] md:gap-10"
                      >
                        <div className="relative overflow-hidden border border-[#18181b]/10 bg-[#faf7f2]">
                          {!coverFailed ? (
                            <img
                              src={book.coverImage}
                              alt={`Cover of ${book.subtitle}: ${book.title}`}
                              referrerPolicy="no-referrer"
                              onError={() => setCoverFailed(true)}
                              className="block aspect-[23/24] w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                            />
                          ) : (
                            <div className="flex aspect-[23/24] w-full flex-col items-center justify-center bg-[#f4efe6] p-8 text-center">
                              <p className="font-serif text-2xl font-semibold text-[#18181b]">
                                {book.subtitle}
                              </p>
                              <p className="mt-2 font-serif text-base text-[#52525b]">
                                {book.title}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col justify-center pr-2">
                          <p className="text-xs uppercase tracking-[0.18em] text-[#9a5b2c]">
                            {book.subtitle} · Book {book.number} of {COMPENDIUM_BOOKS.length} · Available
                          </p>
                          <h2 className="mt-3 font-serif text-2xl font-semibold leading-snug text-[#18181b] sm:text-3xl">
                            {book.title}
                          </h2>
                          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#52525b]">
                            {book.summary}
                          </p>
                          <div className="mt-7">
                            <span className="inline-flex items-center gap-2 whitespace-nowrap border border-[#18181b] bg-[#18181b] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.12em] text-[#ffffff] transition-colors group-hover:border-[#9a5b2c] group-hover:bg-[#9a5b2c]">
                              <span>Open Book {book.number}</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </div>
                        </div>
                      </button>
                    ) : (
                      <div className="grid w-full grid-cols-1 items-center gap-6 md:grid-cols-[380px_1fr] md:gap-10">
                        <GreyUnavailableCoverPlate book={book} />
                        <div className="flex flex-col justify-center pr-2">
                          <p className="text-xs uppercase tracking-[0.18em] text-[#71717a]">
                            {book.subtitle} · Book {book.number} of {COMPENDIUM_BOOKS.length} · Unavailable
                          </p>
                          <h2 className="mt-3 font-serif text-2xl font-medium leading-snug text-[#3f3f46] sm:text-3xl">
                            {book.title}
                          </h2>
                          <p className="mt-4 max-w-md text-sm leading-relaxed text-[#71717a]">
                            {book.summary}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Subtle Sequence Numerals Footer (1..6) */}
            <div className="mt-6 flex items-center justify-between border-t border-[#18181b]/10 pt-4 text-xs text-[#71717a]">
              <div className="flex items-center gap-2">
                {COMPENDIUM_BOOKS.map((b) => (
                  <button
                    key={b.number}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSliderBookNumber(b.number);
                    }}
                    aria-label={`Preview book ${b.number} (${b.subtitle})`}
                    className={`h-7 w-7 cursor-pointer font-serif text-xs tabular-nums transition-colors ${
                      b.number === sliderBookNumber
                        ? b.available
                          ? 'border border-[#9a5b2c] bg-[#9a5b2c] text-[#ffffff]'
                          : 'border border-[#52525b] bg-[#52525b] text-[#ffffff]'
                        : b.available
                          ? 'text-[#9a5b2c] hover:bg-[#9a5b2c]/10'
                          : 'text-[#a1a1aa] hover:text-[#52525b]'
                    }`}
                  >
                    {b.number}
                  </button>
                ))}
              </div>
              <span className="whitespace-nowrap text-[11px] tracking-[0.06em]">
                Click outside to close
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
