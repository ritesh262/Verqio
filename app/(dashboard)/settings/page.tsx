'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  User,
  Globe,
  Lock,
  CreditCard,
  Bell,
  ArrowUpRight,
  Save,
  KeyRound,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from '@/components/ToastContext';
import { useCurrency } from '@/components/CurrencyContext';
import { CURRENCIES_LIST, SupportedCurrency, formatCurrencyLabel } from '@/lib/currency';
import {
  NotificationPreferences,
  DEFAULT_NOTIFICATION_PREFERENCES,
  normalizeNotificationPreferences,
  shouldSendEmailNotification,
} from '@/lib/notifications/preferences';
import { isProSubscription, DEV_FORCE_PRO_PLAN } from '@/lib/limits';
import { Badge } from '@/components/ui';
import { PageTitle } from '@/components/PageTitle';
import { SettingsSkeleton } from '@/components/skeletons/SettingsSkeleton';

export default function SettingsPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const { formatSubscription, currency, setCurrency } = useCurrency();
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const [upgradeLoading, setUpgradeLoading] = useState(false);

  // Profile State
  const [userId, setUserId] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');

  // Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Subscription State
  const [subscription, setSubscription] = useState<{
    plan: string;
    status: string;
    current_period_end?: string;
  } | null>(null);

  // Notification Preferences State
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [savingNotifications, setSavingNotifications] = useState(false);


  useEffect(() => {
    async function loadData() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          setUserId(user.id);
          setEmail(user.email || '');

          // Resolve authoritative name matching RootLayout & DashboardLayout (profiles -> auth user_metadata)
          let resolvedName =
            user.user_metadata?.full_name?.trim() ||
            user.user_metadata?.name?.trim() ||
            '';

          let prof: any = null;
          const { data: fullProf, error: profError } = await supabase
            .from('profiles')
            .select('full_name, email, currency, phone_number, phone_verified, phone_verified_at, notification_preferences')
            .eq('id', user.id)
            .maybeSingle();

          if (profError) {
            // Column may not be in schema cache yet, fallback to baseline columns
            const { data: baseProf } = await supabase
              .from('profiles')
              .select('full_name, email, currency')
              .eq('id', user.id)
              .maybeSingle();
            prof = baseProf;
          } else {
            prof = fullProf;
          }

          if (prof) {
            if (prof.full_name && prof.full_name.trim()) {
              resolvedName = prof.full_name.trim();
            }
            if (prof.currency && prof.currency !== currency) {
              setCurrency(prof.currency as SupportedCurrency);
            }
            if (prof.notification_preferences) {
              setNotificationPreferences(
                normalizeNotificationPreferences(prof.notification_preferences)
              );
            }
          }

          setFullName(resolvedName);

          const { data: subs } = await supabase
            .from('subscriptions')
            .select('plan, status, current_period_end, updated_at')
            .eq('user_id', user.id)
            .order('updated_at', { ascending: false });

          const activeSub = Array.isArray(subs) ? (subs.find((s: any) => isProSubscription(s)) || subs[0]) : subs;

          if (DEV_FORCE_PRO_PLAN && process.env.NODE_ENV === 'development' && (!activeSub || !isProSubscription(activeSub))) {
            setSubscription({
              plan: 'pro',
              status: 'active',
              current_period_end: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            });
          } else {
            setSubscription(activeSub || { plan: 'free', status: 'free' });
          }
        }
      } catch (err: any) {
        showToast('Error loading settings', 'error');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;

    try {
      setSavingProfile(true);
      const cleanName = fullName.trim();

      // 1. Update profiles table
      const { error: profError } = await supabase
        .from('profiles')
        .update({
          full_name: cleanName,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      if (profError) throw profError;

      // 2. Synchronize Supabase Auth user_metadata
      await supabase.auth.updateUser({
        data: { full_name: cleanName },
      });

      showToast('Profile updated successfully!', 'success');
      router.refresh();
    } catch (err: any) {
      showToast(err.message || 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    // 1. Validate inputs
    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      showToast('Please enter your current password.', 'warning');
      return;
    }

    if (!newPassword) {
      setPasswordError('Please enter your new password.');
      showToast('Please enter your new password.', 'warning');
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      showToast('New password must be at least 6 characters.', 'warning');
      return;
    }

    if (!confirmPassword) {
      setPasswordError('Please confirm your new password.');
      showToast('Please confirm your new password.', 'warning');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      showToast('New passwords do not match.', 'error');
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordError('New password cannot be the same as your current password.');
      showToast('New password cannot be the same as your current password.', 'warning');
      return;
    }

    if (!email) {
      showToast('User email not found. Please reload the page.', 'error');
      return;
    }

    try {
      setUpdatingPassword(true);

      // 2. Re-authenticate with current credentials to securely verify password
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: currentPassword,
      });

      if (signInError) {
        setPasswordError('Current password is incorrect.');
        showToast('Current password is incorrect.', 'error');
        return;
      }

      // 3. Update password via Supabase Auth
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setPasswordError(updateError.message || 'Failed to update password.');
        showToast(updateError.message || 'Failed to update password.', 'error');
        return;
      }

      // 4. Reset form state on success
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setPasswordSuccess('Password changed successfully.');
      showToast('Password changed successfully.', 'success');
    } catch (err: any) {
      setPasswordError('An unexpected error occurred while updating your password.');
      showToast('Could not update password. Please try again.', 'error');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleTogglePreference = async (
    channel: 'in_app' | 'email',
    key: 'change_requests' | 'scope_decisions' | 'scope_views' | 'payments' | 'project_activity'
  ) => {
    if (!userId) return;

    const channelObj = notificationPreferences[channel] as any;
    const updated: NotificationPreferences = {
      ...notificationPreferences,
      [channel]: {
        ...channelObj,
        [key]: !channelObj[key],
      },
    };

    setNotificationPreferences(updated);

    try {
      setSavingNotifications(true);
      const { error } = await supabase
        .from('profiles')
        .update({
          notification_preferences: updated,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);

      if (error) {
        throw error;
      }
      showToast('Notification preferences updated!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to update preferences', 'error');
    } finally {
      setSavingNotifications(false);
    }
  };

  const handleCurrencyChange = (newCurr: SupportedCurrency) => {
    setCurrency(newCurr);
    showToast(`Default currency changed to ${newCurr}`, 'success');
  };

  const handleManageBilling = async () => {
    try {
      setPortalLoading(true);
      const res = await fetch('/api/stripe/portal', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to open billing portal');
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setPortalLoading(false);
    }
  };

  const handleUpgrade = async () => {
    try {
      setUpgradeLoading(true);
      const res = await fetch('/api/stripe/checkout', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to start upgrade checkout');
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setUpgradeLoading(false);
    }
  };

  if (loading) {
    return <SettingsSkeleton />;
  }

  const isPro = isProSubscription(subscription);

  return (
    <div className="settings-container">
      <PageTitle title="Settings" />
      {/* HEADER */}
      <header className="settings-header-block">
        <h1 className="settings-title">Settings</h1>
        <p className="settings-subtitle">Manage your account and application preferences.</p>
      </header>

      <div className="settings-stack">
        {/* 1. PROFILE & ACCOUNT INFORMATION */}
        <section className="settings-card" aria-label="Profile Settings">
          <div className="settings-card-header">
            <div className="settings-card-title-wrap">
              <h2 className="settings-card-title">
                <User size={18} color="var(--ds-emerald)" />
                Profile Information
              </h2>
              <p className="settings-card-desc">
                Your personal details used on scope contracts and client communication.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile}>
            <div className="settings-form-grid">
              <div className="settings-form-group">
                <label className="settings-form-label" htmlFor="settings-fullname">
                  Full Name
                </label>
                <input
                  id="settings-fullname"
                  type="text"
                  className="settings-form-input"
                  placeholder="e.g. Alex Morgan"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              <div className="settings-form-group">
                <label className="settings-form-label" htmlFor="settings-email">
                  Email Address
                </label>
                <input
                  id="settings-email"
                  type="email"
                  className="settings-form-input"
                  value={email}
                  readOnly
                  disabled
                />
                <span className="settings-form-help">
                  Managed securely via your account login provider.
                </span>
              </div>
            </div>

            <div className="settings-card-actions">
              <button
                type="submit"
                className="ds-btn ds-btn-primary ds-btn-sm"
                disabled={savingProfile}
              >
                <Save size={14} />
                <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* 2. REGIONAL & CURRENCY PREFERENCES */}
        <section className="settings-card" aria-label="Currency Preferences">
          <div className="settings-card-header">
            <div className="settings-card-title-wrap">
              <h2 className="settings-card-title">
                <Globe size={18} color="var(--ds-sky)" />
                Currency & Preferences
              </h2>
              <p className="settings-card-desc">
                Select your default currency for project pricing, change requests, and financial overviews.
              </p>
            </div>
          </div>

          <div>
            <div className="settings-form-group" style={{ maxWidth: '380px' }}>
              <label className="settings-form-label" htmlFor="settings-currency">
                Default Invoicing Currency
              </label>
              <select
                id="settings-currency"
                className="settings-form-select"
                value={currency}
                onChange={(e) => handleCurrencyChange(e.target.value as SupportedCurrency)}
              >
                {CURRENCIES_LIST.map((c) => (
                  <option key={c.code} value={c.code}>
                    {formatCurrencyLabel(c)}
                  </option>
                ))}
              </select>
              <span className="settings-form-help">
                New projects and change requests will default to this currency.
              </span>
            </div>
          </div>
        </section>

        {/* 3. SECURITY & PASSWORD */}
        <section className="settings-card" aria-label="Security Settings">
          <div className="settings-card-header">
            <div className="settings-card-title-wrap">
              <h2 className="settings-card-title">
                <Lock size={18} color="var(--ds-amber)" />
                Security & Password
              </h2>
              <p className="settings-card-desc">
                Provide your current password to securely verify and set a new password.
              </p>
            </div>
          </div>

          <form onSubmit={handleUpdatePassword}>
            {passwordError && (
              <div
                style={{
                  backgroundColor: 'var(--ds-rose-subtle)',
                  border: '1px solid var(--ds-rose-border)',
                  color: 'var(--ds-rose-light)',
                  padding: '0.75rem 1rem',
                  borderRadius: 'var(--ds-radius-md)',
                  fontSize: '0.8125rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '1rem',
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{passwordError}</span>
              </div>
            )}

            {passwordSuccess && (
              <div
                style={{
                  backgroundColor: 'var(--ds-emerald-subtle)',
                  border: '1px solid var(--ds-emerald-border)',
                  color: 'var(--ds-emerald-light)',
                  padding: '0.75rem 1rem',
                  borderRadius: 'var(--ds-radius-md)',
                  fontSize: '0.8125rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  marginBottom: '1rem',
                }}
              >
                <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                <span>{passwordSuccess}</span>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Field 1: Current Password */}
              <div className="settings-form-group">
                <label className="settings-form-label" htmlFor="settings-current-password">
                  <span>Current Password</span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)', fontWeight: 400 }}>
                    Required for verification
                  </span>
                </label>
                <div className="settings-password-wrapper">
                  <input
                    id="settings-current-password"
                    type={showCurrentPassword ? 'text' : 'password'}
                    className="settings-form-input"
                    placeholder="Enter your current password"
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (passwordError) setPasswordError(null);
                    }}
                    autoComplete="current-password"
                    disabled={updatingPassword}
                  />
                  <button
                    type="button"
                    className="settings-password-toggle"
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                    aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                    tabIndex={-1}
                  >
                    {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Grid: New Password & Confirm New Password */}
              <div className="settings-form-grid">
                <div className="settings-form-group">
                  <label className="settings-form-label" htmlFor="settings-new-password">
                    New Password
                  </label>
                  <div className="settings-password-wrapper">
                    <input
                      id="settings-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      className="settings-form-input"
                      placeholder="Min. 6 characters"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (passwordError) setPasswordError(null);
                      }}
                      autoComplete="new-password"
                      disabled={updatingPassword}
                    />
                    <button
                      type="button"
                      className="settings-password-toggle"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                      tabIndex={-1}
                    >
                      {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <span className="settings-form-help">Must be at least 6 characters long.</span>
                </div>

                <div className="settings-form-group">
                  <label className="settings-form-label" htmlFor="settings-confirm-password">
                    Confirm New Password
                  </label>
                  <div className="settings-password-wrapper">
                    <input
                      id="settings-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      className="settings-form-input"
                      placeholder="Re-type new password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (passwordError) setPasswordError(null);
                      }}
                      autoComplete="new-password"
                      disabled={updatingPassword}
                    />
                    <button
                      type="button"
                      className="settings-password-toggle"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      tabIndex={-1}
                    >
                      {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <span className="settings-form-help">Must match the new password above.</span>
                </div>
              </div>
            </div>

            <div className="settings-card-actions">
              <button
                type="submit"
                className="ds-btn ds-btn-secondary ds-btn-sm"
                disabled={updatingPassword || !currentPassword || !newPassword || !confirmPassword}
              >
                <KeyRound size={14} />
                <span>{updatingPassword ? 'Verifying & Updating...' : 'Update Password'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* 4. NOTIFICATION PREFERENCES */}
        <section className="settings-card" aria-label="Notification Preferences">
          <div className="settings-card-header">
            <div className="settings-card-title-wrap">
              <h2 className="settings-card-title">
                <Bell size={18} color="var(--ds-emerald)" />
                Notification Preferences
              </h2>
              <p className="settings-card-desc">
                Configure in-app alert badges and external email notifications for client actions.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* SUB-SECTION A: IN-APP NOTIFICATIONS */}
            <div>
              <h3 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>In-App Notification Alerts</span>
                <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--ds-text-muted)' }}>
                  (Dashboard bell dropdown)
                </span>
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--ds-bg-surface-raised)', borderRadius: 'var(--ds-radius-md)', border: '1px solid var(--ds-border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)' }}>Change Request Alerts</strong>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.15rem 0 0' }}>
                      Alerts when clients submit, approve, decline, or request revisions on change requests.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('in_app', 'change_requests')}
                    disabled={savingNotifications}
                    style={{
                      background: notificationPreferences.in_app.change_requests ? 'rgba(16, 185, 129, 0.15)' : 'var(--ds-bg-surface-inner)',
                      border: `1px solid ${notificationPreferences.in_app.change_requests ? 'var(--ds-emerald)' : 'var(--ds-border-default)'}`,
                      color: notificationPreferences.in_app.change_requests ? 'var(--ds-emerald-light)' : 'var(--ds-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--ds-radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    {notificationPreferences.in_app.change_requests ? '✓ Active' : 'Off'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--ds-bg-surface-raised)', borderRadius: 'var(--ds-radius-md)', border: '1px solid var(--ds-border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)' }}>Plan Decision Alerts</strong>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.15rem 0 0' }}>
                      Alerts when clients officially accept or request revisions on project plans.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('in_app', 'scope_decisions')}
                    disabled={savingNotifications}
                    style={{
                      background: notificationPreferences.in_app.scope_decisions ? 'rgba(16, 185, 129, 0.15)' : 'var(--ds-bg-surface-inner)',
                      border: `1px solid ${notificationPreferences.in_app.scope_decisions ? 'var(--ds-emerald)' : 'var(--ds-border-default)'}`,
                      color: notificationPreferences.in_app.scope_decisions ? 'var(--ds-emerald-light)' : 'var(--ds-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--ds-radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    {notificationPreferences.in_app.scope_decisions ? '✓ Active' : 'Off'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--ds-bg-surface-raised)', borderRadius: 'var(--ds-radius-md)', border: '1px solid var(--ds-border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)' }}>Project Plan Views</strong>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.15rem 0 0' }}>
                      Alerts when clients open and inspect shared project plan workspace links.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('in_app', 'scope_views')}
                    disabled={savingNotifications}
                    style={{
                      background: notificationPreferences.in_app.scope_views ? 'rgba(16, 185, 129, 0.15)' : 'var(--ds-bg-surface-inner)',
                      border: `1px solid ${notificationPreferences.in_app.scope_views ? 'var(--ds-emerald)' : 'var(--ds-border-default)'}`,
                      color: notificationPreferences.in_app.scope_views ? 'var(--ds-emerald-light)' : 'var(--ds-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--ds-radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    {notificationPreferences.in_app.scope_views ? '✓ Active' : 'Off'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--ds-bg-surface-raised)', borderRadius: 'var(--ds-radius-md)', border: '1px solid var(--ds-border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)' }}>Payment & Finance Alerts</strong>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.15rem 0 0' }}>
                      Alerts when project payments are recorded, scheduled, or received.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('in_app', 'payments')}
                    disabled={savingNotifications}
                    style={{
                      background: notificationPreferences.in_app.payments ? 'rgba(16, 185, 129, 0.15)' : 'var(--ds-bg-surface-inner)',
                      border: `1px solid ${notificationPreferences.in_app.payments ? 'var(--ds-emerald)' : 'var(--ds-border-default)'}`,
                      color: notificationPreferences.in_app.payments ? 'var(--ds-emerald-light)' : 'var(--ds-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--ds-radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    {notificationPreferences.in_app.payments ? '✓ Active' : 'Off'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--ds-bg-surface-raised)', borderRadius: 'var(--ds-radius-md)', border: '1px solid var(--ds-border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)' }}>Project & Expense Activity</strong>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.15rem 0 0' }}>
                      Alerts when projects are initialized, completed, or expenses are logged.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('in_app', 'project_activity')}
                    disabled={savingNotifications}
                    style={{
                      background: notificationPreferences.in_app.project_activity ? 'rgba(16, 185, 129, 0.15)' : 'var(--ds-bg-surface-inner)',
                      border: `1px solid ${notificationPreferences.in_app.project_activity ? 'var(--ds-emerald)' : 'var(--ds-border-default)'}`,
                      color: notificationPreferences.in_app.project_activity ? 'var(--ds-emerald-light)' : 'var(--ds-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--ds-radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    {notificationPreferences.in_app.project_activity ? '✓ Active' : 'Off'}
                  </button>
                </div>
              </div>
            </div>

            {/* SUB-SECTION B: EMAIL NOTIFICATIONS */}
            <div style={{ borderTop: '1px solid var(--ds-border-subtle)', paddingTop: '1.25rem' }}>
              <h3 style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span>✉️ Email Notifications</span>
                <span style={{ fontSize: '0.75rem', fontWeight: 400, color: 'var(--ds-text-muted)' }}>
                  (Delivered to {email || 'your email'})
                </span>
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--ds-bg-surface-raised)', borderRadius: 'var(--ds-radius-md)', border: '1px solid var(--ds-border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)' }}>Change Requests</strong>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.15rem 0 0' }}>
                      Receive emails when clients submit, approve, decline, or request revisions on change requests.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('email', 'change_requests')}
                    disabled={savingNotifications}
                    style={{
                      background: notificationPreferences.email.change_requests ? 'var(--ds-emerald)' : 'var(--ds-bg-surface-inner)',
                      border: `1px solid ${notificationPreferences.email.change_requests ? 'var(--ds-emerald)' : 'var(--ds-border-default)'}`,
                      color: notificationPreferences.email.change_requests ? '#022c22' : 'var(--ds-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--ds-radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    {notificationPreferences.email.change_requests ? '✓ Enabled' : 'Disabled'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--ds-bg-surface-raised)', borderRadius: 'var(--ds-radius-md)', border: '1px solid var(--ds-border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)' }}>Plan Decisions</strong>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.15rem 0 0' }}>
                      Receive emails when clients approve & lock the project plan or request revisions.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('email', 'scope_decisions')}
                    disabled={savingNotifications}
                    style={{
                      background: notificationPreferences.email.scope_decisions ? 'var(--ds-emerald)' : 'var(--ds-bg-surface-inner)',
                      border: `1px solid ${notificationPreferences.email.scope_decisions ? 'var(--ds-emerald)' : 'var(--ds-border-default)'}`,
                      color: notificationPreferences.email.scope_decisions ? '#022c22' : 'var(--ds-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--ds-radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    {notificationPreferences.email.scope_decisions ? '✓ Enabled' : 'Disabled'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--ds-bg-surface-raised)', borderRadius: 'var(--ds-radius-md)', border: '1px solid var(--ds-border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)' }}>Plan Views</strong>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.15rem 0 0' }}>
                      Receive an email the first time a client opens and inspects your shared project plan link.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('email', 'scope_views')}
                    disabled={savingNotifications}
                    style={{
                      background: notificationPreferences.email.scope_views ? 'var(--ds-emerald)' : 'var(--ds-bg-surface-inner)',
                      border: `1px solid ${notificationPreferences.email.scope_views ? 'var(--ds-emerald)' : 'var(--ds-border-default)'}`,
                      color: notificationPreferences.email.scope_views ? '#022c22' : 'var(--ds-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--ds-radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    {notificationPreferences.email.scope_views ? '✓ Enabled' : 'Disabled'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--ds-bg-surface-raised)', borderRadius: 'var(--ds-radius-md)', border: '1px solid var(--ds-border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)' }}>Payment Updates</strong>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.15rem 0 0' }}>
                      Receive email notifications when project payments are recorded and received.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('email', 'payments')}
                    disabled={savingNotifications}
                    style={{
                      background: notificationPreferences.email.payments ? 'var(--ds-emerald)' : 'var(--ds-bg-surface-inner)',
                      border: `1px solid ${notificationPreferences.email.payments ? 'var(--ds-emerald)' : 'var(--ds-border-default)'}`,
                      color: notificationPreferences.email.payments ? '#022c22' : 'var(--ds-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--ds-radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    {notificationPreferences.email.payments ? '✓ Enabled' : 'Disabled'}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'var(--ds-bg-surface-raised)', borderRadius: 'var(--ds-radius-md)', border: '1px solid var(--ds-border-subtle)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ fontSize: '0.875rem', color: 'var(--ds-text-primary)' }}>Project Activity</strong>
                    <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-secondary)', margin: '0.15rem 0 0' }}>
                      Receive emails when projects are completed and finalized.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePreference('email', 'project_activity')}
                    disabled={savingNotifications}
                    style={{
                      background: notificationPreferences.email.project_activity ? 'var(--ds-emerald)' : 'var(--ds-bg-surface-inner)',
                      border: `1px solid ${notificationPreferences.email.project_activity ? 'var(--ds-emerald)' : 'var(--ds-border-default)'}`,
                      color: notificationPreferences.email.project_activity ? '#022c22' : 'var(--ds-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.75rem',
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--ds-radius-full)',
                      cursor: 'pointer',
                    }}
                  >
                    {notificationPreferences.email.project_activity ? '✓ Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. SUBSCRIPTION & PLAN */}
        <section className="settings-card" aria-label="Subscription Plan">
          <div className="settings-card-header">
            <div className="settings-card-title-wrap">
              <h2 className="settings-card-title">
                <CreditCard size={18} color="var(--ds-emerald)" />
                Subscription & Plan
              </h2>
              <p className="settings-card-desc">
                Review your current Verqio plan and manage Stripe billing.
              </p>
            </div>
            {isPro ? (
              <Badge variant="success" size="sm">
                🔒 PRO ACTIVE
              </Badge>
            ) : (
              <Badge variant="neutral" size="sm">
                FREE TIER
              </Badge>
            )}
          </div>

          <div>
            {isPro ? (
              <div className="settings-plan-box">
                <div>
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem' }}>
                    Verqio Pro Member
                  </h3>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0, lineHeight: 1.45 }}>
                    You have active access to unlimited projects, unlimited clients, custom revision allowances, full finance management, and priority support ({formatSubscription('month')}/mo or {formatSubscription('year')}/yr).
                  </p>
                </div>

                {subscription?.current_period_end && (
                  <p style={{ fontSize: '0.75rem', color: 'var(--ds-text-muted)', margin: 0 }}>
                    Next renewal date: <strong>{new Date(subscription.current_period_end).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</strong>
                  </p>
                )}

                <div style={{ paddingTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="ds-btn ds-btn-secondary ds-btn-sm"
                    onClick={handleManageBilling}
                    disabled={portalLoading}
                  >
                    <span>{portalLoading ? 'Opening Portal...' : 'Manage Subscription in Stripe'}</span>
                    <ArrowUpRight size={14} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="settings-plan-box">
                <div>
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--ds-text-primary)', margin: '0 0 0.25rem' }}>
                    Free Tier Plan
                  </h3>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--ds-text-secondary)', margin: 0, lineHeight: 1.45 }}>
                    Great for getting started with scope protection. Upgrade to Pro for unlimited active projects, unlimited clients, and custom revision allowances.
                  </p>
                </div>

                <ul className="settings-feature-list">
                  <li className="settings-feature-item">
                    <span className="settings-feature-icon">✓</span>
                    <span>Up to 3 active client projects</span>
                  </li>
                  <li className="settings-feature-item">
                    <span className="settings-feature-icon">✓</span>
                    <span>2 client revision requests per project</span>
                  </li>
                  <li className="settings-feature-item">
                    <span className="settings-feature-icon">✓</span>
                    <span>Change requests &amp; client portal</span>
                  </li>
                  <li className="settings-feature-item">
                    <span className="settings-feature-icon">✓</span>
                    <span>Basic notifications &amp; finance tracking</span>
                  </li>
                </ul>

                <div style={{ paddingTop: '0.5rem' }}>
                  <button
                    type="button"
                    className="ds-btn ds-btn-primary ds-btn-sm"
                    onClick={handleUpgrade}
                    disabled={upgradeLoading}
                  >
                    <span>
                      {upgradeLoading
                        ? 'Connecting to Stripe...'
                        : `Upgrade to Pro (${formatSubscription('month')}/mo)`}
                    </span>
                    <ArrowUpRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
