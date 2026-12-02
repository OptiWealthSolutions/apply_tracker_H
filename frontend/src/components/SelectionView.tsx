import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ExternalLink,
  Send,
  Check,
  X,
  RefreshCw,
  Globe,
  FileText,
  GraduationCap,
  Bookmark,
} from 'lucide-react';
import type { JobOffer } from '../types';
import { api } from '../api/client';

interface SelectionViewProps {
  offers: JobOffer[];
  onAddToTracker: (offer: JobOffer) => void;
  onDirectApply: (offer: JobOffer) => void;
  onToggleFavorite: (offerId: number) => void;
  onOpenOfferPrep?: (offer: JobOffer) => void;
  onOpenOffersTab: () => void;
}

export const SelectionView: React.FC<SelectionViewProps> = ({
  offers,
  onAddToTracker,
  onDirectApply,
  onToggleFavorite,
  onOpenOfferPrep,
  onOpenOffersTab,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [deskFilter, setDeskFilter] = useState('all');
  const [hubFilter, setHubFilter] = useState('all');
  const [programmeFilter, setProgrammeFilter] = useState<'all' | 'offcycle' | 'summer'>('all');
  const [hideApplied, setHideApplied] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [previewMode, setPreviewMode] = useState<'web' | 'details'>('web');
  const [loadedIframeKey, setLoadedIframeKey] = useState<string>('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const selectedOffers = useMemo(() => {
    return offers
      .filter((o) => o.is_favorite)
      .sort((a, b) => (b.qwen_score || 0) - (a.qwen_score || 0) || b.id - a.id);
  }, [offers]);

  const uniqueDesks = useMemo(
    () => Array.from(new Set(selectedOffers.map((o) => o.desk).filter(Boolean))).sort(),
    [selectedOffers]
  );

  const uniqueLocations = useMemo(
    () => Array.from(new Set(selectedOffers.map((o) => o.location).filter(Boolean))).sort(),
    [selectedOffers]
  );

  const filteredOffers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return selectedOffers.filter((o) => {
      if (hideApplied && o.is_applied) return false;
      if (programmeFilter !== 'all' && (o.programme_type || 'offcycle') !== programmeFilter) return false;
      if (deskFilter !== 'all' && o.desk !== deskFilter) return false;
      if (hubFilter !== 'all' && o.location !== hubFilter) return false;
      if (q) {
        const hay = `${o.title} ${o.company} ${o.desk} ${o.location} ${o.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [selectedOffers, searchQuery, deskFilter, hubFilter, programmeFilter, hideApplied]);

  const effectiveSelectedId = useMemo(() => {
    if (!filteredOffers.length) return null;
    if (selectedId !== null && filteredOffers.some((o) => o.id === selectedId)) {
      return selectedId;
    }
    return filteredOffers[0].id;
  }, [filteredOffers, selectedId]);

  const activeOffer = useMemo(
    () => filteredOffers.find((o) => o.id === effectiveSelectedId) || null,
    [filteredOffers, effectiveSelectedId]
  );

  const iframeKey = activeOffer ? `${activeOffer.id}-${reloadNonce}` : '';
  const iframeLoading = previewMode === 'web' && Boolean(iframeKey) && loadedIframeKey !== iframeKey;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!filteredOffers.length || effectiveSelectedId === null) return;
      const idx = filteredOffers.findIndex((o) => o.id === effectiveSelectedId);
      if (idx === -1) return;
      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = filteredOffers[Math.min(filteredOffers.length - 1, idx + 1)];
        if (next) {
          setSelectedId(next.id);
          setReloadNonce(0);
        }
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = filteredOffers[Math.max(0, idx - 1)];
        if (prev) {
          setSelectedId(prev.id);
          setReloadNonce(0);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filteredOffers, effectiveSelectedId]);

  const parseReasons = (raw?: string): string[] => {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  return (
    <div className="space-y-3">
      {/* Header & Filter Bar */}
      <div className="bg-[#fafafa] border border-[#e5e5e5] p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#111818] flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5 text-[#1f5fbf]" />
            <span>SELECTION · OFFRES CIBLÉES ({filteredOffers.length}/{selectedOffers.length})</span>
          </div>
          <span className="text-[11px] text-[#6b7280] hidden xl:inline">
            Liste à gauche · Preview page web en direct à droite · Raccourcis J/K
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
          <div className="relative min-w-[190px] max-w-[260px] flex-1">
            <Search className="w-3.5 h-3.5 text-[#9ca3af] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrer entreprise, desk, ville..."
              className="sq-input w-full pl-8"
            />
          </div>

          <select
            value={deskFilter}
            onChange={(e) => setDeskFilter(e.target.value)}
            className="sq-input max-w-[210px]"
          >
            <option value="all">Tous desks ({selectedOffers.length})</option>
            {uniqueDesks.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={programmeFilter}
            onChange={(e) => setProgrammeFilter(e.target.value as 'all' | 'offcycle' | 'summer')}
            className="sq-input max-w-[165px]"
          >
            <option value="all">Tous formats</option>
            <option value="offcycle">Off-Cycle 6 mois</option>
            <option value="summer">Summer (10 sem.)</option>
          </select>

          <select
            value={hubFilter}
            onChange={(e) => setHubFilter(e.target.value)}
            className="sq-input max-w-[170px]"
          >
            <option value="all">Tous lieux</option>
            {uniqueLocations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setHideApplied(!hideApplied)}
            className={`sq-btn ${hideApplied ? 'sq-btn-primary' : ''}`}
          >
            Masquer postulées
          </button>
        </div>
      </div>

      {/* Empty State */}
      {selectedOffers.length === 0 ? (
        <div className="sq-card p-10 text-center space-y-3">
          <div className="text-[13px] font-semibold text-[#111818]">
            Aucune offre dans votre Sélection pour le moment.
          </div>
          <p className="text-[12px] text-[#6b7280] max-w-md mx-auto">
            Cliquez sur l'icône marque-page dans Digest ou Offres pour ajouter ou retirer une offre de cet espace de lecture.
          </p>
          <button type="button" onClick={onOpenOffersTab} className="sq-btn sq-btn-primary">
            Parcourir les offres
          </button>
        </div>
      ) : (
        /* Split-pane layout matching Research Platform's "list" preview view */
        <div className="flex flex-col lg:flex-row gap-5 lg:h-[calc(100vh-205px)] min-h-[600px]">
          {/* LEFT COLUMN: List of selected offers */}
          <div className="w-full lg:w-[400px] xl:w-[430px] shrink-0 overflow-y-auto pr-1 space-y-2 max-h-[42vh] lg:max-h-none">
            {filteredOffers.length === 0 ? (
              <div className="border border-[#e5e5e5] bg-white p-6 text-center text-[12px] text-[#6b7280]">
                Aucune offre sélectionnée ne correspond à ces filtres.
              </div>
            ) : (
              filteredOffers.map((offer) => {
                const isActive = activeOffer?.id === offer.id;
                const score = offer.qwen_score;
                const scoreColor =
                  score !== undefined && score >= 80
                    ? 'text-[#1f5fbf]'
                    : score !== undefined && score >= 65
                    ? 'text-[#111818]'
                    : 'text-[#6b7280]';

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
                        <span className="text-[9px] font-semibold uppercase px-1 py-0.2 border border-[#e5e5e5] bg-white text-[#6b7280] shrink-0">
                          {(offer.ats_platform || 'direct').toUpperCase()}
                        </span>
                        <span
                          className={`text-[8.5px] font-bold uppercase px-1 py-0.2 border shrink-0 ${
                            offer.programme_type === 'summer'
                              ? 'bg-[#1f5fbf]/10 text-[#1f5fbf] border-[#1f5fbf]/30'
                              : 'bg-[#fafafa] text-[#4b5563] border-[#e5e5e5]'
                          }`}
                        >
                          {offer.programme_type === 'summer' ? 'SUMMER' : offer.programme_type === 'spring' ? 'SPRING' : 'OFF-CYCLE'}
                        </span>
                        {offer.is_applied && (
                          <span className="text-[9px] font-bold uppercase px-1 py-0.2 bg-[#1f5fbf]/10 text-[#1f5fbf] border border-[#1f5fbf]/30 shrink-0">
                            POSTULÉ
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {score !== undefined && score !== null && (
                          <span className={`text-[11px] font-bold tabular-nums ${scoreColor}`}>
                            {score.toFixed(1)}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(offer.id);
                          }}
                          className="text-[#9ca3af] hover:text-[#c8312b] p-0.5 cursor-pointer"
                          title="Retirer de la Sélection"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-[13px] font-semibold text-[#111818] leading-snug line-clamp-2">
                      {offer.title}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1.5 text-[11px] text-[#6b7280]">
                      <span className="truncate max-w-[160px]">{offer.location}</span>
                      <span>·</span>
                      <span className="truncate max-w-[150px]">{offer.desk}</span>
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

          {/* RIGHT COLUMN: Web Page Preview + Quick Actions */}
          <div className="flex-1 min-w-0 flex flex-col border border-[#e5e5e5] bg-white overflow-hidden">
            {!activeOffer ? (
              <div className="flex-1 flex items-center justify-center text-[12px] text-[#6b7280] p-8">
                Sélectionnez une offre dans la colonne de gauche pour visualiser sa page web.
              </div>
            ) : (
              <>
                {/* Preview Header */}
                <div className="border-b border-[#e5e5e5] bg-[#fafafa] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6b7280] flex items-center gap-2">
                      <span>APERÇU · {activeOffer.company}</span>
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
                    {/* Toggle Page Web vs Fiche Offre */}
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
                        title="Ouvrir la page de candidature dans un nouvel onglet"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Postuler</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => onDirectApply(activeOffer)}
                      className="sq-btn"
                      title="Générer mail + lettre + CV routé"
                    >
                      <Send className="w-3 h-3" />
                      <span>Pitch</span>
                    </button>

                    {onOpenOfferPrep && (
                      <button
                        type="button"
                        onClick={() => onOpenOfferPrep(activeOffer)}
                        className="sq-btn"
                        title="Préparation technique desk & fit ATS"
                      >
                        <GraduationCap className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {activeOffer.is_applied ? (
                      <span className="h-[30px] px-2.5 inline-flex items-center gap-1 text-[11px] font-semibold bg-[#1f5fbf]/10 text-[#1f5fbf] border border-[#1f5fbf]/30">
                        <Check className="w-3 h-3" />
                        Suivi
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAddToTracker(activeOffer)}
                        className="sq-btn"
                        title="Marquer comme postulé dans le Tracker"
                      >
                        <Check className="w-3 h-3" />
                        <span>Postulé</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleFavorite(activeOffer.id)}
                      className="sq-btn hover:text-[#c8312b]"
                      title="Retirer de la Sélection"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* URL Address Strip in Web Preview mode */}
                {previewMode === 'web' && (
                  <div className="border-b border-[#e5e5e5] bg-white px-4 py-1.5 flex items-center justify-between gap-2 text-[11px] shrink-0">
                    <div className="truncate font-mono text-[#6b7280]" title={activeOffer.url || ''}>
                      {activeOffer.url || 'URL non renseignée'}
                    </div>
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
                        title="Recharger la page web depuis la source"
                      >
                        <RefreshCw className={`w-3 h-3 ${iframeLoading ? 'animate-spin' : ''}`} />
                        <span>Recharger</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Preview Body */}
                {previewMode === 'web' ? (
                  <div className="flex-1 min-h-0 relative bg-white">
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
                  <div className="flex-1 overflow-y-auto p-6 space-y-5">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#fafafa] border border-[#e5e5e5] p-3.5">
                      <div>
                        <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#6b7280]">Lieu</div>
                        <div className="text-[12.5px] font-semibold text-[#111818] mt-0.5">{activeOffer.location}</div>
                      </div>
                      <div>
                        <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#6b7280]">Desk</div>
                        <div className="text-[12.5px] font-semibold text-[#111818] mt-0.5">{activeOffer.desk}</div>
                      </div>
                      <div>
                        <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#6b7280]">Début cible</div>
                        <div className="text-[12.5px] font-semibold text-[#111818] mt-0.5">{activeOffer.start_date || 'Flexible'}</div>
                      </div>
                      <div>
                        <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#6b7280]">Contrat</div>
                        <div className="text-[12.5px] font-semibold text-[#111818] mt-0.5">{activeOffer.contract_type}</div>
                      </div>
                    </div>

                    {parseReasons(activeOffer.qwen_reasons).length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6b7280]">
                          ADÉQUATION PROFIL (QWEN3 + RIDGE)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {parseReasons(activeOffer.qwen_reasons).map((reason, idx) => (
                            <span
                              key={idx}
                              className="text-[11px] px-2 py-0.5 border border-[#1f5fbf]/30 bg-[#1f5fbf]/5 text-[#1f5fbf] font-medium"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2 border-t border-[#e5e5e5] pt-4">
                      <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6b7280]">
                        DESCRIPTION DE L'OFFRE
                      </div>
                      <div className="text-[13px] text-[#111818] whitespace-pre-line leading-relaxed">
                        {activeOffer.description}
                      </div>
                    </div>

                    {activeOffer.requirements && (
                      <div className="space-y-2 border-t border-[#e5e5e5] pt-4">
                        <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6b7280]">
                          PRÉREQUIS
                        </div>
                        <div className="text-[13px] text-[#111818] whitespace-pre-line leading-relaxed">
                          {activeOffer.requirements}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
