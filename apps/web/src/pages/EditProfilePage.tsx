import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input, PageHeader, useToast } from '@friend-live/ui';
import { ApiClientError } from '@friend-live/contracts/client';
import { usersApi } from '../api/resources';
import { useAuth } from '../auth/AuthContext';

export function EditProfilePage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [displayName, setDisplayName] = useState(user?.email ?? '');
  const [bio, setBio] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await usersApi.update({ displayName, bio });
      toast('Profile updated.', 'success');
      navigate('/profile');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Update failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fl-page fl-page--sm">
      <PageHeader title="Edit profile" />
      <form onSubmit={onSubmit} className="fl-stack">
        {error ? <p className="fl-error" role="alert">{error}</p> : null}
        <Input label="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        <Input label="Bio" value={bio} onChange={(e) => setBio(e.target.value)} />
        <div className="fl-row">
          <Button type="submit" loading={loading}>Save</Button>
          <Button type="button" variant="ghost" onClick={() => navigate('/profile')}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
