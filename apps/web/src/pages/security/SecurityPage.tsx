import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import {
  Button,
  Field,
  Input,
  PageHeader,
  SecurityCard,
  Skeleton,
  Toggle,
  useToast,
} from '@friend-live/ui';
import { securityApi } from '../../api/resources';

export function SecurityPage() {
  const { toast } = useToast();
  const { user, refresh } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaStage, setTwoFaStage] = useState<'idle' | 'code-sent'>('idle');
  const [twoFaBusy, setTwoFaBusy] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');

  const twoFaEnabled = Boolean(user?.twoFactorEnabled);

  const changePassword = async () => {
    setPwError('');
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      await securityApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast('Password updated. Other devices were logged out.', 'success');
    } catch (e) {
      setPwError(e instanceof Error ? e.message : 'Could not change password.');
    } finally {
      setSavingPw(false);
    }
  };

  const startEnable2fa = async () => {
    setTwoFaBusy(true);
    try {
      await securityApi.enable2fa();
      setTwoFaStage('code-sent');
      toast('We sent a code to your email.', 'info');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not start 2FA setup.', 'error');
    } finally {
      setTwoFaBusy(false);
    }
  };

  const confirmEnable2fa = async () => {
    setTwoFaBusy(true);
    try {
      await securityApi.verify2fa(twoFaCode);
      setTwoFaStage('idle');
      setTwoFaCode('');
      await refresh();
      toast('Two-factor authentication enabled.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Invalid code.', 'error');
    } finally {
      setTwoFaBusy(false);
    }
  };

  const disable2fa = async () => {
    setTwoFaBusy(true);
    try {
      await securityApi.disable2fa(disablePassword);
      setDisablePassword('');
      await refresh();
      toast('Two-factor authentication disabled.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not disable 2FA.', 'error');
    } finally {
      setTwoFaBusy(false);
    }
  };

  return (
    <div className="fl-page fl-page--md">
      <PageHeader title="Account security" subtitle="Protect your account with a strong password and 2FA." />

      {!user ? (
        <Skeleton height={200} />
      ) : (
        <div className="fl-stack">
          <SecurityCard
            title="Password"
            description="Changing your password logs out all other devices."
          >
            <form
              className="fl-stack"
              onSubmit={(e) => {
                e.preventDefault();
                void changePassword();
              }}
            >
              <Field label="Current password">
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </Field>
              <Field label="New password" hint="At least 8 characters.">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </Field>
              <Field label="Confirm new password">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </Field>
              {pwError ? <span className="fl-error">{pwError}</span> : null}
              <Button type="submit" loading={savingPw}>
                Update password
              </Button>
            </form>
          </SecurityCard>

          <SecurityCard
            title="Two-factor authentication"
            description="Require an emailed one-time code on every login."
            action={<Toggle checked={twoFaEnabled} onChange={() => undefined} disabled />}
          >
            {twoFaEnabled ? (
              <form
                className="fl-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void disable2fa();
                }}
              >
                <Field label="Confirm your password to turn 2FA off">
                  <Input
                    type="password"
                    autoComplete="current-password"
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    required
                  />
                </Field>
                <Button variant="danger" type="submit" loading={twoFaBusy}>
                  Disable 2FA
                </Button>
              </form>
            ) : twoFaStage === 'code-sent' ? (
              <form
                className="fl-stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  void confirmEnable2fa();
                }}
              >
                <Field label="Enter the 6-digit code we emailed you">
                  <Input
                    inputMode="numeric"
                    maxLength={6}
                    value={twoFaCode}
                    onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, ''))}
                    required
                  />
                </Field>
                <Button type="submit" loading={twoFaBusy}>
                  Verify & enable
                </Button>
              </form>
            ) : (
              <Button onClick={() => void startEnable2fa()} loading={twoFaBusy}>
                Enable 2FA
              </Button>
            )}
          </SecurityCard>

          <SecurityCard
            title="Login activity"
            description="Review the devices signed into your account."
            action={
              <Button variant="ghost" size="sm" onClick={() => (window.location.href = '/profile/devices')}>
                View devices
              </Button>
            }
          />
        </div>
      )}
    </div>
  );
}
