'use client';

import { useState, type FormEvent } from 'react';
import { BellRing, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function NewsletterSection() {
  const [email, setEmail] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'info';
    message: string;
  } | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setFeedback({
        type: 'error',
        message: 'Please enter a valid email address.',
      });
      return;
    }

    // Honest state: mailing-list persistence is not yet backed by Resend Audiences/DB.
    setFeedback({
      type: 'info',
      message:
        'Thank you for your interest. Automated newsletter subscriptions will be enabled once Resend Audiences is connected — register an account anytime for order and restock updates.',
    });
    setEmail('');
  }

  return (
    <section
      aria-labelledby="store-updates-heading"
      className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 lg:px-8"
    >
      <div className="flex flex-col gap-6 rounded-xl border border-border/70 bg-gradient-to-r from-indigo-tint via-card to-marigold-tint p-6 shadow-md sm:p-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl space-y-1.5">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-secondary-accent">
            <BellRing className="size-3.5" />
            <span>Seasonal Restocks &amp; Festive Samagri</span>
          </div>
          <h2
            id="store-updates-heading"
            className="font-serif text-2xl font-bold text-foreground sm:text-3xl"
          >
            Stay Informed on Fresh Harvests &amp; Festival Kits
          </h2>
          <p className="text-sm text-muted-foreground">
            Receive notices when seasonal Kirana harvests, brassware, and
            classical Ayurvedic batches arrive in stock.
          </p>
        </div>

        <div className="w-full max-w-md space-y-2">
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-2.5 sm:flex-row"
            noValidate
          >
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email address"
              aria-label="Email address for store updates"
              className="h-11 flex-1 rounded-full border-border bg-card px-4"
            />
            <Button
              type="submit"
              size="lg"
              className="h-11 shrink-0 rounded-full px-6 font-semibold shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-primary-container"
            >
              Notify Me
            </Button>
          </form>

          {feedback && (
            <p
              role="status"
              className={
                feedback.type === 'error'
                  ? 'text-xs font-medium text-destructive'
                  : 'flex items-start gap-1.5 text-xs text-muted-foreground'
              }
            >
              {feedback.type === 'info' && (
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
              )}
              <span>{feedback.message}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
