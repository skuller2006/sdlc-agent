import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { projectService } from '../services';
import ProjectActions from '../components/ProjectActions';
import { Button, Card, Badge, EmptyState, SkeletonCard, Modal, Input } from '../components/ui';
import type { Project, WorkflowStage, ProjectStatus } from '../types';
import { WORKFLOW_STAGES } from '../types';
import { clsx } from 'clsx';

function WorkflowIndicator({ stage }: { stage: WorkflowStage }) {
  const current = WORKFLOW_STAGES.find((s) => s.key === stage);
  const currentIdx = current?.index ?? 1;

  return (
    <div className="flex items-center gap-1.5 mt-3">
      <div className="flex items-center gap-1">
        {WORKFLOW_STAGES.map((s) => (
          <div
            key={s.key}
            className={clsx(
              'h-1.5 rounded-full transition-all duration-300',
              s.index < currentIdx
                ? 'bg-primary-500 w-4'
                : s.index === currentIdx
                ? 'bg-primary-400 w-7'
                : 'bg-surface-800 w-3'
            )}
          />
        ))}
      </div>
      <span className="text-[11px] text-surface-400 font-medium ml-1">
        {current?.label}
      </span>
    </div>
  );
}

export default function ProjectsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [stageFilter, setStageFilter] = useState<'all' | WorkflowStage>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [newProject, setNewProject] = useState({ name: '', description: '', business_domain: '', objectives: '' });
  const [creating, setCreating] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectService.list(1, 50).then((r) => r.data),
  });

  const projects = data?.projects ?? [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProject.name.trim()) return;
    setCreating(true);
    try {
      const res = await projectService.create(newProject);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      setShowCreate(false);
      setNewProject({ name: '', description: '', business_domain: '', objectives: '' });
      await refetch();
      navigate(`/projects/${res.data.id}`);
    } catch (err) {
      console.error('Failed to create project', err);
    } finally {
      setCreating(false);
    }
  };

  const filteredProjects = projects.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    if (stageFilter !== 'all' && p.workflow_stage !== stageFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const matchName = p.name.toLowerCase().includes(q);
      const matchDesc = p.description?.toLowerCase().includes(q);
      const matchDomain = p.business_domain?.toLowerCase().includes(q);
      return matchName || matchDesc || matchDomain;
    }
    return true;
  });

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8 animate-fade-in">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-surface-50 tracking-tight">SDLC Specification Projects</h1>
          <p className="text-surface-400 text-sm mt-1">
            Browse, manage, and inspect all software requirement and specification workspaces.
          </p>
        </div>

        <Button onClick={() => setShowCreate(true)} size="lg" className="shadow-lg shadow-primary-500/10">
          <svg className="w-5 h-5 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Create New Project
        </Button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-surface-900 border border-surface-800 p-4 rounded-2xl flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="w-full md:w-96">
          <Input
            id="proj-filter-search"
            placeholder="Search by project name, domain, description..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Status filter */}
          <div className="flex items-center gap-1 bg-surface-950 p-1 rounded-xl border border-surface-800">
            {(['all', 'active', 'archived'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={clsx(
                  'px-3 py-1 rounded-lg text-xs font-medium capitalize transition-colors',
                  statusFilter === st
                    ? 'bg-primary-600 text-white'
                    : 'text-surface-400 hover:text-surface-200'
                )}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Stage filter */}
          <select
            className="select text-xs py-1.5"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as any)}
          >
            <option value="all">All Stages</option>
            {WORKFLOW_STAGES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Projects Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : filteredProjects.length === 0 ? (
        <Card className="py-20 text-center">
          <EmptyState
            title={projects.length === 0 ? 'No Projects Found' : 'No Matching Projects'}
            description={
              projects.length === 0
                ? 'Get started by creating your first software specification project.'
                : 'Try clearing your search query or reset your stage filters.'
            }
          />
          {projects.length === 0 && (
            <Button className="mx-auto mt-5" onClick={() => setShowCreate(true)}>
              Create Project
            </Button>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map((project) => (
            <div
              key={project.id}
              onClick={() => navigate(`/projects/${project.id}`)}
              className="card-hover group cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-lg text-surface-100 group-hover:text-primary-300 transition-colors line-clamp-1">
                    {project.name}
                  </h3>
                  <span
                    className={clsx(
                      'text-xs font-semibold px-2 py-0.5 rounded-full capitalize',
                      project.status === 'active'
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/50'
                        : 'bg-surface-800 text-surface-400'
                    )}
                  >
                    {project.status}
                  </span>
                </div>

                <p className="text-sm text-surface-400 mt-2 line-clamp-2 min-h-[40px]">
                  {project.description || 'No project description provided.'}
                </p>

                {project.business_domain && (
                  <div className="mt-3">
                    <span className="text-xs bg-surface-800/80 text-surface-300 px-2.5 py-1 rounded-md border border-surface-700/50">
                      {project.business_domain}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-surface-800/70 mt-4">
                <WorkflowIndicator stage={project.workflow_stage} />
                <ProjectActions project={project} />
                <div className="flex items-center justify-between text-xs text-surface-500 mt-3">
                  <span>Updated {new Date(project.updated_at).toLocaleDateString()}</span>
                  <span className="text-primary-400 font-medium group-hover:translate-x-0.5 transition-transform">
                    Open Workspace →
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Project Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create New SDLC Project" className="max-w-xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            id="new-proj-name"
            label="Project Title *"
            placeholder="e.g. NextGen Telehealth Platform"
            value={newProject.name}
            onChange={(e) => setNewProject((p) => ({ ...p, name: e.target.value }))}
            required
          />

          <div className="space-y-1">
            <label htmlFor="new-proj-desc" className="label">Overview / Scope Description</label>
            <textarea
              id="new-proj-desc"
              className="textarea h-24"
              placeholder="What problem does this software solve? What are the key business outcomes?"
              value={newProject.description}
              onChange={(e) => setNewProject((p) => ({ ...p, description: e.target.value }))}
            />
          </div>

          <Input
            id="new-proj-domain"
            label="Business Domain / Industry"
            placeholder="e.g. FinTech, Healthcare, Logistics, SaaS"
            value={newProject.business_domain}
            onChange={(e) => setNewProject((p) => ({ ...p, business_domain: e.target.value }))}
          />

          <div className="space-y-1">
            <label htmlFor="new-proj-obj" className="label">Primary Objectives</label>
            <textarea
              id="new-proj-obj"
              className="textarea h-20"
              placeholder="Key deliverables, compliance targets, or SLA goals..."
              value={newProject.objectives}
              onChange={(e) => setNewProject((p) => ({ ...p, objectives: e.target.value }))}
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-surface-800">
            <Button variant="secondary" type="button" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create Workspace
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
