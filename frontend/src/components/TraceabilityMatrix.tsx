import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { traceabilityService, analysisService, requirementService } from '../services';
import { Button, Card, Badge, Spinner, EmptyState, Modal, Input } from './ui';
import type { ValidationResult, ChangeImpactReport } from '../types';
import { clsx } from 'clsx';

interface TraceabilityMatrixProps {
  projectId: string;
}

export default function TraceabilityMatrix({ projectId }: TraceabilityMatrixProps) {
  const [filterCoverage, setFilterCoverage] = useState<'all' | 'full' | 'partial' | 'none'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [exporting, setExporting] = useState(false);

  // Validation modal state
  const [showValidationModal, setShowValidationModal] = useState(false);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);

  // Impact analysis modal state
  const [showImpactModal, setShowImpactModal] = useState(false);
  const [selectedReqId, setSelectedReqId] = useState<string>('');
  const [changeDescription, setChangeDescription] = useState('');
  const [newRequirementText, setNewRequirementText] = useState('');
  const [impactReport, setImpactReport] = useState<ChangeImpactReport | null>(null);

  // Query traceability links
  const {
    data: links = [],
    isLoading: loadingLinks,
  } = useQuery({
    queryKey: ['traceability', projectId],
    queryFn: () => traceabilityService.get(projectId).then((r) => r.data),
  });

  // Query requirements for impact selector
  const { data: requirements = [] } = useQuery({
    queryKey: ['requirements', projectId],
    queryFn: () => requirementService.list(projectId).then((r) => r.data),
  });

  // Validation mutation
  const validateMutation = useMutation({
    mutationFn: () => analysisService.validate(projectId),
    onSuccess: (res) => {
      setValidationResult(res.data);
      setShowValidationModal(true);
    },
  });

  // Impact analysis mutation
  const impactMutation = useMutation({
    mutationFn: () =>
      analysisService.analyzeImpact(
        projectId,
        selectedReqId,
        changeDescription,
        undefined,
        newRequirementText
      ),
    onSuccess: (res) => {
      setImpactReport(res.data);
    },
  });

  // CSV Export
  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const res = await traceabilityService.exportCsv(projectId);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `traceability-matrix-${projectId.slice(0, 8)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      console.error('Failed to export CSV', err);
    } finally {
      setExporting(false);
    }
  };

  // Metrics calculation
  const total = links.length;
  const fullCount = links.filter((l) => l.coverage_status === 'full').length;
  const partialCount = links.filter((l) => l.coverage_status === 'partial').length;
  const noneCount = links.filter((l) => l.coverage_status === 'none').length;
  const coverageRate = total > 0 ? Math.round(((fullCount + partialCount * 0.5) / total) * 100) : 0;

  // Filtered links
  const filteredLinks = links.filter((item) => {
    if (filterCoverage !== 'all' && item.coverage_status !== filterCoverage) {
      return false;
    }
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const matchId = item.req_identifier?.toLowerCase().includes(q);
      const matchBiz = item.business_ref?.toLowerCase().includes(q);
      const matchTech = item.technical_ref?.toLowerCase().includes(q);
      const matchTest = item.test_case_ref?.toLowerCase().includes(q);
      const matchAc = item.acceptance_criteria?.toLowerCase().includes(q);
      return matchId || matchBiz || matchTech || matchTest || matchAc;
    }
    return true;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Header & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-900 border border-surface-800 p-6 rounded-2xl">
        <div>
          <h2 className="text-xl font-bold text-surface-50 flex items-center gap-2">
            <span>Traceability & Verification Matrix</span>
            <Badge variant="primary">Bi-directional</Badge>
          </h2>
          <p className="text-sm text-surface-400 mt-1">
            Map business needs, technical architecture components, and test verification criteria.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => validateMutation.mutate()}
            loading={validateMutation.isPending}
          >
            <svg className="w-4 h-4 mr-1.5 text-indigo-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Validate SDLC State
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setImpactReport(null);
              setShowImpactModal(true);
            }}
          >
            <svg className="w-4 h-4 mr-1.5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            Simulate Change Impact
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportCsv}
            loading={exporting}
            disabled={total === 0}
          >
            <svg className="w-4 h-4 mr-1.5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Export CSV
          </Button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="border-surface-800 bg-surface-900/60 p-5">
          <p className="text-xs font-semibold text-surface-400 uppercase tracking-wider">Total Requirements</p>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-3xl font-extrabold text-surface-100">{total}</span>
            <span className="text-xs text-surface-500 font-mono">100% of scope</span>
          </div>
        </Card>

        <Card className="border-surface-800 bg-surface-900/60 p-5">
          <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Full Coverage</p>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-3xl font-extrabold text-emerald-400">{fullCount}</span>
            <span className="text-xs text-surface-400 font-mono">
              {total > 0 ? `${Math.round((fullCount / total) * 100)}%` : '0%'}
            </span>
          </div>
        </Card>

        <Card className="border-surface-800 bg-surface-900/60 p-5">
          <p className="text-xs font-semibold text-amber-400 uppercase tracking-wider">Partial Coverage</p>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-3xl font-extrabold text-amber-400">{partialCount}</span>
            <span className="text-xs text-surface-400 font-mono">
              {total > 0 ? `${Math.round((partialCount / total) * 100)}%` : '0%'}
            </span>
          </div>
        </Card>

        <Card className="border-surface-800 bg-surface-900/60 p-5">
          <p className="text-xs font-semibold text-rose-400 uppercase tracking-wider">Gaps / Unmapped</p>
          <div className="flex items-baseline justify-between mt-2">
            <span className="text-3xl font-extrabold text-rose-400">{noneCount}</span>
            <span className="text-xs text-rose-400/80 font-mono">Attention needed</span>
          </div>
        </Card>
      </div>

      {/* Progress Bar */}
      <div className="bg-surface-900 border border-surface-800 p-4 rounded-xl">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-medium text-surface-300">Specification Traceability Completion</span>
          <span className="font-bold text-primary-400">{coverageRate}% Covered</span>
        </div>
        <div className="w-full h-2.5 bg-surface-800 rounded-full overflow-hidden flex">
          <div
            className="bg-emerald-500 h-full transition-all duration-500"
            style={{ width: `${total > 0 ? (fullCount / total) * 100 : 0}%` }}
            title={`Full: ${fullCount}`}
          />
          <div
            className="bg-amber-500 h-full transition-all duration-500"
            style={{ width: `${total > 0 ? (partialCount / total) * 100 : 0}%` }}
            title={`Partial: ${partialCount}`}
          />
          <div
            className="bg-rose-500/60 h-full transition-all duration-500"
            style={{ width: `${total > 0 ? (noneCount / total) * 100 : 0}%` }}
            title={`Uncovered: ${noneCount}`}
          />
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="flex items-center gap-1 bg-surface-900 p-1 rounded-xl border border-surface-800 w-full sm:w-auto">
          {(
            [
              { key: 'all', label: 'All Links', count: total },
              { key: 'full', label: 'Full', count: fullCount },
              { key: 'partial', label: 'Partial', count: partialCount },
              { key: 'none', label: 'Gaps', count: noneCount },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              onClick={() => setFilterCoverage(t.key)}
              className={clsx(
                'px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 flex items-center gap-1.5',
                filterCoverage === t.key
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'text-surface-400 hover:text-surface-200 hover:bg-surface-800'
              )}
            >
              <span>{t.label}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-surface-800/80 text-surface-300">
                {t.count}
              </span>
            </button>
          ))}
        </div>

        <div className="w-full sm:w-72">
          <Input
            id="matrix-search"
            placeholder="Search REQ, BR, Tech Ref, AC..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {/* Traceability Table */}
      {loadingLinks ? (
        <Card className="py-20 flex flex-col items-center justify-center">
          <Spinner size="lg" />
          <p className="text-surface-400 text-sm mt-3">Loading traceability links...</p>
        </Card>
      ) : filteredLinks.length === 0 ? (
        <Card className="py-16 text-center">
          <EmptyState
            title={total === 0 ? 'No Traceability Links' : 'No Matching Links Found'}
            description={
              total === 0
                ? 'Generate requirements and specifications first to auto-populate the bi-directional traceability matrix.'
                : 'Try adjusting your search criteria or filter tags.'
            }
          />
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-surface-800 bg-surface-900">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-950/70 text-surface-400 text-xs uppercase font-semibold border-b border-surface-800">
              <tr>
                <th className="px-4 py-3.5">Req ID</th>
                <th className="px-4 py-3.5">Business Ref</th>
                <th className="px-4 py-3.5">Technical Architecture Ref</th>
                <th className="px-4 py-3.5">Test Case Ref</th>
                <th className="px-4 py-3.5">Acceptance Criteria</th>
                <th className="px-4 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-800/60 font-sans">
              {filteredLinks.map((link) => (
                <tr
                  key={link.id}
                  className="hover:bg-surface-800/40 transition-colors group"
                >
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-primary-400 whitespace-nowrap">
                    {link.req_identifier || '—'}
                  </td>
                  <td className="px-4 py-3 text-surface-300 font-mono text-xs whitespace-nowrap">
                    {link.business_ref ? (
                      <span className="px-2 py-0.5 rounded bg-blue-950/60 text-blue-300 border border-blue-800/50">
                        {link.business_ref}
                      </span>
                    ) : (
                      <span className="text-surface-600 italic">None</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-surface-300 font-mono text-xs">
                    {link.technical_ref ? (
                      <span className="px-2 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800/50">
                        {link.technical_ref}
                      </span>
                    ) : (
                      <span className="text-surface-600 italic">Unassigned</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-surface-300 font-mono text-xs whitespace-nowrap">
                    {link.test_case_ref ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-950/60 text-emerald-300 border border-emerald-800/50">
                        {link.test_case_ref}
                      </span>
                    ) : (
                      <span className="text-amber-500/80 text-xs">No test case</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-surface-400 text-xs max-w-xs truncate">
                    {link.acceptance_criteria ? (
                      <span title={link.acceptance_criteria}>{link.acceptance_criteria}</span>
                    ) : (
                      <span className="text-surface-600 italic">Missing AC</span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {link.coverage_status === 'full' && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-950/80 text-emerald-400 border border-emerald-800/60">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Full
                      </span>
                    )}
                    {link.coverage_status === 'partial' && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-950/80 text-amber-400 border border-amber-800/60">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                        Partial
                      </span>
                    )}
                    {link.coverage_status === 'none' && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-950/80 text-rose-400 border border-rose-800/60">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                        Gap
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Validation Results Modal */}
      <Modal
        open={showValidationModal}
        onClose={() => setShowValidationModal(false)}
        title="Project Validation & SDLC Health Check"
        className="max-w-2xl"
      >
        {validationResult && (
          <div className="space-y-4">
            <div className={clsx(
              'p-4 rounded-xl border flex items-center gap-3',
              validationResult.valid
                ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-200'
                : 'bg-rose-950/30 border-rose-800/60 text-rose-200'
            )}>
              <div className={clsx(
                'w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg',
                validationResult.valid ? 'bg-emerald-900 text-emerald-300' : 'bg-rose-900 text-rose-300'
              )}>
                {validationResult.valid ? '' : '!'}
              </div>
              <div>
                <p className="font-semibold text-base">
                  {validationResult.valid
                    ? 'Specification State Is Valid & Healthy'
                    : 'Issues Detected in Specification Pipeline'}
                </p>
                <p className="text-xs text-surface-400">
                  {validationResult.issues.length} critical issues, {validationResult.warnings.length} warnings
                </p>
              </div>
            </div>

            {/* Issues */}
            {validationResult.issues.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase text-rose-400 tracking-wider mb-2">Critical Issues</h4>
                <div className="space-y-2">
                  {validationResult.issues.map((iss, i) => (
                    <div key={i} className="p-3 bg-rose-950/20 border border-rose-900/50 rounded-lg text-xs text-rose-300">
                      • {iss.message || JSON.stringify(iss)}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Warnings */}
            {validationResult.warnings.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase text-amber-400 tracking-wider mb-2">Warnings</h4>
                <div className="space-y-2">
                  {validationResult.warnings.map((warn, i) => (
                    <div key={i} className="p-3 bg-amber-950/20 border border-amber-900/50 rounded-lg text-xs text-amber-300">
                      Warning: {warn.message || JSON.stringify(warn)}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Info */}
            {validationResult.info.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold uppercase text-blue-400 tracking-wider mb-2">Next Stage Recommendations</h4>
                <div className="space-y-2">
                  {validationResult.info.map((inf, i) => (
                    <div key={i} className="p-3 bg-blue-950/20 border border-blue-900/50 rounded-lg text-xs text-blue-300">
                      ℹ {inf}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-3">
              <Button variant="secondary" onClick={() => setShowValidationModal(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Change Impact Analysis Modal */}
      <Modal
        open={showImpactModal}
        onClose={() => setShowImpactModal(false)}
        title="Simulate Requirement Change & Impact Analysis"
        className="max-w-3xl"
      >
        <div className="space-y-4">
          <p className="text-xs text-surface-400">
            Select an existing requirement and describe changes. The AI agent inspects your business and technical specs to report downstream blast radius, affected architecture components, and regression risks.
          </p>

          <div className="space-y-1">
            <label className="label">Target Requirement *</label>
            <select
              className="select w-full"
              value={selectedReqId}
              onChange={(e) => {
                const reqId = e.target.value;
                setSelectedReqId(reqId);
                const r = requirements.find((x) => x.id === reqId);
                if (r) {
                  setNewRequirementText(r.description);
                }
              }}
            >
              <option value="">-- Choose a requirement --</option>
              {requirements.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.req_id}: {r.title}
                </option>
              ))}
            </select>
          </div>

          <Input
            id="change-desc"
            label="Change Reason / Description *"
            placeholder="e.g. Expand authentication to support biometric passkeys and WebAuthn"
            value={changeDescription}
            onChange={(e) => setChangeDescription(e.target.value)}
          />

          <div className="space-y-1">
            <label className="label">Proposed Updated Text</label>
            <textarea
              className="textarea h-24"
              placeholder="Enter new requirement specification text..."
              value={newRequirementText}
              onChange={(e) => setNewRequirementText(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setShowImpactModal(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={() => impactMutation.mutate()}
              loading={impactMutation.isPending}
              disabled={!selectedReqId || !changeDescription.trim()}
            >
              Run Impact Analysis
            </Button>
          </div>

          {/* Impact Analysis Results */}
          {impactReport && (
            <div className="mt-6 border-t border-surface-800 pt-5 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-surface-100 text-sm">Impact Analysis Report</h4>
                <Badge
                  variant={
                    impactReport.impact_analysis?.risk_level === 'high'
                      ? 'danger'
                      : impactReport.impact_analysis?.risk_level === 'medium'
                      ? 'warning'
                      : 'success'
                  }
                >
                  Risk: {impactReport.impact_analysis?.risk_level?.toUpperCase() || 'MODERATE'}
                </Badge>
              </div>

              {impactReport.impact_analysis?.summary && (
                <div className="p-3 bg-surface-950 rounded-lg text-xs text-surface-300">
                  {impactReport.impact_analysis.summary}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Affected Business Sections */}
                <div className="bg-surface-950/70 p-3.5 rounded-xl border border-surface-800">
                  <h5 className="text-xs font-semibold text-primary-400 uppercase tracking-wider mb-2">
                    Affected Business Sections
                  </h5>
                  <ul className="text-xs text-surface-300 space-y-1">
                    {(impactReport.impact_analysis?.affected_business_sections ?? []).map((sec, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-primary-500">•</span>
                        <span>{sec}</span>
                      </li>
                    ))}
                    {(!impactReport.impact_analysis?.affected_business_sections ||
                      impactReport.impact_analysis.affected_business_sections.length === 0) && (
                      <li className="text-surface-500 italic">None directly impacted.</li>
                    )}
                  </ul>
                </div>

                {/* Affected Technical Components */}
                <div className="bg-surface-950/70 p-3.5 rounded-xl border border-surface-800">
                  <h5 className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-2">
                    Affected Tech & APIs
                  </h5>
                  <ul className="text-xs text-surface-300 space-y-1">
                    {(impactReport.impact_analysis?.affected_technical_components ?? []).map((comp, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-purple-500">•</span>
                        <span>{comp}</span>
                      </li>
                    ))}
                    {(!impactReport.impact_analysis?.affected_technical_components ||
                      impactReport.impact_analysis.affected_technical_components.length === 0) && (
                      <li className="text-surface-500 italic">No breaking architectural changes.</li>
                    )}
                  </ul>
                </div>
              </div>

              {/* Recommendations */}
              {impactReport.impact_analysis?.recommendations &&
                impactReport.impact_analysis.recommendations.length > 0 && (
                  <div className="bg-surface-950/70 p-3.5 rounded-xl border border-surface-800">
                    <h5 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-2">
                      Mitigation & Implementation Guidance
                    </h5>
                    <ul className="text-xs text-surface-300 space-y-1">
                      {impactReport.impact_analysis.recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="text-emerald-500"></span>
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
