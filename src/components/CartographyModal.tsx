import { useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { NISSIS_TERRITORIES } from '../map/nissisData';

interface CartographyModalProps {
  backendLabel: string;
  onSelectTerritory: (id: string) => void;
  onClose: () => void;
}

export function CartographyModal({
  backendLabel,
  onSelectTerritory,
  onClose,
}: CartographyModalProps) {
  const [selectedRow, setSelectedRow] = useState<'ALL' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F'>('ALL');
  const rows: Array<'ALL' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F'> = ['ALL', 'A', 'B', 'C', 'D', 'E', 'F'];

  const matchingTerritories =
    selectedRow === 'ALL'
      ? NISSIS_TERRITORIES
      : NISSIS_TERRITORIES.filter((t) => {
          const rowIndex = Math.min(5, Math.max(0, Math.floor(t.v)));
          return String.fromCharCode(65 + rowIndex) === selectedRow;
        });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cartography and Original Nissis Plate"
      className="editorial-scroll fixed inset-0 z-40 overflow-y-auto bg-[#F5F0E6]/98 px-6 pb-16 pt-24 md:px-12"
    >
      <div className="mx-auto max-w-[1160px]">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#1F1C18]/15 pb-6">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#8C3B2B]">
              Source Manuscript Plate · {backendLabel} Relief Reconstruction
            </p>
            <h1 className="mt-2 font-serif text-4xl font-semibold text-[#1F1C18] md:text-5xl">
              Cartography of Nissis
            </h1>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 border border-[#1F1C18]/20 px-4 py-2 text-xs font-medium text-[#1F1C18] transition-colors hover:bg-[#1F1C18] hover:text-[#F5F0E6] focus-visible:outline-2 focus-visible:outline-[#8C3B2B]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Return to Atlas</span>
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
          {/* Original Uploaded Nissis Manuscript Image */}
          <figure className="lg:col-span-7">
            <div className="border border-[#1F1C18]/20 bg-white p-3 shadow-sm">
              <img
                src="/assets/aistudio/Nissis_dc3286de.png"
                alt="Original ruled manuscript map of Nissis showing grid rows A through F and columns 1 through 8"
                referrerPolicy="no-referrer"
                className="h-auto w-full object-contain"
              />
            </div>
            <figcaption className="mt-3 font-serif text-xs italic text-[#6E6559]">
              Plate I — Original manuscript survey of Nissis (8×6 meridian grid, A1–F8), transcribed directly into the 3D WebGPU topographic heightfield.
            </figcaption>
          </figure>

          {/* Meridian Row Inspector & Direct Dive List */}
          <div className="lg:col-span-5">
            <h2 className="font-serif text-2xl font-semibold text-[#1F1C18]">
              Survey Notes &amp; Grid Translation
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#29241E]">
              Every landform from the original ink plate—from the dense stipple of The Greean Forest in A1–B2 to the jagged eastern wall of The Rocky Ridge and the sweeping course of The Great Mid-River—is sculpted into continuous 3D parchment relief with procedural contour hatching.
            </p>

            <div className="mt-6">
              <p className="text-xs font-medium text-[#6E6559]">
                Inspect by Manuscript Row
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {rows.map((row) => (
                  <button
                    key={row}
                    type="button"
                    onClick={() => setSelectedRow(row)}
                    className={`px-3 py-1 font-mono text-xs transition-colors focus-visible:outline-2 focus-visible:outline-[#8C3B2B] ${
                      selectedRow === row
                        ? 'bg-[#1F1C18] text-[#F5F0E6]'
                        : 'border border-[#1F1C18]/15 bg-[#FAF7F0] text-[#6E6559] hover:text-[#1F1C18]'
                    }`}
                  >
                    {row === 'ALL' ? 'All Rows' : `Row ${row}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 divide-y divide-[#1F1C18]/10 border-y border-[#1F1C18]/12">
              {matchingTerritories.map((territory) => (
                <button
                  key={territory.id}
                  type="button"
                  onClick={() => {
                    onSelectTerritory(territory.id);
                    onClose();
                  }}
                  className="group flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-[#8C3B2B] focus-visible:outline-2 focus-visible:outline-[#8C3B2B]"
                >
                  <span className="flex items-baseline gap-3">
                    <span className="w-14 font-mono text-xs text-[#8C3B2B] tabular-nums">
                      {territory.gridRef}
                    </span>
                    <span className="font-serif text-lg font-medium text-[#1F1C18] group-hover:text-[#8C3B2B]">
                      {territory.name}
                    </span>
                  </span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-[#6E6559] transition-transform group-hover:translate-x-1 group-hover:text-[#8C3B2B]"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
