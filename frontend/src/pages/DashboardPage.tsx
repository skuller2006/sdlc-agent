import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { projectService } from '../services';
import ProjectActions from '../components/ProjectActions';
import { Button, Card, Badge, EmptyState, SkeletonCard, Modal, Input, Textarea } from '../components/ui';
import type { Project, WorkflowStage } from '../types';
import { WORKFLOW_STAGES } from '../types';
import { clsx } from 'clsx';

function WorkflowProgress({ stage }: { stage: WorkflowStage }) {
  const currentIndex = WORKFLOW_STAGES.find((s) => s.key === stage)?.index ?? 1;
  return (
    <div className="flex items-center gap-1 mt-3">
      {WORKFLOW_STAGES.map((s, i) => (
        <div key={s.key} className="flex items-center">
          <div
            className={clsx(
              'h-1.5 rounded-full transition-all duration-500',
              s.index < currentIndex ? 'bg-primary-500 w-6' :
              s.index === currentIndex ? 'bg-primary-400 w-8' :
              'bg-surface-700 w-4'
            )}
          />
          {i < WORKFLOW_STAGES.length - 1 && <div className="w-0.5 h-0.5" />}
        </div>
      ))}
      <span className="text-xs text-surface-500 ml-2">
        {WORKFLOW_STAGES.find((s) => s.key === stage)?.label}
      </span>
    </div>
  );
}

function ProjectCard({ project, onClick }: { project: Project; onClick: () => void }) {
  const statusColor = project.status === 'active' ? 'text-emerald-400' : 'text-surface-500';
  return (
    <div className="card-hover group" onClick={onClick}>
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-surface-100 group-hover:text-primary-300 transition-colors truncate">
            {project.name}
          </h3>
          {project.description && (
            <p className="text-sm text-surface-400 mt-0.5 line-clamp-2">{project.description}</p>
          )}
          {project.business_domain && (
            <p className="text-xs text-surface-500 mt-1">Domain: {project.business_domain}</p>
          )}
        </div>
        <span className={clsx('text-xs font-medium ml-3', statusColor)}>
          {project.status}
        </span>
      </div>
      <WorkflowProgress stage={project.workflow_stage} />
      <p className="text-xs text-surface-600 mt-3">
        Updated {new Date(project.updated_at).toLocaleDateString()}
      </p>
      <ProjectActions project={project} />
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [newProject, setNewProject] = useState({ name: '', description: '', business_domain: '', objectives: '' });
  const [creating, setCreating] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectService.list(1, 20).then((r) => r.data),
  });

  const projects = data?.projects ?? [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProject.name.trim()) return;
    setCreating(true);
    try {
      const res = await projectService.create(newProject);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      await refetch();
      setShowCreate(false);
      setNewProject({ name: '', description: '', business_domain: '', objectives: '' });
      navigate(`/projects/${res.data.id}`);
    } catch (err) {
      console.error(err);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="p-8 animate-fade-in dashboard-page">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-surface-50">
            Your work, in focus.
          </h1>
          <p className="text-surface-400 mt-1">Turn open questions into clear, reviewed specifications.</p>
        </div>
        <Button onClick={() => setShowCreate(true)} size="lg">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Project
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8 dashboard-stats">
        {[
          { label: 'Total Projects', value: data?.meta.total ?? 0, color: 'text-primary-400' },
          { label: 'Active', value: projects.filter((p) => p.status === 'active').length, color: 'text-emerald-400' },
          { label: 'In Progress', value: projects.filter((p) => p.workflow_stage !== 'requirements').length, color: 'text-amber-400' },
        ].map((stat) => (
          <Card key={stat.label} className="dashboard-stat">
            <p className={clsx('text-3xl font-bold', stat.color)}>{stat.value}</p>
            <p className="text-surface-400 text-sm mt-1">{stat.label}</p>
          </Card>
        ))}
      </div>

      {/* Projects Grid */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-surface-200">Recent Projects</h2>
        {projects.length > 0 && (
          <Link to="/projects" className="text-sm text-primary-400 hover:text-primary-300">View all →</Link>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <SkeletonCard key={i} />)}
        </div>
      ) : projects.length === 0 ? (
        <Card className="text-center py-16">
          <EmptyState
            title="No projects yet"
            description="Create your first project to start generating AI-powered SDLC specifications."
            icon={
              <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            }
          />
          <Button className="mx-auto mt-4" onClick={() => setShowCreate(true)}>
            Create Your First Project
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onClick={() => navigate(`/projects/${project.id}`)}
            />
          ))}
        </div>
      )}

      {/* Create Project Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create New Project" className="max-w-xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            id="proj-name"
            label="Project Name *"
            placeholder="e.g. Customer Portal v2"
            value={newProject.name}
            onChange={(e) => setNewProject((p) => ({ ...p, name: e.target.value }))}
            required
          />
          <div className="space-y-1">
            <label htmlFor="proj-desc" className="label">Description</label>
            <textarea
              id="proj-desc"
              className="textarea h-24"
              placeholder="Brief description of the project..."
              value={newProject.description}
              onChange={(e) => setNewProject((p) => ({ ...p, description: e.target.value }))}
            />
          </div>
          <Input
            id="proj-domain"
            label="Business Domain"
            placeholder="e.g. E-commerce, Healthcare, Finance"
            value={newProject.business_domain}
            onChange={(e) => setNewProject((p) => ({ ...p, business_domain: e.target.value }))}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" type="button" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create Project
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
