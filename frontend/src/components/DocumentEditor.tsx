import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useQueryClient } from '@tanstack/react-query';
import { documentService } from '../services';
import { Button, Card, Badge, Alert, Modal, Spinner } from './ui';
import type { SpecificationDocument, DocumentVersion } from '../types';
import { STATUS_CONFIG } from '../types';
import { clsx } from 'clsx';

interface DocumentEditorProps {
  document: SpecificationDocument;
  onUpdate: () => void;
  onRegenerate?: () => void;
  regenerating?: boolean;
}

const AI_ACTIONS = [
  { key: 'improve_clarity', label: 'Improve Clarity' },
  { key: 'rewrite_professionally', label: 'Rewrite Professionally' },
  { key: 'simplify_language', label: 'Simplify Language' },
  { key: 'expand', label: 'Expand Section' },
  { key: 'summarize', label: 'Summarize' },
  { key: 'identify_missing', label: 'Identify Missing Info' },
  { key: 'suggest_acceptance_criteria', label: 'Suggest Acceptance Criteria' },
];

export default function DocumentEditor({ document: doc, onUpdate, onRegenerate, regenerating }: DocumentEditorProps) {
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'unsaved' | 'saving'>('saved');
  const [approving, setApproving] = useState(false);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [showChangesModal, setShowChangesModal] = useState(false);
  const [approveComments, setApproveComments] = useState('');
  const [changesComments, setChangesComments] = useState('');
  const [showVersions, setShowVersions] = useState(false);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [showAIPanel, setShowAIPanel] = useState(false);
  const [aiAction, setAiAction] = useState('improve_clarity');
  const [aiRunning, setAiRunning] = useState(false);
  const [aiResult, setAiResult] = useState<{ original: string; proposed: string; explanation?: string | null } | null>(null);
  const [exporting, setExporting] = useState('');

  const saveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useEditor({
    extensions: [StarterKit],
    content: doc.content || { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: doc.content_text || 'Start editing...' }] }] },
    editable: doc.status !== 'approved',
    onUpdate: () => {
      setSaveStatus('unsaved');
      if (saveTimeout.current) clearTimeout(saveTimeout.current);
      saveTimeout.current = setTimeout(handleAutosave, 3000);
    },
  });

  const handleAutosave = useCallback(async () => {
    if (!editor) return;
    setSaveStatus('saving');
    setSaving(true);
    try {
      const content = editor.getJSON();
      const text = editor.getText();
      await documentService.update(doc.id, { content, content_text: text });
      setSaveStatus('saved');
      onUpdate();
    } catch {
      setSaveStatus('unsaved');
    } finally {
      setSaving(false);
    }
  }, [editor, doc.id, onUpdate]);

  const handleApprove = async () => {
    setApproving(true);
    try {
      if (saveTimeout.current) clearTimeout(saveTimeout.current);
      if (!editor) throw new Error('Editor is not ready');
      await documentService.update(doc.id, {
        content: editor.getJSON(), content_text: editor.getText(),
      });
      await documentService.approve(doc.id, approveComments);
      setShowApproveModal(false);
      onUpdate();
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Approval failed');
    } finally {
      setApproving(false);
    }
  };

  const handleRequestChanges = async () => {
    try {
      await documentService.requestChanges(doc.id, changesComments);
      setShowChangesModal(false);
      onUpdate();
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed');
    }
  };

  const handleLoadVersions = async () => {
    const res = await documentService.versions(doc.id);
    setVersions(res.data);
    setShowVersions(true);
  };

  const handleRestoreVersion = async (versionId: string) => {
    await documentService.restoreVersion(doc.id, versionId);
    setShowVersions(false);
    onUpdate();
  };

  const handleAIImprove = async () => {
    if (!editor) return;
    const selectedText = editor.state.doc.textBetween(
      editor.state.selection.from,
      editor.state.selection.to
    ) || editor.getText();

    if (!selectedText.trim()) {
      alert('Select text or ensure the document has content to improve.');
      return;
    }

    setAiRunning(true);
    try {
      const res = await documentService.improveSection(doc.id, selectedText, aiAction);
      setAiResult(res.data);
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'AI improvement failed');
    } finally {
      setAiRunning(false);
    }
  };

  const handleAcceptAI = () => {
    if (!editor || !aiResult) return;
    editor.commands.setContent({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: aiResult.proposed }] }]
    });
    setAiResult(null);
    setSaveStatus('unsaved');
  };

  const handleExport = async (format: 'pdf' | 'docx') => {
    setExporting(format);
    try {
      const res = await documentService.export(doc.id, format);
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = window.document.createElement('a');
      link.href = url;
      link.download = `${doc.title}.${format}`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert('Export failed: ' + (err?.response?.data?.detail || err.message));
    } finally {
      setExporting('');
    }
  };

  const isApproved = doc.status === 'approved';
  const statusConf = STATUS_CONFIG[doc.status];

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Toolbar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <div className="flex items-center gap-3">
            <h2 className="font-semibold text-surface-100 text-lg">{doc.title}</h2>
            <span className={statusConf?.className ?? 'badge-draft'}>
              {statusConf?.label ?? doc.status}
            </span>
            <span className="text-xs text-surface-500">v{doc.current_version}</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Save status */}
            <span className={clsx('text-xs', saveStatus === 'saved' ? 'text-emerald-400' : saveStatus === 'saving' ? 'text-amber-400' : 'text-surface-500')}>
              {saveStatus === 'saved' ? '✓ Saved' : saveStatus === 'saving' ? '⏳ Saving...' : '● Unsaved'}
            </span>

            {!isApproved && (
              <>
                <Button variant="secondary" size="sm" onClick={handleAutosave} loading={saving}>Save</Button>
                <Button variant="ghost" size="sm" onClick={() => setShowAIPanel(!showAIPanel)}>
                  ✨ AI Improve
                </Button>
              </>
            )}

            <Button variant="ghost" size="sm" onClick={handleLoadVersions}>History</Button>
            <Button variant="ghost" size="sm" onClick={() => handleExport('pdf')} loading={exporting === 'pdf'}>↓ PDF</Button>
            <Button variant="ghost" size="sm" onClick={() => handleExport('docx')} loading={exporting === 'docx'}>↓ DOCX</Button>

            {!isApproved && (
              <>
                <Button variant="danger" size="sm" onClick={() => setShowChangesModal(true)}>Request Changes</Button>
                <Button variant="success" size="sm" onClick={() => setShowApproveModal(true)}>✓ Approve</Button>
              </>
            )}

            {isApproved && (
              <Alert type="success" className="py-1 px-3 text-xs">Document Approved — Immutable</Alert>
            )}

            {onRegenerate && !isApproved && (
              <Button variant="secondary" size="sm" onClick={onRegenerate} loading={regenerating}>
                ↺ Regenerate
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* AI Panel */}
      {showAIPanel && !isApproved && (
        <Card className="border-primary-700/30 bg-primary-950/20">
          <h3 className="text-sm font-semibold text-primary-300 mb-3">✨ AI Section Improvement</h3>
          <p className="text-xs text-surface-400 mb-3">
            Select text in the editor (or leave unselected to use all content), then choose an action.
          </p>
          <div className="flex flex-wrap gap-2 mb-4">
            {AI_ACTIONS.map((action) => (
              <button
                key={action.key}
                onClick={() => setAiAction(action.key)}
                className={clsx(
                  'text-xs px-3 py-1.5 rounded-full border transition-colors',
                  aiAction === action.key
                    ? 'bg-primary-600 border-primary-500 text-white'
                    : 'bg-surface-800 border-surface-700 text-surface-300 hover:border-primary-600/50'
                )}
              >
                {action.label}
              </button>
            ))}
          </div>
          <Button size="sm" onClick={handleAIImprove} loading={aiRunning}>
            Run AI Improvement
          </Button>

          {aiResult && (
            <div className="mt-4 space-y-3">
              {aiResult.explanation && (
                <Alert type="info" className="text-xs">{aiResult.explanation}</Alert>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs font-medium text-surface-400 mb-1">Original</p>
                  <div className="bg-surface-800 rounded p-3 text-sm text-surface-300 max-h-40 overflow-y-auto">
                    {aiResult.original}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-primary-400 mb-1">Proposed</p>
                  <div className="bg-primary-950/40 border border-primary-800/30 rounded p-3 text-sm text-surface-200 max-h-40 overflow-y-auto">
                    {aiResult.proposed}
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="success" onClick={handleAcceptAI}>Accept Proposal</Button>
                <Button size="sm" variant="ghost" onClick={() => setAiResult(null)}>Dismiss</Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Approved notice */}
      {isApproved && (
        <Alert type="success">
          This document is approved and locked. To make changes, use ↺ Regenerate to create a new draft version.
        </Alert>
      )}

      {/* Editor */}
      <div className="card p-0 overflow-hidden">
        <div className="tiptap-editor">
          <EditorContent editor={editor} />
        </div>
      </div>

      {/* Approve Modal */}
      <Modal open={showApproveModal} onClose={() => setShowApproveModal(false)} title="Approve Document">
        <div className="space-y-4">
          <Alert type="info">
            Approving this document will create an immutable version. You can still create new drafts afterward.
          </Alert>
          <div>
            <label className="label">Approval Comments (optional)</label>
            <textarea
              className="textarea h-24"
              placeholder="Add any approval notes..."
              value={approveComments}
              onChange={(e) => setApproveComments(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowApproveModal(false)}>Cancel</Button>
            <Button variant="success" onClick={handleApprove} loading={approving}>✓ Approve Document</Button>
          </div>
        </div>
      </Modal>

      {/* Request Changes Modal */}
      <Modal open={showChangesModal} onClose={() => setShowChangesModal(false)} title="Request Changes">
        <div className="space-y-4">
          <div>
            <label className="label">Change Request Notes *</label>
            <textarea
              className="textarea h-24"
              placeholder="Describe what changes are needed..."
              value={changesComments}
              onChange={(e) => setChangesComments(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setShowChangesModal(false)}>Cancel</Button>
            <Button variant="danger" onClick={handleRequestChanges} disabled={!changesComments.trim()}>Request Changes</Button>
          </div>
        </div>
      </Modal>

      {/* Version History Modal */}
      <Modal open={showVersions} onClose={() => setShowVersions(false)} title="Version History" className="max-w-2xl">
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {versions.length === 0 ? (
            <p className="text-surface-400 text-sm py-4 text-center">No versions yet</p>
          ) : (
            versions.map((v) => (
              <div key={v.id} className="flex items-center justify-between p-3 bg-surface-800 rounded-lg">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-mono text-primary-400">v{v.version_number}</span>
                    {v.is_approved && <span className="badge-approved">Approved</span>}
                  </div>
                  <p className="text-xs text-surface-400 mt-0.5">{v.change_summary}</p>
                  <p className="text-xs text-surface-600">{new Date(v.created_at).toLocaleString()}</p>
                </div>
                {!v.is_approved && !isApproved && (
                  <Button size="sm" variant="ghost" onClick={() => handleRestoreVersion(v.id)}>
                    Restore
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
