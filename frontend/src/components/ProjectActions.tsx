import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { projectService } from '../services';
import type { Project } from '../types';
import { Button, Input, Modal } from './ui';

export default function ProjectActions({ project, onDeleted }: { project: Project; onDeleted?: () => void }) {
  const queryClient = useQueryClient();
  const [action, setAction] = useState<'rename' | 'delete' | null>(null);
  const [name, setName] = useState(project.name);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const open = (nextAction: 'rename' | 'delete') => {
    setName(project.name);
    setError('');
    setAction(nextAction);
  };

  const close = () => {
    if (!pending) setAction(null);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pending || !action || (action === 'rename' && !name.trim())) return;
    setPending(true);
    setError('');
    try {
      if (action === 'rename') {
        const response = await projectService.update(project.id, { name: name.trim() });
        queryClient.setQueryData(['project', project.id], response.data);
      } else {
        await projectService.delete(project.id);
        onDeleted?.();
        queryClient.removeQueries({ queryKey: ['project', project.id] });
      }
      // Refresh list contents and totals on both project screens.
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      setAction(null);
    } catch {
      setError(action === 'rename'
        ? 'Could not rename this project. Please try again.'
        : 'Could not delete this project. Please try again.');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2 mt-4" onClick={(event) => event.stopPropagation()}>
      <Button type="button" variant="secondary" size="sm" aria-label={`Rename project ${project.name}`} onClick={() => open('rename')}>
        Rename project
      </Button>
      <Button type="button" variant="danger" size="sm" aria-label={`Delete ${project.name}`} onClick={() => open('delete')}>
        Delete project
      </Button>
      {action && createPortal(
        <Modal open onClose={close} title={action === 'rename' ? 'Edit Project Name' : 'Delete Project'}>
          <form onSubmit={submit} className="space-y-4" role="dialog" aria-modal="true" aria-label={action === 'rename' ? 'Edit Project Name' : 'Delete Project'}>
            {action === 'rename' ? (
              <Input
                id={`project-name-${project.id}`}
                label="Project name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={255}
                required
                autoFocus
                disabled={pending}
              />
            ) : (
              <p className="text-sm text-surface-300 break-words">
                Delete the entire project “{project.name}”? This project will be removed from your dashboard and project list.
              </p>
            )}
            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
            <div className="flex flex-wrap justify-end gap-3">
              <Button type="button" variant="secondary" onClick={close} disabled={pending} autoFocus={action === 'delete'}>
                Cancel
              </Button>
              <Button type="submit" variant={action === 'delete' ? 'danger' : 'primary'} loading={pending} disabled={action === 'rename' && !name.trim()}>
                {action === 'rename' ? 'Save name' : 'Delete project'}
              </Button>
            </div>
          </form>
        </Modal>,
        document.body,
      )}
    </div>
  );
}
