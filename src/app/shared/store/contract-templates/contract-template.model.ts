import {
    ContractTemplateModel,
    CreateContractTemplateDTO,
    ContractTemplateStatsDTO,
    ContractTemplateType,
    ContractTemplateStatus,
    ContractTemplateFilterDTO,
    TemplateVariable
} from "../../models/contract-template.model";

// Re-export pour utilisation dans le store
export {
    ContractTemplateModel,
    CreateContractTemplateDTO,
    ContractTemplateStatsDTO,
    ContractTemplateType,
    ContractTemplateStatus,
    ContractTemplateFilterDTO,
    TemplateVariable
};

// Énumérations importées depuis les modèles partagés

// ContractTemplateModel est importé depuis ../../models/contract-template.model

// TemplateVariable est déjà exporté ci-dessus

export interface TemplateMetadata {
    version: string;
    lastModifiedBy: string;
    tags: string[];
    category: string;
    language: string;
}

// DTOs importés depuis les modèles partagés

// Utiliser ContractTemplateStatsDTO depuis les modèles partagés (déjà exporté)
export { ContractTemplateStatsDTO as TemplateStatistics } from "../../models/contract-template.model";

// Utiliser ContractTemplateFilterDTO depuis les modèles partagés (déjà exporté)
export { ContractTemplateFilterDTO as TemplateFilters } from "../../models/contract-template.model";

// Utiliser ContractTemplateListResponse depuis les modèles partagés
export { ContractTemplateListResponse as TemplateListResponse } from "../../models/contract-template.model";

// Interface pour l'état du store NGXS
export interface ContractTemplateStateModel {
    // Data
    templates: ContractTemplateModel[];
    defaultTemplate: ContractTemplateModel | null;
    currentTemplate: ContractTemplateModel | null;
    recentTemplates: ContractTemplateModel[];
    statistics: ContractTemplateStatsDTO | null;

    // UI State
    loading: boolean;
    loadingTemplate: boolean;
    loadingStatistics: boolean;
    error: string | null;

    // Filters and pagination
    filters: ContractTemplateFilterDTO;
    pagination: {
        total: number;
        page: number;
        totalPages: number;
    };

    // Init state
    initLoadingState: 'NO_LOADED' | 'LOADING' | 'LOADED';
}


