import { useState, useCallback } from 'react';
import ProjectActions from '../components/ProjectActions';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  projectService, requirementService, clarificationService,
  documentService, traceabilityService, analysisService
} from '../services';
import {
  Button, Card, Badge, Alert, Spinner, EmptyState, Modal, SectionHeader, Input, Textarea
} from '../components/ui';
import type {
  Project, Requirement, ClarificationQuestion, SpecificationDocument, WorkflowStage,
  RequirementCategory, RequirementPriority, RequirementStatus, UploadedDocument
} from '../types';
import { WORKFLOW_STAGES, STATUS_CONFIG, PRIORITY_CONFIG } from '../types';
import { clsx } from 'clsx';
import DocumentEditor from '../components/DocumentEditor';
import TraceabilityMatrix from '../components/TraceabilityMatrix';

// ============================================================
// Workflow Progress Bar
// ============================================================
function WorkflowProgressBar({ stage }: { stage: WorkflowStage }) {
  const currentIdx = WORKFLOW_STAGES.find((s) => s.key === stage)?.index ?? 1;
  return (
    <div className="card mb-6">
      <div className="flex items-center justify-between">
        {WORKFLOW_STAGES.map((s, i) => (
          <div key={s.key} className="flex items-center flex-1">
            <div className="flex flex-col items-center">
              <div
                className={clsx(
                  'workflow-step-circle',
                  s.index < currentIdx ? 'workflow-step-circle-done' :
                  s.index === currentIdx ? 'workflow-step-circle-active' :
                  'workflow-step-circle-pending'
                )}
              >
                {s.index < currentIdx ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                ) : s.index}
              </div>
              <span className={clsx(
                'text-xs mt-1 whitespace-nowrap',
                s.index === currentIdx ? 'text-primary-400 font-medium' : 'text-surface-500'
              )}>
                {s.label}
              </span>
            </div>
            {i < WORKFLOW_STAGES.length - 1 && (
              <div className={clsx(
                'h-0.5 flex-1 mx-2 rounded transition-all duration-500',
                s.index < currentIdx ? 'bg-primary-500' : 'bg-surface-700'
              )} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// Requirements Tab
// ============================================================
function RequirementsTab({ project, onNavigateTab }: { project: Project; onNavigateTab?: (tab: string) => void }) {
  const queryClient = useQueryClient();
  const [textInput, setTextInput] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeResult, setAnalyzeResult] = useState<any>(null);

  // Filter & Search states
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [newReq, setNewReq] = useState({
    title: '',
    description: '',
    category: 'functional' as RequirementCategory,
    priority: 'medium' as RequirementPriority,
    acceptance_criteria: '',
    assumptions: '',
    dependencies: '',
  });
  const [creatingReq, setCreatingReq] = useState(false);

  const [editingReq, setEditingReq] = useState<Requirement | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Queries
  const { data: requirements = [], isLoading } = useQuery({
    queryKey: ['requirements', project.id],
    queryFn: () => requirementService.list(project.id).then((r) => r.data),
  });

  const { data: uploadedDocs = [] } = useQuery({
    queryKey: ['documents', project.id],
    queryFn: () => requirementService.listDocuments(project.id).then((r) => r.data),
  });

  // Handlers
  const handleAnalyze = async () => {
    if (!textInput.trim() && !file) return;
    setAnalyzing(true);
    try {
      const res = await requirementService.analyze(project.id, textInput, file ?? undefined);
      setAnalyzeResult(res.data);
      queryClient.invalidateQueries({ queryKey: ['requirements', project.id] });
      queryClient.invalidateQueries({ queryKey: ['project', project.id] });
      queryClient.invalidateQueries({ queryKey: ['clarifications', project.id] });
      queryClient.invalidateQueries({ queryKey: ['documents', project.id] });
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCreateRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReq.title.trim() || !newReq.description.trim()) return;
    setCreatingReq(true);
    try {
      await requirementService.create(project.id, newReq);
      queryClient.invalidateQueries({ queryKey: ['requirements', project.id] });
      setShowAddModal(false);
      setNewReq({
        title: '',
        description: '',
        category: 'functional',
        priority: 'medium',
        acceptance_criteria: '',
        assumptions: '',
        dependencies: '',
      });
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to create requirement');
    } finally {
      setCreatingReq(false);
    }
  };

  const handleUpdateRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReq) return;
    setSavingEdit(true);
    try {
      await requirementService.update(editingReq.id, {
        title: editingReq.title,
        description: editingReq.description,
        category: editingReq.category,
        priority: editingReq.priority,
        status: editingReq.status,
        acceptance_criteria: editingReq.acceptance_criteria ?? undefined,
        assumptions: editingReq.assumptions ?? undefined,
        notes: editingReq.notes ?? undefined,
      });
      queryClient.invalidateQueries({ queryKey: ['requirements', project.id] });
      setEditingReq(null);
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to update requirement');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteRequirement = async (id: string, reqId: string) => {
    if (!confirm(`Are you sure you want to delete requirement ${reqId}?`)) return;
    try {
      await requirementService.delete(id);
      queryClient.invalidateQueries({ queryKey: ['requirements', project.id] });
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to delete requirement');
    }
  };

  const handleDeleteDocument = async (docId: string, filename: string) => {
    if (!confirm(`Delete uploaded document "${filename}"?`)) return;
    try {
      await requirementService.deleteDocument(docId);
      queryClient.invalidateQueries({ queryKey: ['documents', project.id] });
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to delete document');
    }
  };

  const handleInsertSample = () => {
    setTextInput(
      "We need an enterprise Log Analyzer platform. The system must ingest log streams from application containers, syslog daemons, and uploaded files (JSON, plain text, gzip). It should parse logs with custom regex and timestamp extractors, support full-text keyword querying with sub-second response, detect recurring error spikes and stack traces, and dispatch alerts via email and webhook. Must process up to 10,000 events/sec, ensure data retention compliance for 90 days, and archive older logs to compressed secondary storage."
    );
  };

  // Filtered requirements
  const filteredRequirements = requirements.filter((r) => {
    if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
    if (priorityFilter !== 'all' && r.priority !== priorityFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const matchId = r.req_id.toLowerCase().includes(q);
      const matchTitle = r.title.toLowerCase().includes(q);
      const matchDesc = r.description.toLowerCase().includes(q);
      return matchId || matchTitle || matchDesc;
    }
    return true;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Input Area */}
      <Card className="border border-surface-800">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-surface-100">Requirement Intake</h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleInsertSample}
            className="text-xs text-primary-400 hover:text-primary-300"
          >
             Insert Sample Prompt
          </Button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="label">Project Requirements (Natural Language Plain Text)</label>
            <textarea
              className="textarea h-36 font-mono text-xs"
              placeholder="Describe your software system requirements, operational constraints, target users, or workflows in natural language...&#10;&#10;Or paste an existing requirements document."
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
            />
          </div>

          <div>
            <label className="label">Upload Documentation (PDF, DOCX, TXT)</label>
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.[0]) setFile(e.dataTransfer.files[0]);
              }}
              className={clsx(
                'border-2 border-dashed rounded-xl p-6 text-center transition-all duration-200',
                isDragging ? 'border-primary-500 bg-primary-950/20' : 'border-surface-700 hover:border-primary-600/50'
              )}
            >
              <input
                type="file"
                id="req-file"
                className="hidden"
                accept=".pdf,.docx,.txt"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <label htmlFor="req-file" className="cursor-pointer block">
                <svg className="w-10 h-10 mx-auto text-surface-500 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
                {file ? (
                  <div className="flex items-center justify-center gap-2">
                    <span className="text-primary-400 font-medium text-sm">{file.name}</span>
                    <span className="text-surface-500 text-xs">({(file.size / 1024).toFixed(1)} KB)</span>
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setFile(null); }}
                      className="text-red-400 hover:text-red-300 text-xs font-bold ml-1"
                    >
                       Remove
                    </button>
                  </div>
                ) : (
                  <p className="text-surface-400 text-sm">Drag and drop file here, or click to browse</p>
                )}
                <p className="text-surface-600 text-xs mt-1">PDF, DOCX, TXT up to 20 MB</p>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <Button
              onClick={handleAnalyze}
              loading={analyzing}
              disabled={!textInput.trim() && !file}
              size="lg"
            >
              {analyzing ? 'Analyzing & Structuring Requirements...' : 'Analyze Requirements with AI'}
            </Button>
            {analyzeResult?.mock_mode && (
              <span className="text-xs text-amber-400 font-mono">
                [MOCK MODE — Configure OPENAI_API_KEY for live LLM]
              </span>
            )}
          </div>
        </div>
      </Card>

      {/* Uploaded Documents List */}
      {uploadedDocs.length > 0 && (
        <Card className="border border-surface-800">
          <h4 className="text-sm font-semibold text-surface-200 mb-3 flex items-center gap-2">
            <svg className="w-4 h-4 text-primary-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            Uploaded Source Documents ({uploadedDocs.length})
          </h4>
          <div className="divide-y divide-surface-800">
            {uploadedDocs.map((doc: UploadedDocument) => (
              <div key={doc.id} className="py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-xs uppercase font-mono px-2 py-0.5 rounded bg-surface-800 text-surface-400 border border-surface-700">
                    {doc.file_type.replace('.', '')}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-surface-200">{doc.original_filename}</p>
                    <p className="text-xs text-surface-500">
                      {(doc.file_size_bytes / 1024).toFixed(1)} KB • Extracted • {new Date(doc.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteDocument(doc.id, doc.original_filename)}
                  className="text-xs text-surface-500 hover:text-red-400 transition-colors"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Analysis Insights & Ambiguity Review */}
      {analyzeResult && (
        <Card className="border border-surface-800 bg-surface-900/60">
          <div className="flex items-center justify-between pb-3 border-b border-surface-800">
            <div>
              <h4 className="font-semibold text-surface-100 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                AI Requirement Extraction Insights
              </h4>
              <p className="text-xs text-surface-400 mt-0.5">{analyzeResult.message}</p>
            </div>
            {onNavigateTab && (
              <Button size="sm" onClick={() => onNavigateTab('clarification')}>
                Resolve in Clarifications Tab →
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
            {/* Ambiguities */}
            {analyzeResult.ambiguous_items && analyzeResult.ambiguous_items.length > 0 && (
              <div className="bg-amber-950/20 border border-amber-800/40 p-3.5 rounded-xl">
                <p className="text-xs font-semibold text-amber-300 uppercase tracking-wider mb-2">
                  Warning: Ambiguous Statements ({analyzeResult.ambiguous_items.length})
                </p>
                <ul className="space-y-1.5 text-xs text-amber-200/90 list-disc list-inside">
                  {analyzeResult.ambiguous_items.map((item: string, i: number) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Open Questions */}
            {analyzeResult.open_questions && analyzeResult.open_questions.length > 0 && (
              <div className="bg-blue-950/20 border border-blue-800/40 p-3.5 rounded-xl">
                <p className="text-xs font-semibold text-blue-300 uppercase tracking-wider mb-2">
                   High-Priority Inquiries ({analyzeResult.open_questions.length})
                </p>
                <ul className="space-y-1.5 text-xs text-blue-200/90 list-disc list-inside">
                  {analyzeResult.open_questions.map((item: string, i: number) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Missing Info */}
            {analyzeResult.missing_information && analyzeResult.missing_information.length > 0 && (
              <div className="bg-purple-950/20 border border-purple-800/40 p-3.5 rounded-xl">
                <p className="text-xs font-semibold text-purple-300 uppercase tracking-wider mb-2">
                   Missing Information ({analyzeResult.missing_information.length})
                </p>
                <ul className="space-y-1.5 text-xs text-purple-200/90 list-disc list-inside">
                  {analyzeResult.missing_information.map((item: string, i: number) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Risks */}
            {analyzeResult.risks && analyzeResult.risks.length > 0 && (
              <div className="bg-red-950/20 border border-red-800/40 p-3.5 rounded-xl">
                <p className="text-xs font-semibold text-red-300 uppercase tracking-wider mb-2">
                   Identified Risks ({analyzeResult.risks.length})
                </p>
                <ul className="space-y-1.5 text-xs text-red-200/90 list-disc list-inside">
                  {analyzeResult.risks.map((item: string, i: number) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Requirements List & Management */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-lg font-semibold text-surface-100">
              Structured Requirements ({filteredRequirements.length} of {requirements.length})
            </h3>
            <p className="text-xs text-surface-400 mt-0.5">
              Review, filter, add, or edit structured requirements before drafting specifications.
            </p>
          </div>
          <Button onClick={() => setShowAddModal(true)} size="sm">
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Requirement
          </Button>
        </div>

        {/* Filters */}
        <div className="bg-surface-900 border border-surface-800 p-3 rounded-xl flex flex-col md:flex-row gap-3 items-center justify-between mb-4">
          <div className="w-full md:w-72">
            <input
              type="text"
              className="input text-xs py-1.5"
              placeholder="Search by ID, title, or description..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {/* Category dropdown */}
            <select
              className="select text-xs py-1.5"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All Categories</option>
              <option value="functional">Functional</option>
              <option value="non_functional">Non-Functional</option>
              <option value="business_rule">Business Rule</option>
              <option value="constraint">Constraint</option>
              <option value="risk">Risk</option>
              <option value="assumption">Assumption</option>
              <option value="dependency">Dependency</option>
              <option value="open_question">Open Question</option>
            </select>

            {/* Priority filter pills */}
            <div className="flex items-center gap-1 bg-surface-950 p-1 rounded-lg border border-surface-800">
              {(['all', 'critical', 'high', 'medium', 'low'] as const).map((pri) => (
                <button
                  key={pri}
                  onClick={() => setPriorityFilter(pri)}
                  className={clsx(
                    'px-2.5 py-1 rounded text-[11px] font-medium capitalize transition-colors',
                    priorityFilter === pri
                      ? 'bg-primary-600 text-white'
                      : 'text-surface-400 hover:text-surface-200'
                  )}
                >
                  {pri}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12"><Spinner /></div>
        ) : filteredRequirements.length === 0 ? (
          <Card className="text-center py-12 border border-surface-800">
            <EmptyState
              title={requirements.length === 0 ? "No Requirements Extracted" : "No Matching Requirements"}
              description={
                requirements.length === 0
                  ? "Describe your project above or upload a document and click 'Analyze Requirements with AI'."
                  : "Try clearing your search query or reset your priority and category filters."
              }
            />
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredRequirements.map((req: Requirement) => (
              <Card key={req.id} className="border-l-4 border-l-primary-500 hover:border-surface-700 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="text-xs font-mono font-bold text-primary-400 bg-primary-950/60 px-2 py-0.5 rounded border border-primary-800/50">
                        {req.req_id}
                      </span>
                      <span className={clsx('text-xs font-semibold px-2 py-0.5 rounded capitalize', PRIORITY_CONFIG[req.priority]?.color, 'bg-surface-800')}>
                        {PRIORITY_CONFIG[req.priority]?.label}
                      </span>
                      <span className="text-xs text-surface-400 bg-surface-800 px-2 py-0.5 rounded capitalize">
                        {req.category.replace('_', ' ')}
                      </span>
                      <span className={clsx(
                        'text-xs px-2 py-0.5 rounded capitalize font-medium',
                        req.status === 'confirmed' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/40' :
                        req.status === 'clarified' ? 'bg-blue-950 text-blue-400 border border-blue-800/40' :
                        'bg-surface-800 text-surface-400'
                      )}>
                        {req.status}
                      </span>
                      {req.confidence !== null && req.confidence !== undefined && (
                        <span className="text-[11px] text-surface-500 ml-auto">
                          {Math.round(req.confidence * 100)}% Confidence
                        </span>
                      )}
                    </div>

                    <h4 className="font-semibold text-surface-100 text-sm mt-1">{req.title}</h4>
                    <p className="text-sm text-surface-300 mt-1 leading-relaxed">{req.description}</p>

                    {req.acceptance_criteria && (
                      <div className="mt-2.5 p-2.5 bg-emerald-950/20 border border-emerald-800/30 rounded-lg">
                        <span className="text-[11px] uppercase font-bold text-emerald-400 tracking-wider">
                          Acceptance Criteria
                        </span>
                        <p className="text-xs text-emerald-200/90 mt-0.5">{req.acceptance_criteria}</p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 mt-2.5 text-xs text-surface-500">
                      {req.assumptions && (
                        <span><strong className="text-surface-400">Assumptions:</strong> {req.assumptions}</span>
                      )}
                      {req.dependencies && (
                        <span><strong className="text-surface-400">Dependencies:</strong> {req.dependencies}</span>
                      )}
                    </div>

                    {req.notes && (
                      <p className="text-xs text-primary-300/80 bg-primary-950/30 p-2 rounded mt-2 border border-primary-900/40">
                        {req.notes}
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingReq(req)}
                      title="Edit Requirement"
                    >
                       Edit
                    </Button>
                    <button
                      onClick={() => handleDeleteRequirement(req.id, req.req_id)}
                      className="text-xs text-surface-500 hover:text-red-400 p-1.5 transition-colors"
                      title="Delete Requirement"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* Workflow Advance Banner */}
        {requirements.length > 0 && onNavigateTab && (
          <div className="p-5 mt-6 bg-gradient-to-r from-primary-950/50 to-surface-900 border border-primary-800/50 rounded-2xl flex items-center justify-between">
            <div>
              <h4 className="font-semibold text-primary-200">Requirements Structured ({requirements.length} Items)</h4>
              <p className="text-xs text-surface-400 mt-0.5">
                Next: Proceed to the Clarification step to answer targeted questions and eliminate ambiguities.
              </p>
            </div>
            <Button onClick={() => onNavigateTab('clarification')} size="md">
              Proceed to Clarifications →
            </Button>
          </div>
        )}
      </div>

      {/* Add Requirement Modal */}
      <Modal open={showAddModal} onClose={() => setShowAddModal(false)} title="Add Structured Requirement" className="max-w-xl">
        <form onSubmit={handleCreateRequirement} className="space-y-4">
          <Input
            id="new-req-title"
            label="Requirement Title *"
            placeholder="e.g. Audit Log Encryption"
            value={newReq.title}
            onChange={(e) => setNewReq((p) => ({ ...p, title: e.target.value }))}
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Category</label>
              <select
                className="select w-full"
                value={newReq.category}
                onChange={(e) => setNewReq((p) => ({ ...p, category: e.target.value as RequirementCategory }))}
              >
                <option value="functional">Functional</option>
                <option value="non_functional">Non-Functional</option>
                <option value="business_rule">Business Rule</option>
                <option value="constraint">Constraint</option>
                <option value="risk">Risk</option>
                <option value="assumption">Assumption</option>
                <option value="dependency">Dependency</option>
              </select>
            </div>

            <div>
              <label className="label">Priority</label>
              <select
                className="select w-full"
                value={newReq.priority}
                onChange={(e) => setNewReq((p) => ({ ...p, priority: e.target.value as RequirementPriority }))}
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <Textarea
            id="new-req-desc"
            label="Requirement Description *"
            placeholder="Full requirement statement describing expected system behavior..."
            value={newReq.description}
            onChange={(e) => setNewReq((p) => ({ ...p, description: e.target.value }))}
            rows={3}
            required
          />

          <Textarea
            id="new-req-ac"
            label="Acceptance Criteria"
            placeholder="Given [context], when [action], then [outcome]..."
            value={newReq.acceptance_criteria}
            onChange={(e) => setNewReq((p) => ({ ...p, acceptance_criteria: e.target.value }))}
            rows={2}
          />

          <Input
            id="new-req-deps"
            label="Dependencies (Optional)"
            placeholder="e.g. REQ-001, Auth Module"
            value={newReq.dependencies}
            onChange={(e) => setNewReq((p) => ({ ...p, dependencies: e.target.value }))}
          />

          <div className="flex justify-end gap-3 pt-3 border-t border-surface-800">
            <Button variant="secondary" type="button" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creatingReq}>
              Create Requirement
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Requirement Modal */}
      {editingReq && (
        <Modal open={true} onClose={() => setEditingReq(null)} title={`Edit Requirement (${editingReq.req_id})`} className="max-w-xl">
          <form onSubmit={handleUpdateRequirement} className="space-y-4">
            <Input
              id="edit-req-title"
              label="Requirement Title *"
              value={editingReq.title}
              onChange={(e) => setEditingReq({ ...editingReq, title: e.target.value })}
              required
            />

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="label">Category</label>
                <select
                  className="select w-full text-xs"
                  value={editingReq.category}
                  onChange={(e) => setEditingReq({ ...editingReq, category: e.target.value as RequirementCategory })}
                >
                  <option value="functional">Functional</option>
                  <option value="non_functional">Non-Functional</option>
                  <option value="business_rule">Business Rule</option>
                  <option value="constraint">Constraint</option>
                  <option value="risk">Risk</option>
                  <option value="assumption">Assumption</option>
                  <option value="dependency">Dependency</option>
                </select>
              </div>

              <div>
                <label className="label">Priority</label>
                <select
                  className="select w-full text-xs"
                  value={editingReq.priority}
                  onChange={(e) => setEditingReq({ ...editingReq, priority: e.target.value as RequirementPriority })}
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>

              <div>
                <label className="label">Status</label>
                <select
                  className="select w-full text-xs"
                  value={editingReq.status}
                  onChange={(e) => setEditingReq({ ...editingReq, status: e.target.value as RequirementStatus })}
                >
                  <option value="extracted">Extracted</option>
                  <option value="clarified">Clarified</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
            </div>

            <Textarea
              id="edit-req-desc"
              label="Description *"
              value={editingReq.description}
              onChange={(e) => setEditingReq({ ...editingReq, description: e.target.value })}
              rows={3}
              required
            />

            <Textarea
              id="edit-req-ac"
              label="Acceptance Criteria"
              value={editingReq.acceptance_criteria ?? ''}
              onChange={(e) => setEditingReq({ ...editingReq, acceptance_criteria: e.target.value })}
              rows={2}
            />

            <Input
              id="edit-req-assumptions"
              label="Assumptions"
              value={editingReq.assumptions ?? ''}
              onChange={(e) => setEditingReq({ ...editingReq, assumptions: e.target.value })}
            />

            <Textarea
              id="edit-req-notes"
              label="Clarification Notes / Audit Log"
              value={editingReq.notes ?? ''}
              onChange={(e) => setEditingReq({ ...editingReq, notes: e.target.value })}
              rows={2}
            />

            <div className="flex justify-end gap-3 pt-3 border-t border-surface-800">
              <Button variant="secondary" type="button" onClick={() => setEditingReq(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingEdit}>
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

// ============================================================
// Clarification Tab
// ============================================================
function ClarificationTab({ project, onNavigateTab }: { project: Project; onNavigateTab?: (tab: string) => void }) {
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, { answer: string; skipped: boolean }>>({});
  const [savingMap, setSavingMap] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<'all' | 'pending' | 'resolved'>('all');
  const [regenerating, setRegenerating] = useState(false);
  const [applying, setApplying] = useState(false);

  const { data: questions = [], isLoading } = useQuery({
    queryKey: ['clarifications', project.id],
    queryFn: () => clarificationService.list(project.id).then((r) => r.data),
  });

  const totalQuestions = questions.length;
  const answeredCount = questions.filter((q) => q.status === 'answered').length;
  const skippedCount = questions.filter((q) => q.status === 'skipped').length;
  const resolvedCount = answeredCount + skippedCount;
  const progressPercent = totalQuestions > 0 ? Math.round((resolvedCount / totalQuestions) * 100) : 0;

  const handleSaveSingle = async (qId: string) => {
    const val = answers[qId]?.answer ?? '';
    setSavingMap((p) => ({ ...p, [qId]: true }));
    try {
      await clarificationService.answerSingle(qId, val);
      queryClient.invalidateQueries({ queryKey: ['clarifications', project.id] });
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to save answer');
    } finally {
      setSavingMap((p) => ({ ...p, [qId]: false }));
    }
  };

  const handleMarkUndecided = async (qId: string) => {
    setSavingMap((p) => ({ ...p, [qId]: true }));
    try {
      await clarificationService.answer(project.id, [{ question_id: qId, skipped: true }]);
      queryClient.invalidateQueries({ queryKey: ['clarifications', project.id] });
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to mark as undecided');
    } finally {
      setSavingMap((p) => ({ ...p, [qId]: false }));
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      await clarificationService.regenerate(project.id);
      queryClient.invalidateQueries({ queryKey: ['clarifications', project.id] });
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to generate questions');
    } finally {
      setRegenerating(false);
    }
  };

  const handleApplyToRequirements = async () => {
    setApplying(true);
    try {
      const res = await clarificationService.applyToRequirements(project.id);
      queryClient.invalidateQueries({ queryKey: ['requirements', project.id] });
      queryClient.invalidateQueries({ queryKey: ['project', project.id] });
      queryClient.invalidateQueries({ queryKey: ['clarifications', project.id] });
      alert(res.data.message);
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to apply answers to requirements');
    } finally {
      setApplying(false);
    }
  };

  if (isLoading) return <div className="flex justify-center py-16"><Spinner /></div>;

  if (questions.length === 0) {
    return (
      <Card className="text-center py-16 border border-surface-800">
        <EmptyState
          title="No Clarification Questions Generated"
          description="Requirement intake must be performed first to identify ambiguities and generate targeted clarification questions."
        />
        <div className="flex justify-center gap-3 mt-4">
          {onNavigateTab && (
            <Button variant="secondary" onClick={() => onNavigateTab('requirements')}>
              ← Back to Requirements Tab
            </Button>
          )}
          <Button onClick={handleRegenerate} loading={regenerating}>
            Generate Questions Now
          </Button>
        </div>
      </Card>
    );
  }

  const filteredQuestions = questions.filter((q) => {
    if (filter === 'pending') return q.status === 'pending';
    if (filter === 'resolved') return q.status !== 'pending';
    return true;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Progress Card */}
      <Card className="border border-surface-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-lg font-semibold text-surface-100">
              Requirements Clarification & Ambiguity Resolution
            </h3>
            <p className="text-xs text-surface-400 mt-0.5">
              Targeted questions identified by the AI agent to clarify scope, constraints, and user roles before document drafting.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRegenerate}
              loading={regenerating}
            >
               Refresh Questions
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleApplyToRequirements}
              loading={applying}
              disabled={answeredCount === 0}
            >
               Apply Answers to Requirements
            </Button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="bg-surface-950 p-3 rounded-xl border border-surface-800 flex items-center justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-surface-300">
                Resolution Progress: <strong className="text-primary-400">{resolvedCount} of {totalQuestions}</strong> resolved
              </span>
              <span className="text-surface-400 font-mono">{progressPercent}%</span>
            </div>
            <div className="w-full bg-surface-800 h-2 rounded-full overflow-hidden">
              <div
                className="bg-gradient-to-r from-primary-500 to-emerald-500 h-full transition-all duration-500 rounded-full"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-1 bg-surface-900 p-1 rounded-lg border border-surface-800 flex-shrink-0">
            {(['all', 'pending', 'resolved'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setFilter(st)}
                className={clsx(
                  'px-3 py-1 rounded text-xs font-medium capitalize transition-colors',
                  filter === st ? 'bg-primary-600 text-white' : 'text-surface-400 hover:text-surface-200'
                )}
              >
                {st} ({st === 'all' ? totalQuestions : st === 'pending' ? (totalQuestions - resolvedCount) : resolvedCount})
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Question Cards */}
      <div className="space-y-4">
        {filteredQuestions.map((q: ClarificationQuestion, idx: number) => {
          const isAnswered = q.status === 'answered';
          const isSkipped = q.status === 'skipped';
          const currentAnswer = answers[q.id]?.answer ?? q.answer ?? '';
          const saving = savingMap[q.id] ?? false;

          return (
            <Card
              key={q.id}
              className={clsx(
                'border transition-all duration-200',
                isAnswered ? 'border-emerald-800/50 bg-emerald-950/10' :
                isSkipped ? 'border-amber-800/40 bg-amber-950/10' :
                'border-surface-800 bg-surface-900/60'
              )}
            >
              <div className="flex items-start justify-between gap-4 mb-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-surface-800 text-primary-400 border border-surface-700">
                      Question {idx + 1}
                    </span>
                    <span className={clsx(
                      'text-xs px-2 py-0.5 rounded font-medium capitalize',
                      isAnswered ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/50' :
                      isSkipped ? 'bg-amber-950 text-amber-400 border border-amber-800/50' :
                      'bg-surface-800 text-surface-400'
                    )}>
                      {q.status}
                    </span>
                    {q.related_req_ids && q.related_req_ids.length > 0 && (
                      <div className="flex gap-1">
                        {q.related_req_ids.map((rid) => (
                          <span key={rid} className="text-xs font-mono bg-primary-950 text-primary-400 px-1.5 py-0.5 rounded border border-primary-900/40">
                            {rid}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <h4 className="font-semibold text-surface-100 text-base mt-1">{q.question}</h4>
                  {q.rationale && (
                    <p className="text-xs text-surface-400 mt-1 italic flex items-center gap-1.5">
                      <span className="text-primary-400 font-normal">Why this matters:</span> {q.rationale}
                    </p>
                  )}
                </div>
              </div>

              {/* Suggested Answers */}
              {q.suggested_answers && q.suggested_answers.length > 0 && (
                <div className="mb-3">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-surface-500 mb-1.5">
                    Suggested Quick Answers:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {q.suggested_answers.map((opt) => (
                      <button
                        key={opt}
                        onClick={() => {
                          setAnswers((p) => ({ ...p, [q.id]: { answer: opt, skipped: false } }));
                        }}
                        className={clsx(
                          'text-xs px-3 py-1.5 rounded-lg border transition-all text-left',
                          currentAnswer === opt
                            ? 'bg-primary-600 border-primary-500 text-white shadow-sm'
                            : 'bg-surface-800/80 border-surface-700 text-surface-300 hover:border-primary-500/50 hover:bg-surface-800'
                        )}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Answer input */}
              <div className="space-y-2">
                <textarea
                  className="textarea h-20 text-xs font-sans"
                  placeholder="Enter specific answer or customize the selected answer..."
                  value={currentAnswer}
                  onChange={(e) => {
                    const text = e.target.value;
                    setAnswers((p) => ({ ...p, [q.id]: { answer: text, skipped: false } }));
                  }}
                />

                <div className="flex items-center justify-between pt-1">
                  <div className="text-xs text-surface-500">
                    {q.answered_at && (
                      <span>Saved {new Date(q.answered_at).toLocaleTimeString()}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleMarkUndecided(q.id)}
                      disabled={saving}
                      className={clsx(
                        'text-xs px-3 py-1.5 rounded-lg border transition-colors',
                        isSkipped
                          ? 'border-amber-700 bg-amber-950/40 text-amber-300'
                          : 'border-surface-700 text-surface-400 hover:text-surface-200'
                      )}
                    >
                      {isSkipped ? ' Marked Undecided' : 'Mark as Undecided'}
                    </button>
                    <Button
                      size="sm"
                      loading={saving}
                      disabled={!currentAnswer.trim()}
                      onClick={() => handleSaveSingle(q.id)}
                    >
                      Save Answer
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Advance to Business Spec Banner */}
      {resolvedCount > 0 && onNavigateTab && (
        <div className="p-5 bg-gradient-to-r from-emerald-950/40 via-surface-900 to-primary-950/40 border border-emerald-800/50 rounded-2xl flex items-center justify-between">
          <div>
            <h4 className="font-semibold text-emerald-200">
              Clarifications Ready ({resolvedCount} of {totalQuestions} Questions Resolved)
            </h4>
            <p className="text-xs text-surface-400 mt-0.5">
              Apply these clarifications to your requirements or proceed to generate the Business Specification Document.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              onClick={handleApplyToRequirements}
              loading={applying}
              size="md"
            >
              Apply to Requirements
            </Button>
            <Button
              onClick={() => onNavigateTab('business-spec')}
              size="md"
            >
              Proceed to Business Spec →
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// Document Tab
// ============================================================
function DocumentTab({ project, docType }: { project: Project; docType: 'business' | 'technical' }) {
  const queryClient = useQueryClient();
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const { data: doc, isLoading } = useQuery({
    queryKey: [`${docType}-spec`, project.id],
    queryFn: () =>
      (docType === 'business'
        ? documentService.getBusiness(project.id)
        : documentService.getTechnical(project.id)
      ).then((r) => r.data),
    retry: false,
  });

  const handleGenerate = async () => {
    setError('');
    setGenerating(true);
    try {
      await (docType === 'business'
        ? documentService.generateBusiness(project.id)
        : documentService.generateTechnical(project.id));
      queryClient.invalidateQueries({ queryKey: [`${docType}-spec`, project.id] });
      queryClient.invalidateQueries({ queryKey: ['project', project.id] });
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const canGenerate = docType === 'business'
    ? project.workflow_stage !== 'requirements'
    : project.workflow_stage === 'business_approval' || project.workflow_stage === 'technical_spec' || project.workflow_stage === 'technical_approval' || project.workflow_stage === 'export';

  if (isLoading) return <div className="flex justify-center py-16"><Spinner /></div>;

  return (
    <div className="space-y-6 animate-fade-in">
      {error && <Alert type="error">{error}</Alert>}

      {!doc ? (
        <Card className="text-center py-16">
          <EmptyState
            title={docType === 'business' ? 'Business Specification Not Generated' : 'Technical Specification Not Generated'}
            description={
              docType === 'business'
                ? 'Complete requirement analysis and answer clarification questions, then generate the Business Specification.'
                : 'The Business Specification must be approved before generating the Technical Specification.'
            }
            icon={
              <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            }
          />
          {canGenerate ? (
            <Button
              className="mx-auto mt-4"
              onClick={handleGenerate}
              loading={generating}
              size="lg"
            >
              {generating ? 'Generating...' : `Generate ${docType === 'business' ? 'Business' : 'Technical'} Specification`}
            </Button>
          ) : (
            <Alert type="warning" className="mt-4 text-left">
              {docType === 'business'
                ? 'Run requirement analysis first.'
                : 'Approve the Business Specification first.'}
            </Alert>
          )}
        </Card>
      ) : (
        <DocumentEditor
          document={doc}
          onUpdate={() => {
            queryClient.invalidateQueries({ queryKey: [`${docType}-spec`, project.id] });
            queryClient.invalidateQueries({ queryKey: ['project', project.id] });
          }}
          onRegenerate={handleGenerate}
          regenerating={generating}
        />
      )}
    </div>
  );
}

// ============================================================
// Main Project Workspace
// ============================================================
const TABS = [
  { key: 'requirements', label: 'Requirements' },
  { key: 'clarification', label: 'Clarification' },
  { key: 'business-spec', label: 'Business Spec' },
  { key: 'technical-spec', label: 'Technical Spec' },
  { key: 'traceability', label: 'Traceability' },
];

export default function ProjectWorkspace() {
  const params = useParams<{ id?: string; projectId?: string }>();
  const projectId = params.id || params.projectId;
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('requirements');

  const { data: project, isLoading, error } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => projectService.get(projectId!).then((r) => r.data),
    enabled: Boolean(projectId),
  });

  if (isLoading) return (
    <div className="flex items-center justify-center h-full min-h-[400px]">
      <Spinner size="lg" />
    </div>
  );

  if (error || !project) return (
    <div className="p-8 max-w-2xl mx-auto space-y-4">
      <Alert type="error">Project not found or you do not have permission to view it.</Alert>
      <Button variant="secondary" onClick={() => navigate('/dashboard')}>
        ← Back to Dashboard
      </Button>
    </div>
  );

  return (
    <div className="h-full flex flex-col">
      {/* Project Header */}
      <div className="px-8 py-5 bg-surface-900 border-b border-surface-800 flex-shrink-0">
        <div className="flex items-start justify-between">
          <div>
            <button
              onClick={() => navigate('/dashboard')}
              className="text-xs text-surface-500 hover:text-surface-300 mb-1 flex items-center gap-1"
            >
              ← Dashboard
            </button>
            <h1 className="text-2xl font-bold text-surface-50">{project.name}</h1>
            {project.description && <p className="text-surface-400 text-sm mt-0.5">{project.description}</p>}
            <ProjectActions project={project} onDeleted={() => navigate('/dashboard')} />
          </div>
          <div className="flex items-center gap-2">
            {project.business_domain && (
              <span className="text-xs bg-surface-800 text-surface-400 px-3 py-1 rounded-full">
                {project.business_domain}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-8">
        {/* Workflow Progress */}
        <WorkflowProgressBar stage={project.workflow_stage} />

        {/* Tabs */}
        <div className="flex gap-1 mb-6 bg-surface-900 rounded-xl p-1 border border-surface-800">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={clsx(
                'flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200',
                activeTab === tab.key
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'text-surface-400 hover:text-surface-200 hover:bg-surface-800'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'requirements' && <RequirementsTab project={project} onNavigateTab={setActiveTab} />}
        {activeTab === 'clarification' && <ClarificationTab project={project} onNavigateTab={setActiveTab} />}
        {activeTab === 'business-spec' && <DocumentTab project={project} docType="business" />}
        {activeTab === 'technical-spec' && <DocumentTab project={project} docType="technical" />}
        {activeTab === 'traceability' && <TraceabilityMatrix projectId={project.id} />}
      </div>
    </div>
  );
}
