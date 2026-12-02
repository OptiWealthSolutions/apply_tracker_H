import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ExternalLink,
  Send,
  Check,
  RefreshCw,
  Globe,
  FileText,
  GraduationCap,
  Bookmark,
  Calendar,
  Compass,
} from 'lucide-react';
import type { JobOffer, SummerSpringPortal } from '../types';
import { api } from '../api/client';

interface SummerSpringViewProps {
  offers: JobOffer[];
  onAddToTracker: (offer: JobOffer) => void;
  onDirectApply: (offer: JobOffer) => void;
  onToggleFavorite: (offerId: number) => void;
  onOpenOfferPrep?: (offer: JobOffer) => void;
}

const NON_MARKET_EXCLUDE = [
  'tax ',
  'internal audit',
  'legal',
  'compliance',
  'corporate systems',
  'software engineer',
  'integration reliability',
  'marketing',
  'human resources',
  'crypto compliance',
];

export const SummerSpringView: React.FC<SummerSpringViewProps> = ({
  offers,
  onAddToTracker,
  onDirectApply,
  onToggleFavorite,
  onOpenOfferPrep,
}) => {
  const [subTab, setSubTab] = useState<'summer' | 'spring_portals'>('summer');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('all');
  const [marketFinanceOnly, setMarketFinanceOnly] = useState(true);
  const [hideApplied, setHideApplied] = useState(false);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [previewMode, setPreviewMode] = useState<'web' | 'details'>('web');
  const [loadedIframeKey, setLoadedIframeKey] = useState<string>('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [portals, setPortals] = useState<SummerSpringPortal[]>([]);
  const [portalsLoading, setPortalsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getSummerSpringPortals()
      .then((data) => {
        if (active) setPortals(data);
      })
      .catch((err) => console.error('Failed to load Summer/Spring portals:', err))
      .finally(() => {
        if (active) setPortalsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const summerOffers = useMemo(() => {
    return offers
      .filter((o) => o.programme_type === 'summer')
      .sort((a, b) => (b.qwen_score || 0) - (a.qwen_score || 0) || b.id - a.id);
  }, [offers]);

  const springOffers = useMemo(() => {
    return offers
      .filter((o) => o.programme_type === 'spring')
      .sort((a, b) => (b.qwen_score || 0) - (a.qwen_score || 0) || b.id - a.id);
  }, [offers]);

  const uniqueLocations = useMemo(
    () => Array.from(new Set(summerOffers.map((o) => o.location).filter(Boolean))).sort(),
    [summerOffers]
  );

  const filteredSummer = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summerOffers.filter((o) => {
      if (hideApplied && o.is_applied) return false;
      if (locationFilter !== 'all' && o.location !== locationFilter) return false;
      if (marketFinanceOnly) {
        const t = (o.title || '').toLowerCase();
        if (NON_MARKET_EXCLUDE.some((bad) => t.includes(bad))) return false;
        if (['hasbro', "l'oréal", 'loreal'].some((c) => (o.company || '').toLowerCase().includes(c))) {
          return false;
        }
      }
      if (q) {
        const hay = `${o.title} ${o.company} ${o.desk} ${o.location} ${o.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [summerOffers, searchQuery, locationFilter, marketFinanceOnly, hideApplied]);

  const effectiveSelectedId = useMemo(() => {
    if (!filteredSummer.length) return null;
    if (selectedId !== null && filteredSummer.some((o) => o.id === selectedId)) {
      return selectedId;
    }
    return filteredSummer[0].id;
  }, [filteredSummer, selectedId]);

  const activeOffer = useMemo(
    () => filteredSummer.find((o) => o.id === effectiveSelectedId) || null,
    [filteredSummer, effectiveSelectedId]
  );

  const iframeKey = activeOffer ? `${activeOffer.id}-${reloadNonce}` : '';
  const iframeLoading = previewMode === 'web' && Boolean(iframeKey) && loadedIframeKey !== iframeKey;

  const filteredPortals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return portals;
    return portals.filter((p) =>
      `${p.company} ${p.programme} ${p.locations} ${p.notes} ${p.eligibility}`.toLowerCase().includes(q)
    );
  }, [portals, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Header Strip */}
      <div className="bg-[#fafafa] border border-[#e5e5e5] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#111818] flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-[#1f5fbf]" />
            <span>SUMMER INTERNSHIPS &amp; SPRING WEEKS · COHORTES STRUCTURÉES 2027</span>
          </div>
          <p className="text-[11px] text-[#6b7280] mt-0.5">
            Programmes distincts des stages Off-Cycle 6 mois : Summer Analyst (8–12 semaines, Juin–Août 2027) et Spring Insights (1–2 semaines, Printemps 2027, tests + HireVue + AC).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('summer')}
            className={`sq-btn ${subTab === 'summer' ? 'sq-btn-primary' : ''}`}
          >
            SUMMER INTERNSHIPS ({summerOffers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('spring_portals')}
            className={`sq-btn ${subTab === 'spring_portals' ? 'sq-btn-primary' : ''}`}
          >
            <Compass className="w-3.5 h-3.5" />
            SPRING WEEKS &amp; PORTAILS ({springOffers.length} · {portals.length})
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: SUMMER INTERNSHIPS (Split-pane list + live web preview) */}
      {subTab === 'summer' && (
        <div className="space-y-3">
          <div className="bg-white border border-[#e5e5e5] p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-[210px] max-w-[300px] flex-1">
                <Search className="w-3.5 h-3.5 text-[#9ca3af] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrer Summer (JPMorgan, Point72, Maven, IMC...)"
                  className="sq-input w-full pl-8"
                />
              </div>

              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="sq-input max-w-[190px]"
              >
                <option value="all">Tous lieux ({summerOffers.length})</option>
                {uniqueLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setMarketFinanceOnly(!marketFinanceOnly)}
                className={`sq-btn ${marketFinanceOnly ? 'bg-[#1f5fbf] text-white border-[#1f5fbf]' : ''}`}
                title="Exclure les programmes Summer hors Finance de Marché (Tax, Audit, Legal, Tech pure)"
              >
                FINANCE DE MARCHÉ UNIQUEMENT
              </button>

              <button
                type="button"
                onClick={() => setHideApplied(!hideApplied)}
                className={`sq-btn ${hideApplied ? 'sq-btn-primary' : ''}`}
              >
                MASQUER POSTULÉES
              </button>
            </div>

            <span className="text-[11px] text-[#6b7280] tabular-nums">
              {filteredSummer.length} Summer affichées
            </span>
          </div>

          <div className="flex flex-col lg:flex-row gap-5 lg:h-[calc(100vh-275px)] min-h-[580px]">
            {/* LEFT COLUMN: Summer Offers List */}
            <div className="w-full lg:w-[400px] xl:w-[430px] shrink-0 overflow-y-auto pr-1 space-y-2 max-h-[42vh] lg:max-h-none">
              {filteredSummer.length === 0 ? (
                <div className="border border-[#e5e5e5] bg-white p-6 text-center text-[12px] text-[#6b7280]">
                  Aucune offre Summer ne correspond à ces filtres.
                </div>
              ) : (
                filteredSummer.map((offer) => {
                  const isActive = activeOffer?.id === offer.id;
                  const score = offer.qwen_score;
                  return (
                    <div
                      key={offer.id}
                      onClick={() => {
                        setSelectedId(offer.id);
                        setReloadNonce(0);
                      }}
                      className={`border p-3 cursor-pointer transition-colors ${
                        isActive
                          ? 'border-black bg-[#fafafa] border-l-[3px] border-l-black'
                          : 'border-[#e5e5e5] bg-white hover:border-[#999999]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6b7280] truncate">
                            {offer.company}
                          </span>
                          <span className="text-[9px] font-bold uppercase px-1 py-0.2 bg-[#1f5fbf]/10 text-[#1f5fbf] border border-[#1f5fbf]/30 shrink-0">
                            SUMMER
                          </span>
                          {offer.is_applied && (
                            <span className="text-[9px] font-bold uppercase px-1 py-0.2 bg-black text-white shrink-0">
                              POSTULÉ
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {score !== undefined && score !== null && (
                            <span className="text-[11px] font-bold tabular-nums text-[#1f5fbf]">
                              {score.toFixed(1)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(offer.id);
                            }}
                            className={`p-0.5 cursor-pointer ${
                              offer.is_favorite ? 'text-[#1f5fbf]' : 'text-[#9ca3af] hover:text-black'
                            }`}
                            title={offer.is_favorite ? 'Retirer de la Sélection' : 'Ajouter à la Sélection'}
                          >
                            <Bookmark className="w-3.5 h-3.5" fill={offer.is_favorite ? 'currentColor' : 'none'} />
                          </button>
                        </div>
                      </div>

                      <div className="text-[13px] font-semibold text-[#111818] leading-snug line-clamp-2">
                        {offer.title}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1.5 text-[11px] text-[#6b7280]">
                        <span className="truncate max-w-[165px]">{offer.location}</span>
                        <span>·</span>
                        <span>{offer.duration_months || '10 semaines'}</span>
                        {offer.start_date && (
                          <>
                            <span>·</span>
                            <span className="text-[#111818] font-medium">{offer.start_date}</span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* RIGHT COLUMN: Web Preview + Actions */}
            <div className="flex-1 min-w-0 flex flex-col border border-[#e5e5e5] bg-white overflow-hidden">
              {!activeOffer ? (
                <div className="flex-1 flex items-center justify-center text-[12px] text-[#6b7280] p-8">
                  Sélectionnez une offre Summer dans la liste de gauche.
                </div>
              ) : (
                <>
                  <div className="border-b border-[#e5e5e5] bg-[#fafafa] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6b7280] flex items-center gap-2">
                        <span>SUMMER 2027 · {activeOffer.company}</span>
                        {activeOffer.qwen_score !== undefined && activeOffer.qwen_score !== null && (
                          <span className="text-[#1f5fbf] tabular-nums">
                            SCORE {activeOffer.qwen_score.toFixed(1)}
                          </span>
                        )}
                      </div>
                      <div className="text-[13.5px] font-bold text-[#111818] truncate">
                        {activeOffer.title}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <div className="inline-flex border border-[#e5e5e5] bg-white">
                        <button
                          type="button"
                          onClick={() => setPreviewMode('web')}
                          className={`px-2.5 h-[30px] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                            previewMode === 'web' ? 'bg-black text-white' : 'text-[#6b7280] hover:text-black'
                          }`}
                        >
                          <Globe className="w-3 h-3" />
                          <span>Page Web</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode('details')}
                          className={`px-2.5 h-[30px] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer border-l border-[#e5e5e5] ${
                            previewMode === 'details' ? 'bg-black text-white' : 'text-[#6b7280] hover:text-black'
                          }`}
                        >
                          <FileText className="w-3 h-3" />
                          <span>Fiche Offre</span>
                        </button>
                      </div>

                      {activeOffer.url && (
                        <a
                          href={activeOffer.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="sq-btn sq-btn-primary"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Postuler</span>
                        </a>
                      )}

                      <button type="button" onClick={() => onDirectApply(activeOffer)} className="sq-btn">
                        <Send className="w-3 h-3" />
                        <span>Pitch</span>
                      </button>

                      {onOpenOfferPrep && (
                        <button
                          type="button"
                          onClick={() => onOpenOfferPrep(activeOffer)}
                          className="sq-btn"
                          title="Préparation technique"
                        >
                          <GraduationCap className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(activeOffer.id)}
                        className={`sq-btn ${activeOffer.is_favorite ? 'bg-black text-white border-black' : ''}`}
                        title={activeOffer.is_favorite ? 'Dans la Sélection' : 'Ajouter à la Sélection'}
                      >
                        <Bookmark className="w-3 h-3" />
                        <span>{activeOffer.is_favorite ? 'Sélectionné' : 'Sélection'}</span>
                      </button>

                      {!activeOffer.is_applied && (
                        <button type="button" onClick={() => onAddToTracker(activeOffer)} className="sq-btn">
                          <Check className="w-3 h-3" />
                          <span>Postulé</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {previewMode === 'web' && (
                    <div className="border-b border-[#e5e5e5] bg-white px-4 py-1.5 flex items-center justify-between gap-2 text-[11px] shrink-0">
                      <div className="truncate font-mono text-[#6b7280]">{activeOffer.url}</div>
                      <div className="flex items-center gap-2 shrink-0">
                        {iframeLoading && (
                          <span className="text-[10px] uppercase tracking-wider text-[#1f5fbf] font-semibold">
                            Chargement…
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setReloadNonce((n) => n + 1)}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#6b7280] hover:text-black cursor-pointer"
                        >
                          <RefreshCw className={`w-3 h-3 ${iframeLoading ? 'animate-spin' : ''}`} />
                          <span>Recharger</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {previewMode === 'web' ? (
                    <div className="flex-1 min-h-0 bg-white">
                      <iframe
                        key={iframeKey}
                        src={api.getOfferWebPreviewUrl(activeOffer.id, reloadNonce > 0)}
                        onLoad={() => setLoadedIframeKey(iframeKey)}
                        sandbox="allow-same-origin allow-popups allow-forms"
                        className="w-full h-full border-0 bg-white"
                        title={`${activeOffer.company} - ${activeOffer.title}`}
                      />
                    </div>
                  ) : (
                    <div className="flex-1 overflow-y-auto p-6 space-y-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#fafafa] border border-[#e5e5e5] p-3.5">
                        <div>
                          <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#6b7280]">Lieu</div>
                          <div className="text-[12.5px] font-semibold mt-0.5">{activeOffer.location}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#6b7280]">Desk</div>
                          <div className="text-[12.5px] font-semibold mt-0.5">{activeOffer.desk}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#6b7280]">Début</div>
                          <div className="text-[12.5px] font-semibold mt-0.5">{activeOffer.start_date || 'Juin 2027'}</div>
                        </div>
                        <div>
                          <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#6b7280]">Durée</div>
                          <div className="text-[12.5px] font-semibold mt-0.5">{activeOffer.duration_months || '10 semaines'}</div>
                        </div>
                      </div>
                      <div className="text-[13px] text-[#111818] whitespace-pre-line leading-relaxed border-t border-[#e5e5e5] pt-4">
                        {activeOffer.description}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: SPRING WEEKS & COHORT PORTALS */}
      {subTab === 'spring_portals' && (
        <div className="space-y-5">
          {springOffers.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6b7280]">
                OFFRES SPRING WEEKS / INSIGHTS DÉTECTÉES ({springOffers.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {springOffers.map((o) => (
                  <div key={o.id} className="sq-card p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase text-[#6b7280]">
                      <span>{o.company}</span>
                      <span className="px-1.5 py-0.5 bg-[#1f5fbf]/10 text-[#1f5fbf] border border-[#1f5fbf]/30">
                        SPRING WEEK
                      </span>
                    </div>
                    <div className="text-[13.5px] font-bold text-[#111818]">{o.title}</div>
                    <div className="text-[11px] text-[#6b7280]">{o.location} · {o.duration_months || '1-2 semaines'}</div>
                    <div className="flex items-center gap-1.5 pt-2 border-t border-[#e5e5e5]">
                      {o.url && (
                        <a href={o.url} target="_blank" rel="noopener noreferrer" className="sq-btn sq-btn-primary">
                          <ExternalLink className="w-3 h-3" />
                          <span>Postuler</span>
                        </a>
                      )}
                      <button type="button" onClick={() => onDirectApply(o)} className="sq-btn">
                        <Send className="w-3 h-3" />
                        <span>Pitch</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#e5e5e5] p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative min-w-[220px] max-w-[360px] flex-1">
              <Search className="w-3.5 h-3.5 text-[#9ca3af] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer banque, hedge fund, market maker (Goldman, Jane Street, Optiver...)"
                className="sq-input w-full pl-8"
              />
            </div>
            <span className="text-[11px] text-[#6b7280]">
              Portails directs des programmes Spring Insight &amp; Summer Analyst 2027 (souvent sur Workday / portails propriétaires)
            </span>
          </div>

          {portalsLoading ? (
            <div className="sq-card p-8 text-center text-[12px] text-[#6b7280]">
              Chargement des portails Spring &amp; Summer 2027...
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPortals.map((p) => (
                <div key={p.id} className="sq-card p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 border-b border-[#e5e5e5] pb-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#1f5fbf]">
                        {p.type}
                      </span>
                      <span className="text-[10.5px] font-semibold text-[#6b7280]">{p.locations}</span>
                    </div>
                    <h3 className="text-[14.5px] font-bold text-[#111818]">{p.company}</h3>
                    <div className="text-[11.5px] font-semibold text-[#111818]">{p.programme}</div>
                    <div className="text-[11px] text-[#4b5563] bg-[#fafafa] border border-[#e5e5e5] p-2 space-y-1">
                      <div>
                        <span className="font-semibold text-[#111818]">Calendrier :</span> {p.timing}
                      </div>
                      <div>
                        <span className="font-semibold text-[#111818]">Cible :</span> {p.eligibility}
                      </div>
                    </div>
                    <p className="text-[11px] text-[#6b7280] leading-relaxed">{p.notes}</p>
                  </div>

                  <div className="pt-2 border-t border-[#e5e5e5] flex justify-end">
                    <a
                      href={p.portal_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="sq-btn sq-btn-primary"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>OUVRIR PORTAIL COHORTE</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
