import api from './api';
import type {
  TokenResponse,
  User,
  Project,
  ProjectListResponse,
  Requirement,
  UploadedDocument,
  ClarificationQuestion,
  SpecificationDocument,
  DocumentVersion,
  TraceabilityLink,
  ChangeImpactReport,
  RequirementAnalyzeResponse,
  SectionImproveResponse,
  ValidationResult,
} from '../types';

// ============================================================
// Auth
// ============================================================

export const authService = {
  register: (data: { email: string; username: string; full_name?: string; password: string }) =>
    api.post<TokenResponse>('/auth/register', data),

  login: (email: string, password: string) =>
    api.post<TokenResponse>('/auth/login', { email, password }),

  logout: () => api.post('/auth/logout'),

  me: () => api.get<User>('/auth/me'),
};

// ============================================================
// Projects
// ============================================================

export const projectService = {
  list: (page = 1, perPage = 20) =>
    api.get<ProjectListResponse>('/projects', { params: { page, per_page: perPage } }),

  get: (id: string) => api.get<Project>(`/projects/${id}`),

  create: (data: { name: string; description?: string; business_domain?: string; objectives?: string; stakeholders?: string }) =>
    api.post<Project>('/projects', data),

  update: (id: string, data: Partial<Project>) => api.patch<Project>(`/projects/${id}`, data),

  delete: (id: string) => api.delete(`/projects/${id}`),
};

// ============================================================
// Requirements
// ============================================================

export const requirementService = {
  analyze: (projectId: string, textInput: string, file?: File) => {
    const formData = new FormData();
    formData.append('text_input', textInput);
    if (file) formData.append('file', file);
    return api.post<RequirementAnalyzeResponse>(
      `/projects/${projectId}/requirements/analyze`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
  },

  list: (projectId: string) =>
    api.get<Requirement[]>(`/projects/${projectId}/requirements`),

  create: (projectId: string, data: Partial<Requirement>) =>
    api.post<Requirement>(`/projects/${projectId}/requirements`, data),

  update: (reqId: string, data: Partial<Requirement>) =>
    api.patch<Requirement>(`/requirements/${reqId}`, data),

  delete: (reqId: string) =>
    api.delete<{ message: string }>(`/requirements/${reqId}`),

  listDocuments: (projectId: string) =>
    api.get<UploadedDocument[]>(`/projects/${projectId}/documents`),

  deleteDocument: (docId: string) =>
    api.delete<{ message: string }>(`/documents/${docId}`),
};

// ============================================================
// Clarifications
// ============================================================

export const clarificationService = {
  list: (projectId: string) =>
    api.get<ClarificationQuestion[]>(`/projects/${projectId}/clarifications`),

  answer: (projectId: string, answers: Array<{ question_id: string; answer?: string; skipped?: boolean }>) =>
    api.post(`/projects/${projectId}/clarifications/answer`, { answers }),

  answerSingle: (questionId: string, answer: string) =>
    api.post<ClarificationQuestion>(`/clarifications/${questionId}/answer`, { answer }),

  regenerate: (projectId: string) =>
    api.post<ClarificationQuestion[]>(`/projects/${projectId}/clarifications/generate`),

  applyToRequirements: (projectId: string) =>
    api.post<{ message: string; updated_count: number; requirements: Requirement[] }>(
      `/projects/${projectId}/clarifications/apply-to-requirements`
    ),
};

// ============================================================
// Documents
// ============================================================

export const documentService = {
  generateBusiness: (projectId: string) =>
    api.post<SpecificationDocument>(`/projects/${projectId}/business-spec/generate`),

  getBusiness: (projectId: string) =>
    api.get<SpecificationDocument>(`/projects/${projectId}/business-spec`),

  generateTechnical: (projectId: string) =>
    api.post<SpecificationDocument>(`/projects/${projectId}/technical-spec/generate`),

  getTechnical: (projectId: string) =>
    api.get<SpecificationDocument>(`/projects/${projectId}/technical-spec`),

  update: (docId: string, data: { content?: Record<string, unknown>; content_text?: string; title?: string }) =>
    api.patch<SpecificationDocument>(`/documents/${docId}`, data),

  approve: (docId: string, comments?: string) =>
    api.post<SpecificationDocument>(`/documents/${docId}/approve`, { comments }),

  requestChanges: (docId: string, comments: string) =>
    api.post<SpecificationDocument>(`/documents/${docId}/request-changes`, { comments }),

  improveSection: (docId: string, sectionContent: string, action: string, context?: string) =>
    api.post<SectionImproveResponse>(`/documents/${docId}/improve-section`, {
      section_content: sectionContent,
      action,
      context,
    }),

  versions: (docId: string) =>
    api.get<DocumentVersion[]>(`/documents/${docId}/versions`),

  restoreVersion: (docId: string, versionId: string) =>
    api.post<SpecificationDocument>(`/documents/${docId}/restore-version?version_id=${versionId}`),

  export: (docId: string, format: 'pdf' | 'docx') =>
    api.post(`/documents/${docId}/export?format=${format}`, {}, { responseType: 'blob' }),
};

// ============================================================
// Traceability
// ============================================================

export const traceabilityService = {
  get: (projectId: string) =>
    api.get<TraceabilityLink[]>(`/projects/${projectId}/traceability`),

  exportCsv: (projectId: string) =>
    api.get(`/projects/${projectId}/traceability/export`, { responseType: 'blob' }),
};

// ============================================================
// Impact Analysis & Validation
// ============================================================

export const analysisService = {
  analyzeImpact: (
    projectId: string,
    requirementId: string,
    changeDescription: string,
    originalValue?: string,
    newValue?: string
  ) =>
    api.post<ChangeImpactReport>(`/projects/${projectId}/analyze-impact`, {
      requirement_id: requirementId,
      change_description: changeDescription,
      original_value: originalValue,
      new_value: newValue,
    }),

  validate: (projectId: string) =>
    api.post<ValidationResult>(`/projects/${projectId}/validate`),
};
