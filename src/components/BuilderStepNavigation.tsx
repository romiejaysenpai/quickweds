'use client';

import { ArrowLeft, ArrowRight, ChevronDown, type LucideIcon } from 'lucide-react';

type Step = { id: string; title: string; icon: LucideIcon };

export default function BuilderStepNavigation({ steps, currentStep, onChange }: {
    steps: Step[];
    currentStep: number;
    onChange: (step: number) => void;
}) {
    const ActiveIcon = steps[currentStep].icon;
    return (
        <nav aria-label="Builder steps" className="qw-builder-steps mb-4 rounded-xl border border-primary/15 bg-white p-2 lg:mb-5">
            <div className="mb-2 hidden items-center justify-between gap-3 lg:flex">
                <div className="min-w-0">
                    <h2 className="hidden text-sm font-semibold text-foreground lg:block">{steps[currentStep].title}</h2>
                </div>
                <span className="shrink-0 rounded-full bg-primary/5 px-2.5 py-1 text-xs font-semibold tabular-nums text-primary">Step {currentStep + 1} <span className="font-normal text-text-secondary">of {steps.length}</span></span>
            </div>

            <div className="flex items-center gap-2 lg:hidden">
                <button type="button" aria-label="Previous builder section" disabled={currentStep === 0} onClick={() => onChange(currentStep - 1)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border text-primary transition-colors hover:bg-neutral disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="relative min-w-0 flex-1 rounded-xl border border-primary/20 bg-primary/5">
                    <ActiveIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
                    <h2 className="sr-only lg:hidden">{steps[currentStep].title}</h2>
                    <select aria-label="Jump to builder step" value={currentStep} onChange={event => onChange(Number(event.target.value))} className="min-h-11 w-full appearance-none rounded-xl bg-transparent py-2 pl-10 pr-8 text-base font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                        {steps.map((step, index) => <option key={step.id} value={index}>{index + 1} / {steps.length} · {step.title}</option>)}
                    </select>
                    <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary" />
                </div>
                <button type="button" aria-label="Next builder section" disabled={currentStep === steps.length - 1} onClick={() => onChange(currentStep + 1)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border text-primary transition-colors hover:bg-neutral disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>

            <ol className="hidden grid-cols-[repeat(10,minmax(44px,1fr))] gap-1 overflow-x-auto lg:grid">
                {steps.map((step, index) => {
                    const Icon = step.icon;
                    const active = index === currentStep;
                    return <li key={step.id} className="min-w-0">
                        <button type="button" onClick={() => onChange(index)} title={step.title} aria-label={step.title} aria-current={active ? 'step' : undefined} className={`qw-builder-step group relative flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-lg border px-1 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${active ? 'border-primary bg-primary/10 text-foreground shadow-sm' : 'border-border/70 bg-white text-text-secondary hover:border-primary/40 hover:bg-primary/5 hover:text-primary'}`}>
                            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span aria-hidden="true" className="shrink-0 whitespace-nowrap text-[10px] font-semibold tabular-nums">{index + 1}</span>
                        </button>
                    </li>;
                })}
            </ol>

            <div role="progressbar" aria-label="Builder progress" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={currentStep + 1} aria-valuetext={`Step ${currentStep + 1} of ${steps.length}, ${steps[currentStep].title}`} className="mt-2 flex h-0.5 gap-1 overflow-hidden rounded-full">
                {steps.map((step, index) => <span key={step.id} className={`h-full flex-1 rounded-full transition-colors motion-reduce:transition-none ${index <= currentStep ? 'bg-primary' : 'bg-primary/10'}`} />)}
            </div>
        </nav>
    );
}
