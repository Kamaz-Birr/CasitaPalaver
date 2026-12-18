import { ArrowRight, X } from 'lucide-react';
import { Territory, getTerritoryById } from '../map/nissisData';

interface MonographSheetProps {
  territory: Territory;
  onClose: () => void;
  onSelectTerritory: (id: string) => void;
  onStepNext: () => void;
}

export function MonographSheet({
  territory,
  onClose,
  onSelectTerritory,
  onStepNext,
}: MonographSheetProps) {
  const neighborTerritories = territory.neighbors
    .map((id) => getTerritoryById(id))
    .filter((t): t is Territory => Boolean(t));

  return (
    <aside
      aria-label={`${territory.name} monograph`}
      className="editorial-scroll fixed bottom-28 left-4 right-4 top-auto z-20 flex max-h-[44vh] flex-col justify-between overflow-y-auto border border-[#1F1C18]/15 bg-[#FAF7F0]/96 p-5 shadow-sm md:bottom-24 md:left-auto md:right-8 md:top-20 md:max-h-none md:w-[400px] md:p-6"
    >
      <div>
        {/* Top Metadata & Return */}
        <div className="flex items-center justify-between gap-4 border-b border-[#1F1C18]/12 pb-2.5">
          <div className="flex items-center gap-2 text-xs text-[#6E6559]">
            <span className="font-mono font-medium text-[#8C3B2B] tabular-nums">
              Grid {territory.gridRef}
            </span>
            <span aria-hidden="true">·</span>
            <span>{territory.sector}</span>
            <span aria-hidden="true">·</span>
            <span>{territory.category}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Return to map overview"
            className="flex h-8 w-8 items-center justify-center text-[#6E6559] transition-colors hover:text-[#1F1C18] focus-visible:outline-2 focus-visible:outline-[#8C3B2B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Title & Subtitle */}
        <h1 className="mt-4 font-serif text-3xl font-semibold leading-tight text-[#1F1C18]">
          {territory.name}
        </h1>
        <p className="mt-1 font-serif text-sm italic text-[#6E6559]">
          {territory.subtitle}
        </p>

        {/* Topographic Ledger (Unboxed Key-Value) */}
        <dl className="mt-4 grid grid-cols-1 gap-1.5 border-y border-[#1F1C18]/12 py-2.5 text-xs">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-[#6E6559]">Elevation</dt>
            <dd className="font-mono font-medium text-[#1F1C18] tabular-nums">
              {territory.elevationLabel}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-[#6E6559]">Atmosphere</dt>
            <dd className="text-right text-[#1F1C18]">{territory.climateNote}</dd>
          </div>
        </dl>

        {/* Editorial Chronicle Prose with Drop Cap */}
        <div className="didot-body mt-4 space-y-3 font-didot text-[15px] leading-[1.68] tracking-[0.005em] text-[#29241E] antialiased">
          {territory.chronicle.map((paragraph, index) => (
            <p
              key={index}
              className={
                index === 0
                  ? 'first-letter:float-left first-letter:mr-2.5 first-letter:mt-0.5 first-letter:font-didot first-letter:text-4xl first-letter:font-normal first-letter:leading-none first-letter:text-[#8C3B2B]'
                  : ''
              }
            >
              {paragraph.split(/(\*\*[^*]+\*\*)/g).map((part, partIndex) =>
                part.startsWith('**') && part.endsWith('**') ? (
                  <strong key={partIndex} className="font-semibold text-[#1F1C18]">
                    {part.slice(2, -2)}
                  </strong>
                ) : (
                  part
                )
              )}
            </p>
          ))}
        </div>

        {/* Archival Field Note */}
        <p className="mt-4 border-t border-[#1F1C18]/10 pt-2.5 font-serif text-xs italic text-[#6E6559]">
          Plate Note — {territory.fieldNote}
        </p>

        {/* Adjacent Overland Passages */}
        {neighborTerritories.length > 0 && (
          <div className="mt-4">
            <h2 className="text-xs font-medium tracking-wide text-[#6E6559]">
              Adjacent Passages
            </h2>
            <div className="mt-2 flex flex-col divide-y divide-[#1F1C18]/10 border-y border-[#1F1C18]/10">
              {neighborTerritories.map((neighbor) => (
                <button
                  key={neighbor.id}
                  type="button"
                  onClick={() => onSelectTerritory(neighbor.id)}
                  className="group flex items-center justify-between py-2 text-left transition-colors hover:text-[#8C3B2B] focus-visible:outline-2 focus-visible:outline-[#8C3B2B]"
                >
                  <span className="flex items-baseline gap-2.5">
                    <span className="font-mono text-[11px] text-[#6E6559] tabular-nums">
                      {neighbor.gridRef}
                    </span>
                    <span className="font-serif text-base font-medium text-[#1F1C18] group-hover:text-[#8C3B2B]">
                      {neighbor.name}
                    </span>
                  </span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-[#6E6559] transition-transform group-hover:translate-x-0.5 group-hover:text-[#8C3B2B]"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sheet Footer Actions */}
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#1F1C18]/12 pt-3">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-2 text-xs font-medium text-[#6E6559] transition-colors hover:text-[#1F1C18] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#8C3B2B]"
        >
          Back to Overview
        </button>
        <button
          type="button"
          onClick={onStepNext}
          className="flex items-center gap-1.5 border border-[#1F1C18] bg-[#1F1C18] px-4 py-2 text-xs font-medium text-[#F5F0E6] transition-colors hover:border-[#8C3B2B] hover:bg-[#8C3B2B] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#8C3B2B]"
        >
          <span>Continue Journey</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
