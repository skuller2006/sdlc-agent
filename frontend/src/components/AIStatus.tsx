import { useQuery } from '@tanstack/react-query';
import api from '../services/api';

type Status = 'connected' | 'mock' | 'unavailable' | 'model_unavailable';

export default function AIStatus() {
  const { data, isPending, isError } = useQuery({
    queryKey: ['ai-status'],
    queryFn: () => api.get<{ status: Status; model: string | null }>('/ai/status', { timeout: 8000 }).then(r => r.data),
    refetchInterval: 60000,
    staleTime: 30000,
    retry: false,
  });
  const status = isError ? 'unavailable' : data?.status;
  const label = isPending ? 'Checking AI' : status === 'connected' ? 'AI connected' : status === 'mock' ? 'AI mock mode' : status === 'model_unavailable' ? 'Model unavailable' : 'AI unavailable';
  const detail = status === 'connected'
    ? `${data?.model}: provider reachable and model listed. Generation availability may depend on quota.`
    : status === 'mock' ? 'No live provider configured; using sample responses.'
    : `${data?.model || 'AI provider'} could not be verified. Checks automatically every minute.`;
  return <span className={`ai-status ai-status--${status || 'checking'}`} role="status" title={detail}>
    <span className="ai-status-dot" aria-hidden="true" />{label}
  </span>;
}
