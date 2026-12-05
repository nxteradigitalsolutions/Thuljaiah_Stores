'use client';

import { useState, useTransition } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, MapPin, Plus, Trash2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { FormField } from '@/components/shared/form-field';
import { toTelHref } from '@/lib/utils';
import {
  deleteAddressAction,
  setDefaultAddressAction,
  updateProfileAction,
  upsertAddressAction,
} from '@/modules/auth/actions';
import { addressSchema, updateProfileSchema } from '@/modules/auth/schema';
import type { CustomerAddress, UserProfile } from '@/modules/auth/types';

type ProfileValues = z.infer<typeof updateProfileSchema>;
type AddressValues = z.input<typeof addressSchema>;

export function ProfileEditorCard({
  profile,
  email,
}: {
  profile: UserProfile | null;
  email: string;
}) {
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<ProfileValues>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      fullName: profile?.fullName ?? '',
      phone: profile?.phone ?? '',
    },
  });

  function onSubmit(values: ProfileValues) {
    setNotice(null);
    setErrorMsg(null);
    startTransition(async () => {
      const result = await updateProfileAction(values);
      if (!result.success) {
        setErrorMsg(result.error.message);
        return;
      }
      setNotice('Profile saved.');
    });
  }

  return (
    <Card className="rounded-xl border-border/60 shadow-sm transition-shadow hover:shadow-md">
      <CardHeader>
        <CardTitle className="font-serif text-2xl font-semibold">Profile Details</CardTitle>
        <CardDescription>
          Signed in as <span className="font-medium text-foreground">{email}</span>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="grid gap-4 sm:grid-cols-2"
          noValidate
        >
          <FormField
            id="profile-name"
            label="Full Name"
            required
            error={form.formState.errors.fullName?.message}
          >
            <Input
              id="profile-name"
              className="bg-secondary focus:bg-card"
              {...form.register('fullName')}
            />
          </FormField>

          <FormField
            id="profile-phone"
            label="Mobile Number"
            error={form.formState.errors.phone?.message}
          >
            <Input
              id="profile-phone"
              placeholder="9845012345"
              className="bg-secondary tabular-nums focus:bg-card"
              {...form.register('phone')}
            />
          </FormField>

          {(errorMsg || notice) && (
            <div className="sm:col-span-2">
              <Alert variant={errorMsg ? 'destructive' : 'default'}>
                {errorMsg ? (
                  <AlertCircle className="size-4" />
                ) : (
                  <CheckCircle2 className="size-4 text-emerald-700" />
                )}
                <AlertDescription className="text-xs">
                  {errorMsg ?? notice}
                </AlertDescription>
              </Alert>
            </div>
          )}

          <div className="sm:col-span-2">
            <Button
              type="submit"
              disabled={isPending}
              className="rounded-full px-6 font-semibold shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-primary-container"
            >
              {isPending ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function AddressBookCard({
  addresses,
}: {
  addresses: CustomerAddress[];
}) {
  const [showForm, setShowForm] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      label: 'Home',
      recipientName: '',
      phone: '',
      line1: '',
      line2: '',
      landmark: '',
      city: '',
      state: '',
      postalCode: '',
      isDefault: addresses.length === 0,
    },
  });

  function onAddAddress(values: AddressValues) {
    setErrorMsg(null);
    startTransition(async () => {
      const result = await upsertAddressAction(values);
      if (!result.success) {
        setErrorMsg(result.error.message);
        return;
      }
      setShowForm(false);
      form.reset();
    });
  }

  return (
    <Card className="rounded-xl border-border/60 shadow-sm transition-shadow hover:shadow-md">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="font-serif text-2xl font-semibold">
            Saved Delivery Addresses
          </CardTitle>
          <CardDescription>
            Addresses are strictly scoped to your customer account.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowForm((v) => !v)}
          className="rounded-full border-saffron-glow/55 bg-marigold-tint px-4 font-semibold text-secondary-accent hover:bg-saffron-glow/20 hover:text-secondary-accent"
        >
          <Plus className="size-4" />
          {showForm ? 'Cancel' : 'Add Address'}
        </Button>
      </CardHeader>

      <CardContent className="space-y-5">
        {errorMsg && (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription className="text-xs">{errorMsg}</AlertDescription>
          </Alert>
        )}

        {showForm && (
          <form
            onSubmit={form.handleSubmit(onAddAddress)}
            className="space-y-4 rounded-xl border border-dashed border-border bg-secondary/25 p-4"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="addr-label"
                label="Label"
                required
                error={form.formState.errors.label?.message}
              >
                <Input id="addr-label" {...form.register('label')} />
              </FormField>
              <FormField
                id="addr-recipient"
                label="Recipient Name"
                required
                error={form.formState.errors.recipientName?.message}
              >
                <Input id="addr-recipient" {...form.register('recipientName')} />
              </FormField>
              <FormField
                id="addr-phone"
                label="Mobile Number"
                required
                error={form.formState.errors.phone?.message}
              >
                <Input
                  id="addr-phone"
                  placeholder="9845012345"
                  {...form.register('phone')}
                />
              </FormField>
              <FormField
                id="addr-pin"
                label="PIN Code"
                required
                error={form.formState.errors.postalCode?.message}
              >
                <Input
                  id="addr-pin"
                  placeholder="560003"
                  {...form.register('postalCode')}
                />
              </FormField>
            </div>
            <FormField
              id="addr-line1"
              label="Address Line 1"
              required
              error={form.formState.errors.line1?.message}
            >
              <Input id="addr-line1" {...form.register('line1')} />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="addr-city"
                label="City"
                required
                error={form.formState.errors.city?.message}
              >
                <Input id="addr-city" {...form.register('city')} />
              </FormField>
              <FormField
                id="addr-state"
                label="State"
                required
                error={form.formState.errors.state?.message}
              >
                <Input id="addr-state" {...form.register('state')} />
              </FormField>
            </div>
            <div className="flex items-center gap-2">
              <Controller
                control={form.control}
                name="isDefault"
                render={({ field }) => (
                  <Checkbox
                    id="addr-default"
                    checked={Boolean(field.value)}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                  />
                )}
              />
              <Label htmlFor="addr-default" className="font-normal">
                Set as default delivery address
              </Label>
            </div>
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? 'Saving...' : 'Save Address'}
            </Button>
          </form>
        )}

        {addresses.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            You have not saved any delivery addresses yet.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {addresses.map((addr) => (
              <div
                key={addr.id}
                className={`flex flex-col justify-between rounded-xl border p-5 text-sm ${
                  addr.isDefault
                    ? 'border-primary/30 bg-indigo-tint/25'
                    : 'border-border/70 bg-card'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-foreground">
                      <MapPin className="size-4 text-primary" />
                      <span>{addr.label}</span>
                    </div>
                    {addr.isDefault && (
                      <Badge className="rounded-full bg-primary text-primary-foreground">
                        Default
                      </Badge>
                    )}
                  </div>
                  <p className="mt-2 font-medium text-foreground">
                    {addr.recipientName}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {addr.line1}
                    {addr.line2 ? `, ${addr.line2}` : ''}
                  </p>
                  <p className="text-muted-foreground">
                    {addr.city}, {addr.state} - {addr.postalCode}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Phone:{' '}
                    <a
                      href={toTelHref(addr.phone)}
                      className="hover:text-primary hover:underline"
                    >
                      {addr.phone}
                    </a>
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
                  {!addr.isDefault && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={isPending}
                      onClick={() =>
                        startTransition(async () => {
                          await setDefaultAddressAction(addr.id);
                        })
                      }
                    >
                      Make Default
                    </Button>
                  )}
                  <ConfirmDialog
                    trigger={
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={isPending}
                        className="ml-auto text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                        Delete
                      </Button>
                    }
                    title={`Delete "${addr.label}" address?`}
                    description={`This removes ${addr.recipientName}'s saved address (${addr.postalCode}) from your address book.`}
                    confirmLabel="Delete Address"
                    isPending={isPending}
                    onConfirm={() =>
                      new Promise<void>((resolve) => {
                        startTransition(async () => {
                          await deleteAddressAction(addr.id);
                          resolve();
                        });
                      })
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
