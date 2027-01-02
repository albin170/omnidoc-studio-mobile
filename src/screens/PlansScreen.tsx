import React, { useEffect, useState } from 'react';
import { CreditCard, HardDrive, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatFileSize } from '../engines/formatDetector';
import { apiClient } from '../services/apiClient';
import { PublishedPlanItem, UserUsageMetrics } from '../types';

export const PlansScreen: React.FC<{
  userPlanModuleEnabled?: boolean;
  onToast: (type: 'info' | 'success' | 'error', message: string) => void;
}> = ({ userPlanModuleEnabled = false, onToast }) => {
  const { user, entitlements, isOnline } = useAuth();
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [plans, setPlans] = useState<PublishedPlanItem[]>([]);
  const [usage, setUsage] = useState<UserUsageMetrics | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOnline) return;
    apiClient.getUsage().then(setUsage).catch(() => {});
    if (!userPlanModuleEnabled) return;
    setLoading(true);
    apiClient
      .getPublishedPlans()
      .then((list) => setPlans(list as PublishedPlanItem[]))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [isOnline, userPlanModuleEnabled]);

  const storageUsed = usage?.storage_used_bytes ?? 0;
  const storageQuota = usage?.storage_quota_bytes ?? entitlements?.storage_quota_bytes ?? 0;

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-liquid rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5" /> Subscription &amp; Quotas
            </p>
            <h2 className="font-display text-base font-bold mt-0.5">
              {entitlements?.plan_name || user?.planTier?.toUpperCase() || 'Free Plan'}
            </h2>
          </div>
          <span className="px-2.5 py-1 rounded-full glass-pill-active text-[10px] font-bold uppercase">
            {entitlements?.plan_slug || user?.planTier || 'free'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="glass-crystal rounded-xl p-2.5">
            <p className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
              <HardDrive className="w-3 h-3 text-sky-400" /> Storage Used
            </p>
            <p className="font-bold mt-0.5">
              {formatFileSize(storageUsed)}
              {storageQuota > 0 ? ` / ${formatFileSize(storageQuota)}` : ''}
            </p>
          </div>
          <div className="glass-crystal rounded-xl p-2.5">
            <p className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
              <Zap className="w-3 h-3 text-amber-400" /> Documents
            </p>
            <p className="font-bold mt-0.5">{usage?.documents_count ?? 0} vault file(s)</p>
          </div>
        </div>
      </div>

      {!userPlanModuleEnabled ? (
        <div className="glass-card rounded-2xl p-5 text-center space-y-2">
          <ShieldCheck className="w-8 h-8 mx-auto text-sky-400" />
          <p className="text-sm font-bold">Plan Management Managed by Admin</p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Self-serve plan changes are currently disabled by organization policy. Your current{' '}
            <strong>{(user?.planTier || 'free').toUpperCase()}</strong> entitlements remain active.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl glass-card text-xs font-semibold">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`py-2 rounded-lg ${billingCycle === 'monthly' ? 'glass-btn-primary' : 'text-[var(--text-secondary)]'}`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`py-2 rounded-lg ${billingCycle === 'annual' ? 'glass-btn-primary' : 'text-[var(--text-secondary)]'}`}
            >
              Annual (-20%)
            </button>
          </div>

          {loading ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
              Loading published plans…
            </div>
          ) : plans.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
              No published subscription plans returned by backend.
            </div>
          ) : (
            <div className="space-y-3">
              {plans.map((plan) => {
                const isCurrent = user?.planTier === plan.slug;
                const priceCents =
                  billingCycle === 'annual' ? plan.annual_price_cents / 12 : plan.monthly_price_cents;
                const priceText = priceCents === 0 ? '$0' : `$${(priceCents / 100).toFixed(0)}`;
                return (
                  <div key={plan.slug} className="glass-card rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-sky-400" /> {plan.name}
                        </h3>
                        <p className="text-[11px] text-[var(--text-secondary)]">{plan.description}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-lg font-bold">{priceText}</p>
                        <p className="text-[10px] text-[var(--text-muted)]">/mo</p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <span>Storage: {formatFileSize(plan.storage_quota_bytes)}</span>
                      <span>Docs/mo: {plan.monthly_processing_quota === -1 ? 'Unlimited' : plan.monthly_processing_quota}</span>
                      <span>OCR: {plan.ocr_quota === -1 ? 'Unlimited' : plan.ocr_quota}</span>
                      <span>AI Ops: {plan.ai_processing_quota === -1 ? 'Unlimited' : plan.ai_processing_quota}</span>
                    </div>
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() =>
                        onToast(
                          'info',
                          `Contact your administrator to switch to the ${plan.name} plan (in-app billing disabled).`
                        )
                      }
                      className={`w-full h-9 rounded-xl text-xs font-semibold ${
                        isCurrent ? 'glass-crystal text-[var(--text-muted)]' : 'glass-btn-primary'
                      }`}
                    >
                      {isCurrent ? 'Current Plan' : `Request ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
