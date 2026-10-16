// ============================================================
// Shared TypeScript types matching backend Pydantic schemas
// ============================================================

export type UserRole = 'admin' | 'user';
export type ProjectStatus = 'active' | 'archived' | 'deleted';
export type WorkflowStage =
  | 'requirements'
  | 'clarification'
  | 'business_spec'
  | 'business_approval'
  | 'technical_spec'
  | 'technical_approval'
  | 'export';

export type RequirementCategory =
  | 'functional'
  | 'non_functional'
  | 'business_rule'
  | 'constraint'
  | 'assumption'
  | 'risk'
  | 'dependency'
  | 'open_question';

export type RequirementPriority = 'critical' | 'high' | 'medium' | 'low';
export type RequirementStatus = 'extracted' | 'clarified' | 'confirmed' | 'rejected';

export type DocumentType = 'business_spec' | 'technical_spec';
export type DocumentStatus =
  | 'not_started'
  | 'processing'
  | 'draft'
  | 'in_review'
  | 'approved'
  | 'changes_requested'
  | 'outdated'
  | 'failed';

export type ClarificationStatus = 'pending' | 'answered' | 'skipped';

// ---- Entities ----

export interface User {
  id: string;
  email: string;
  username: string;
  full_name: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface Project {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  business_domain: string | null;
  objectives: string | null;
  stakeholders: string | null;
  status: ProjectStatus;
  workflow_stage: WorkflowStage;
  created_at: string;
  updated_at: string;
}

export interface Requirement {
  id: string;
  project_id: string;
  req_id: string;
  title: string;
  description: string;
  category: RequirementCategory;
  priority: RequirementPriority;
  status: RequirementStatus;
  source: string | null;
  source_page: number | null;
  confidence: number | null;
  acceptance_criteria: string | null;
  assumptions: string | null;
  dependencies: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClarificationQuestion {
  id: string;
  project_id: string;
  question: string;
  rationale: string | null;
  suggested_answers: string[] | null;
  status: ClarificationStatus;
  answer: string | null;
  answered_at: string | null;
  order_index: number;
  related_req_ids: string[] | null;
  created_at: string;
}

export interface SpecificationDocument {
  id: string;
  project_id: string;
  doc_type: DocumentType;
  status: DocumentStatus;
  title: string;
  content: Record<string, unknown> | null;
  content_text: string | null;
  current_version: string;
  approved_version_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  version_number: string;
  change_summary: string | null;
  author_id: string | null;
  is_approved: boolean;
  created_at: string;
}

export interface TraceabilityLink {
  id: string;
  project_id: string;
  requirement_id: string | null;
  req_identifier: string | null;
  business_ref: string | null;
  technical_ref: string | null;
  test_case_ref: string | null;
  acceptance_criteria: string | null;
  coverage_status: string;
  notes: string | null;
  created_at: string;
}

export interface ImpactAnalysisDetails {
  risk_level?: string;
  summary?: string;
  affected_business_sections?: string[];
  affected_technical_components?: string[];
  recommendations?: string[];
  [key: string]: unknown;
}

export interface ChangeImpactReport {
  id: string;
  project_id: string;
  changed_requirement_id: string | null;
  change_description: string;
  original_value: string | null;
  new_value: string | null;
  impact_analysis: ImpactAnalysisDetails | null;
  status: string;
  created_at: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: Array<{ type: string; message: string }>;
  warnings: Array<{ type: string; message: string }>;
  info: string[];
}

// ---- API Responses ----

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface PaginationMeta {
  total: number;
  page: number;
  per_page: number;
  pages: number;
}

export interface ProjectListResponse {
  projects: Project[];
  meta: PaginationMeta;
}

export interface UploadedDocument {
  id: string;
  project_id: string;
  filename: string;
  original_filename: string;
  file_type: string;
  file_size_bytes: number;
  extracted_text: string | null;
  extraction_status: string;
  created_at: string;
}

export interface RequirementAnalyzeResponse {
  requirements: Requirement[];
  open_questions_count: number;
  ambiguous_count: number;
  message: string;
  open_questions?: string[];
  ambiguous_items?: string[];
  missing_information?: string[];
  risks?: string[];
  mock_mode?: boolean;
}

export interface SectionImproveResponse {
  original: string;
  proposed: string;
  action: string;
  explanation: string | null;
}

// ---- Workflow Helpers ----

export const WORKFLOW_STAGES: { key: WorkflowStage; label: string; index: number }[] = [
  { key: 'requirements', label: 'Requirements', index: 1 },
  { key: 'clarification', label: 'Clarification', index: 2 },
  { key: 'business_spec', label: 'Business Spec', index: 3 },
  { key: 'business_approval', label: 'Biz Approval', index: 4 },
  { key: 'technical_spec', label: 'Technical Spec', index: 5 },
  { key: 'technical_approval', label: 'Tech Approval', index: 6 },
  { key: 'export', label: 'Export', index: 7 },
];

export const STATUS_CONFIG: Record<DocumentStatus, { label: string; className: string }> = {
  not_started:       { label: 'Not Started',        className: 'badge-draft' },
  processing:        { label: 'Processing',          className: 'badge-processing' },
  draft:             { label: 'Draft',               className: 'badge-draft' },
  in_review:         { label: 'In Review',           className: 'badge-pending' },
  approved:          { label: 'Approved',            className: 'badge-approved' },
  changes_requested: { label: 'Changes Requested',   className: 'badge-changes' },
  outdated:          { label: 'Outdated',            className: 'badge-outdated' },
  failed:            { label: 'Failed',              className: 'badge-failed' },
};

export const PRIORITY_CONFIG: Record<RequirementPriority, { label: string; color: string }> = {
  critical: { label: 'Critical', color: 'text-red-400' },
  high:     { label: 'High',     color: 'text-orange-400' },
  medium:   { label: 'Medium',   color: 'text-yellow-400' },
  low:      { label: 'Low',      color: 'text-surface-400' },
};
