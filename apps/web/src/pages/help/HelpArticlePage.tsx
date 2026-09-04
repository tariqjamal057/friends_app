import { useNavigate, useParams } from 'react-router-dom';
import { Button, ErrorState, PageHeader, Skeleton } from '@friend-live/ui';
import { helpApi } from '../../api/resources';
import { useApi } from '../../lib/useApi';

export function HelpArticlePage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { data, loading, error, refetch } = useApi(() => helpApi.article(slug));

  if (loading) return <Skeleton height={300} />;
  if (error) return <ErrorState message={error} retryLabel="Retry" onRetry={refetch} />;
  if (!data) return <ErrorState message="Article not found." />;

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title={data.title} subtitle={data.categoryName} />
      <article className="fl-card">
        <div className="fl-card__body">
          {data.body.split('\n').map((para, i) => (
            <p key={i} style={{ marginTop: i === 0 ? 0 : 'var(--fl-space-3)' }}>
              {para}
            </p>
          ))}
        </div>
      </article>
      <div className="fl-row fl-row--end">
        <Button variant="ghost" onClick={() => navigate('/help')}>
          Back to help center
        </Button>
        <Button onClick={() => navigate('/help/ticket')}>Still need help?</Button>
      </div>
    </div>
  );
}
