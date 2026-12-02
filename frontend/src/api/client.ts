import type {
  JobOffer,
  Application,
  UserProfile,
  RecommendationResponse,
  ApplyPitchResponse,
  AnalyticsData,
  ApplicationStatus,
  SyncResponse,
  BankDirectoryItem,
  LiveBankSearchRequest,
  LiveBankSearchResultItem,
  CVInfo,
  DeskInterviewPrepResponse,
  ATSFitBreakdown,
  CVAuditResponse,
  CoverLetterAuditResponse,
  FirmInterviewExpectation,
  EducationalResource,
  DigestResponse,
  SuggestedBoutique,
  SummerSpringPortal,
} from '../types';

const API_BASE = '/api';

export const api = {
  // Daily Digest & Qwen3 + Ridge Engine
  async getDailyDigest(
    windowDays: number = 7,
    startPeriod: string = 'all',
    excludePureQuant: boolean = true,
    atsPlatform: string = 'all',
    noLoginOnly: boolean = false
  ): Promise<DigestResponse> {
    const params = new URLSearchParams({
      window_days: String(windowDays),
      start_period: startPeriod,
      exclude_pure_quant: String(excludePureQuant),
      ats_platform: atsPlatform,
      no_login_only: String(noLoginOnly),
    });
    const res = await fetch(`${API_BASE}/digest?${params.toString()}`);
    if (!res.ok) throw new Error('Erreur lors du chargement du Daily Digest');
    return res.json();
  },

  async recalibrateEmbeddings(): Promise<{ status: string; engine_name: string; ollama_active: boolean; ridge_samples: number; evaluated: number }> {
    const res = await fetch(`${API_BASE}/embeddings/recalibrate`, { method: 'POST' });
    if (!res.ok) throw new Error('Erreur lors de la recalibration Qwen3 + Ridge');
    return res.json();
  },

  async dismissOffer(offerId: number): Promise<{ id: number; is_dismissed: boolean }> {
    const res = await fetch(`${API_BASE}/offers/${offerId}/dismiss`, { method: 'POST' });
    if (!res.ok) throw new Error("Erreur lors du rejet de l'offre");
    return res.json();
  },

  async restoreOffer(offerId: number): Promise<{ id: number; is_dismissed: boolean }> {
    const res = await fetch(`${API_BASE}/offers/${offerId}/restore`, { method: 'POST' });
    if (!res.ok) throw new Error("Erreur lors de la restauration de l'offre");
    return res.json();
  },

  // Real Live Synchronization & Link Verification Engine
  async syncRealOffers(): Promise<SyncResponse> {
    const res = await fetch(`${API_BASE}/sync`, { method: 'POST' });
    if (!res.ok) throw new Error('Erreur lors de la synchronisation des offres');
    return res.json();
  },

  async verifyAllLinks(): Promise<{ status: string; total_checked: number; valid_links: number; dead_links: number; protected_skipped?: number }> {
    const res = await fetch(`${API_BASE}/offers/verify-links`, { method: 'POST' });
    if (!res.ok) throw new Error('Erreur lors de la vérification des liens');
    return res.json();
  },

  async getAtsHealth(): Promise<{ total_boards: number; quarantined_boards: string[] }> {
    const res = await fetch(`${API_BASE}/ats/health`);
    if (!res.ok) throw new Error('Erreur lors de la récupération du statut ATS');
    return res.json();
  },

  getExportCsvUrl(): string {
    return `${API_BASE}/export/csv`;
  },

  getExportOffersCsvUrl(params?: {
    query?: string;
    desk?: string;
    location?: string;
    ats_platform?: string;
    no_login_only?: boolean;
    start_period?: string;
    exclude_pure_quant?: boolean;
    only_favorites?: boolean;
  }): string {
    const queryParams = new URLSearchParams();
    if (params?.query) queryParams.append('query', params.query);
    if (params?.desk && params.desk !== 'all') queryParams.append('desk', params.desk);
    if (params?.location && params.location !== 'all') queryParams.append('location', params.location);
    if (params?.ats_platform && params.ats_platform !== 'all') queryParams.append('ats_platform', params.ats_platform);
    if (params?.no_login_only) queryParams.append('no_login_only', 'true');
    if (params?.start_period && params.start_period !== 'all') queryParams.append('start_period', params.start_period);
    if (params?.exclude_pure_quant !== undefined) queryParams.append('exclude_pure_quant', String(params.exclude_pure_quant));
    if (params?.only_favorites) queryParams.append('only_favorites', 'true');
    const qs = queryParams.toString();
    return qs ? `${API_BASE}/export/offers/csv?${qs}` : `${API_BASE}/export/offers/csv`;
  },

  // Job Offers
  async getOffers(params?: {
    query?: string;
    desk?: string;
    location?: string;
    company?: string;
    start_period?: string;
    duration?: string;
    only_favorites?: boolean;
    only_verified?: boolean;
  }): Promise<JobOffer[]> {
    const queryParams = new URLSearchParams();
    if (params?.query) queryParams.append('query', params.query);
    if (params?.desk && params.desk !== 'Tous') queryParams.append('desk', params.desk);
    if (params?.location && params.location !== 'Toutes') queryParams.append('location', params.location);
    if (params?.company && params.company !== 'Toutes') queryParams.append('company', params.company);
    if (params?.start_period && params.start_period !== 'Toutes') queryParams.append('start_period', params.start_period);
    if (params?.duration && params.duration !== 'Toutes') queryParams.append('duration', params.duration);
    if (params?.only_favorites) queryParams.append('only_favorites', 'true');
    if (params?.only_verified !== undefined) queryParams.append('only_verified', params.only_verified ? 'true' : 'false');

    const res = await fetch(`${API_BASE}/offers?${queryParams.toString()}`);
    if (!res.ok) throw new Error('Erreur lors du chargement des offres');
    return res.json();
  },

  async toggleFavorite(offerId: number): Promise<{ id: number; is_favorite: boolean }> {
    const res = await fetch(`${API_BASE}/offers/${offerId}/toggle-favorite`, { method: 'POST' });
    if (!res.ok) throw new Error('Erreur lors de la mise en favori');
    return res.json();
  },

  async deleteOffer(offerId: number): Promise<void> {
    const res = await fetch(`${API_BASE}/offers/${offerId}`, { method: 'DELETE' });
    if (!res.ok) throw new Error("Erreur lors de la suppression de l'offre");
  },

  // Applications
  async getApplications(statusFilter?: string): Promise<Application[]> {
    const url = statusFilter && statusFilter !== 'all'
      ? `${API_BASE}/applications?status_filter=${encodeURIComponent(statusFilter)}`
      : `${API_BASE}/applications`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Erreur lors du chargement des candidatures');
    return res.json();
  },

  async createApplication(data: Partial<Application>): Promise<Application> {
    const res = await fetch(`${API_BASE}/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Erreur lors de la création de la candidature');
    return res.json();
  },

  async updateApplication(id: number, data: Partial<Application>): Promise<Application> {
    const res = await fetch(`${API_BASE}/applications/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Erreur lors de la mise à jour de la candidature');
    return res.json();
  },

  async updateApplicationStatus(id: number, status: ApplicationStatus): Promise<Application> {
    return this.updateApplication(id, { status });
  },

  async deleteApplication(id: number): Promise<void> {
    const res = await fetch(`${API_BASE}/applications/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Erreur lors de la suppression de la candidature');
  },

  // Scraper
  async scrapeSearch(keywords: string, location: string = 'Paris', limit: number = 15): Promise<JobOffer[]> {
    const res = await fetch(`${API_BASE}/scrape/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keywords, location, limit, scrape_google: true }),
    });
    if (!res.ok) throw new Error('Erreur lors du scraping des offres');
    return res.json();
  },

  async scrapeUrl(url: string): Promise<JobOffer> {
    const res = await fetch(`${API_BASE}/scrape/url`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    if (!res.ok) throw new Error("Erreur lors de l'extraction de l'URL");
    return res.json();
  },

  // KNN Recommendations
  async getKnnRecommendations(): Promise<RecommendationResponse> {
    const res = await fetch(`${API_BASE}/recommendations/knn`);
    if (!res.ok) throw new Error('Erreur lors du calcul des recommandations KNN');
    return res.json();
  },

  // User Profile
  async getProfile(): Promise<UserProfile> {
    const res = await fetch(`${API_BASE}/profile`);
    if (!res.ok) throw new Error('Erreur lors de la récupération du profil');
    return res.json();
  },

  async updateProfile(profile: Partial<UserProfile>): Promise<UserProfile> {
    const res = await fetch(`${API_BASE}/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    });
    if (!res.ok) throw new Error('Erreur lors de la mise à jour des préférences');
    return res.json();
  },

  // Pitch & Direct Apply Generator
  async generatePitch(data: {
    offer_id?: number;
    job_title: string;
    company: string;
    desk: string;
    direct_email?: string;
    location?: string;
    contact_name?: string;
    offer_description?: string;
    offer_requirements?: string;
    use_llm?: boolean;
  }): Promise<ApplyPitchResponse> {
    const res = await fetch(`${API_BASE}/pitch/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('Erreur lors de la génération du pitch');
    return res.json();
  },

  // Analytics
  async getAnalytics(): Promise<AnalyticsData> {
    const res = await fetch(`${API_BASE}/analytics`);
    if (!res.ok) throw new Error('Erreur lors de la récupération des analytics');
    return res.json();
  },

  // Bank Career Portals & Live Queries
  async getBankDirectory(): Promise<BankDirectoryItem[]> {
    const res = await fetch(`${API_BASE}/banks/directory`);
    if (!res.ok) throw new Error('Erreur lors de la récupération du répertoire bancaire');
    return res.json();
  },

  async liveBankSearch(req: LiveBankSearchRequest): Promise<LiveBankSearchResultItem[]> {
    const res = await fetch(`${API_BASE}/banks/live-search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
    });
    if (!res.ok) throw new Error('Erreur lors de la recherche en direct sur les portails bancaires');
    return res.json();
  },

  async importBankOffer(offer: LiveBankSearchResultItem): Promise<JobOffer> {
    const res = await fetch(`${API_BASE}/banks/import-offer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(offer),
    });
    if (!res.ok) throw new Error("Erreur lors de l'import de l'offre bancaire");
    return res.json();
  },

  // CV Storage & 2-Variant Streaming
  async getCVList(): Promise<CVInfo[]> {
    const res = await fetch(`${API_BASE}/cv/list`);
    if (!res.ok) throw new Error('Erreur lors du chargement des CVs');
    return res.json();
  },

  async regenerateCVVariants(): Promise<CVInfo[]> {
    const res = await fetch(`${API_BASE}/cv/regenerate-variants`, { method: 'POST' });
    if (!res.ok) throw new Error('Erreur lors de la régénération des CVs');
    return res.json();
  },

  async getCVInfo(variant?: string): Promise<CVInfo> {
    const url = variant ? `${API_BASE}/cv/info?variant=${encodeURIComponent(variant)}` : `${API_BASE}/cv/info`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Erreur lors de la récupération des informations du CV');
    return res.json();
  },

  getCVViewUrl(variant?: string): string {
    return variant ? `${API_BASE}/cv/view?variant=${encodeURIComponent(variant)}` : `${API_BASE}/cv/view`;
  },

  getCVDownloadUrl(variant?: string): string {
    return variant ? `${API_BASE}/cv/download?variant=${encodeURIComponent(variant)}` : `${API_BASE}/cv/download`;
  },

  async uploadCV(file: File, variant: string = 'trading'): Promise<CVInfo> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/cv/upload?variant=${encodeURIComponent(variant)}`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) throw new Error("Erreur lors de l'upload du CV");
    return res.json();
  },

  // WTTJ & JobTeaser EDHEC Importers
  async importJobteaserOrWttjText(rawText: string, source: string = 'JobTeaser EDHEC'): Promise<{ status: string; source: string; added: number; total_processed: number }> {
    const res = await fetch(`${API_BASE}/import/jobteaser-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw_text: rawText, source }),
    });
    if (!res.ok) throw new Error("Aucune offre détectée dans le texte collé");
    return res.json();
  },

  // Technical Interview Prep Guide
  async getInterviewPrep(desk?: string): Promise<DeskInterviewPrepResponse> {
    const url = desk ? `${API_BASE}/interview-prep?desk=${encodeURIComponent(desk)}` : `${API_BASE}/interview-prep`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Erreur lors du chargement du guide d entretien');
    return res.json();
  },

  async getOfferInterviewPrep(offerId: number): Promise<DeskInterviewPrepResponse> {
    const res = await fetch(`${API_BASE}/offers/${offerId}/interview-prep`);
    if (!res.ok) throw new Error('Erreur lors du chargement du guide d entretien pour cette offre');
    return res.json();
  },

  // ATS Fit & Match Analyzer
  async getOfferATSAnalysis(offerId: number): Promise<ATSFitBreakdown> {
    const res = await fetch(`${API_BASE}/offers/${offerId}/ats-analysis`);
    if (!res.ok) throw new Error("Erreur lors de l'analyse ATS de cette offre");
    return res.json();
  },

  // CV & Cover Letter Quality / Keyword Ranking Audit
  async auditCurrentCV(): Promise<CVAuditResponse> {
    const res = await fetch(`${API_BASE}/cv/audit/current`);
    if (!res.ok) throw new Error("Erreur lors de l'audit du CV actif");
    return res.json();
  },

  async auditCV(cvText?: string, targetCategory?: string): Promise<CVAuditResponse> {
    const res = await fetch(`${API_BASE}/cv/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cv_text: cvText, target_category: targetCategory }),
    });
    if (!res.ok) throw new Error("Erreur lors de l'audit du CV");
    return res.json();
  },

  async auditCoverLetter(
    coverLetterText: string,
    targetCompany?: string,
    targetRole?: string
  ): Promise<CoverLetterAuditResponse> {
    const res = await fetch(`${API_BASE}/cover-letter/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cover_letter_text: coverLetterText,
        target_company: targetCompany,
        target_role: targetRole,
      }),
    });
    if (!res.ok) throw new Error("Erreur lors de l'audit de la lettre de motivation");
    return res.json();
  },

  // Firm Expectations & Educational Resources
  async getFirmExpectations(sector?: string): Promise<FirmInterviewExpectation[]> {
    const url = sector && sector !== 'all' ? `${API_BASE}/firms/expectations?sector=${encodeURIComponent(sector)}` : `${API_BASE}/firms/expectations`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Erreur lors du chargement des attentes par entreprise');
    return res.json();
  },

  async getEducationalResources(sector?: string, type?: string): Promise<EducationalResource[]> {
    const params = new URLSearchParams();
    if (sector && sector !== 'all') params.append('sector', sector);
    if (type && type !== 'all') params.append('type', type);
    const queryString = params.toString();
    const url = queryString ? `${API_BASE}/resources?${queryString}` : `${API_BASE}/resources`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Erreur lors du chargement des ressources de formation');
    return res.json();
  },

  async getSuggestedBoutiques(category?: string, hub?: string): Promise<SuggestedBoutique[]> {
    const params = new URLSearchParams();
    if (category && category !== 'all') params.append('category', category);
    if (hub && hub !== 'all') params.append('hub', hub);
    const qs = params.toString();
    const url = qs ? `${API_BASE}/suggestions?${qs}` : `${API_BASE}/suggestions`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Erreur lors du chargement des suggestions de boutiques');
    return res.json();
  },

  async enrichSuggestedBoutiques(): Promise<{
    status: string;
    total_boutiques: number;
    verified_emails_count: number;
    inferred_emails_count: number;
    with_key_people_count: number;
  }> {
    const res = await fetch(`${API_BASE}/suggestions/enrich`, { method: 'POST' });
    if (!res.ok) throw new Error('Erreur lors du scraping des contacts et liens LinkedIn');
    return res.json();
  },

  getOfferWebPreviewUrl(offerId: number, refresh: boolean = false): string {
    return refresh
      ? `${API_BASE}/offers/${offerId}/web-preview?refresh=true`
      : `${API_BASE}/offers/${offerId}/web-preview`;
  },

  async setSelection(offerIds: number[], replace: boolean = false): Promise<{ status: string; updated_ids: number[]; total_selected: number }> {
    const res = await fetch(`${API_BASE}/selection/set`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offer_ids: offerIds, replace }),
    });
    if (!res.ok) throw new Error('Erreur lors de la mise à jour de la sélection');
    return res.json();
  },

  async getSummerSpringPortals(): Promise<SummerSpringPortal[]> {
    const res = await fetch(`${API_BASE}/summer-spring/portals`);
    if (!res.ok) throw new Error('Erreur lors du chargement des portails Summer & Spring');
    return res.json();
  },
};



