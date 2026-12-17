import React, { useState } from 'react';
import { X, CheckCircle2, Users, Briefcase, Receipt, FileSpreadsheet, ArrowRight } from 'lucide-react';
import { AccessibleButton } from './AccessibleComponents';

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    title: 'Welcome to FinFlow',
    description:
      'FinFlow helps you manage clients, finance deals, daily repayments, outside investors, and partner capital in one simple place.',
    icon: CheckCircle2,
    tip: 'Use the Quick Actions bar at the top of the Dashboard for your most common daily tasks.',
  },
  {
    title: '1. Add Your Clients',
    description:
      'Start by adding a client with their name, mobile number, and address in the Clients section.',
    icon: Users,
    tip: 'You can search any client by name or mobile number.',
  },
  {
    title: '2. Create a Finance Deal',
    description:
      'Select a client, enter the finance amount, interest rate, and duration. FinFlow automatically calculates the repayment schedule.',
    icon: Briefcase,
    tip: 'You can also link outside investors or partners to share funding and returns.',
  },
  {
    title: '3. Receive Payments Safely',
    description:
      'Click "Receive Payment" on the Dashboard, pick the client and deal, enter the amount received, and confirm to generate a receipt.',
    icon: Receipt,
    tip: 'Principal returned and profit (ROI) are always tracked separately.',
  },
  {
    title: '4. View Clear Reports',
    description:
      'Open Financial Reports anytime to view or download individual Investor and Partner statements.',
    icon: FileSpreadsheet,
    tip: 'You can reopen this guide anytime using the "Quick Guide" button on the Dashboard.',
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ isOpen, onClose }) => {
  const [step, setStep] = useState(0);

  if (!isOpen) return null;

  const current = STEPS[step];
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  const handleFinish = () => {
    localStorage.setItem('finflow_onboarding_completed', 'true');
    setStep(0);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-lg w-full p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-[#8B1A1A]/10 text-[#8B1A1A] flex items-center justify-center shrink-0">
              <Icon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Step {step + 1} of {STEPS.length}
              </p>
              <h2 id="onboarding-title" className="text-lg font-bold text-slate-900">
                {current.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            aria-label="Skip guide"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">{current.description}</p>

        <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3.5 text-xs text-amber-900">
          <span className="font-semibold">Tip: </span>
          {current.tip}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleFinish}
            className="text-sm font-medium text-slate-500 hover:text-slate-800 px-2 py-1"
          >
            Skip Guide
          </button>

          <div className="flex items-center gap-2">
            {step > 0 && (
              <AccessibleButton
                variant="outline"
                size="normal"
                onClick={() => setStep((s) => s - 1)}
              >
                Back
              </AccessibleButton>
            )}
            {isLast ? (
              <AccessibleButton variant="primary" size="normal" onClick={handleFinish}>
                Get Started
              </AccessibleButton>
            ) : (
              <AccessibleButton
                variant="primary"
                size="normal"
                icon={ArrowRight}
                onClick={() => setStep((s) => s + 1)}
              >
                Next
              </AccessibleButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
