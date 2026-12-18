import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { NISSIS_TERRITORIES, Territory } from '../map/nissisData';

interface TerritoriesIndexOverlayProps {
  activeTerritoryId: string | null;
  onSelectTerritory: (id: string) => void;
  onClose: () => void;
}

const SECTORS: Array<'All' | Territory['sector']> = ['All', 'North', 'Central', 'East', 'West', 'South'];

export function TerritoriesIndexOverlay({
  activeTerritoryId,
  onSelectTerritory,
  onClose,
}: TerritoriesIndexOverlayProps) {
  const [sectorFilter, setSectorFilter] = useState<'All' | Territory['sector']>('All');

  const filtered =
    sectorFilter === 'All'
      ? NISSIS_TERRITORIES
      : NISSIS_TERRITORIES.filter((t) => t.sector === sectorFilter);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gazetteer of Nissis Territories"
      className="editorial-scroll fixed inset-0 z-40 overflow-y-auto bg-[#F5F0E6]/98 px-6 pb-16 pt-24 md:px-12"
    >
      <div className="mx-auto max-w-[1160px]">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#1F1C18]/15 pb-6">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#8C3B2B]">
              Folio Index · 20 Named Lands
            </p>
            <h1 className="mt-2 font-serif text-4xl font-semibold text-[#1F1C18] md:text-5xl">
              Gazetteer of Nissis
            </h1>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 border border-[#1F1C18]/20 px-4 py-2 text-xs font-medium text-[#1F1C18] transition-colors hover:bg-[#1F1C18] hover:text-[#F5F0E6] focus-visible:outline-2 focus-visible:outline-[#8C3B2B]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Close Index</span>
          </button>
        </div>

        {/* Sector Filter Buttons */}
        <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by compass sector">
          {SECTORS.map((sector) => {
            const active = sectorFilter === sector;
            return (
              <button
                key={sector}
                type="button"
                onClick={() => setSectorFilter(sector)}
                className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#8C3B2B] ${
                  active
                    ? 'bg-[#1F1C18] text-[#F5F0E6]'
                    : 'border border-[#1F1C18]/15 bg-[#FAF7F0] text-[#6E6559] hover:text-[#1F1C18]'
                }`}
              >
                {sector}
              </button>
            );
          })}
        </div>

        {/* Clean Hairline Grid of Territories */}
        <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-2 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((territory) => {
            const isCurrent = activeTerritoryId === territory.id;
            return (
              <button
                key={territory.id}
                type="button"
                onClick={() => {
                  onSelectTerritory(territory.id);
                  onClose();
                }}
                className={`group flex items-start justify-between gap-4 border-b border-[#1F1C18]/12 py-4 text-left transition-colors hover:border-[#8C3B2B] focus-visible:outline-2 focus-visible:outline-[#8C3B2B] ${
                  isCurrent ? 'border-[#8C3B2B]' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#6E6559]">
                    <span className="font-mono font-medium text-[#8C3B2B] tabular-nums">
                      {territory.gridRef}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{territory.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{territory.sector}</span>
                  </div>
                  <h2 className="mt-1 font-serif text-2xl font-semibold text-[#1F1C18] transition-colors group-hover:text-[#8C3B2B]">
                    {territory.name}
                  </h2>
                  <p className="mt-0.5 line-clamp-1 text-xs text-[#6E6559]">
                    {territory.subtitle}
                  </p>
                </div>

                <ArrowRight
                  className="mt-3 h-4 w-4 shrink-0 text-[#6E6559] transition-transform group-hover:translate-x-1 group-hover:text-[#8C3B2B]"
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
