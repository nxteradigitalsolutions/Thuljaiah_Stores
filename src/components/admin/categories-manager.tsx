'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, FolderPlus, Pencil } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/shared/form-field';
import {
  createCategoryAction,
  toggleCategoryStatusAction,
  updateCategoryAction,
} from '@/modules/categories/actions';
import { categoryInputSchema } from '@/modules/categories/schema';
import type { CategoryRecord } from '@/modules/categories/types';

type CategoryFormValues = z.input<typeof categoryInputSchema>;

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function CategoriesManager({
  initialCategories,
}: {
  initialCategories: CategoryRecord[];
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryInputSchema),
    defaultValues: {
      name: '',
      slug: '',
      parentId: null,
      description: '',
      sortOrder: 0,
      isActive: true,
    },
  });

  function startEdit(cat: CategoryRecord) {
    setEditingId(cat.id);
    setNotice(null);
    setErrorMsg(null);
    form.reset({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      parentId: cat.parentId,
      description: cat.description ?? '',
      sortOrder: cat.sortOrder,
      isActive: cat.isActive,
    });
  }

  function resetForm() {
    setEditingId(null);
    form.reset({
      name: '',
      slug: '',
      parentId: null,
      description: '',
      sortOrder: 0,
      isActive: true,
    });
  }

  function onSubmit(values: CategoryFormValues) {
    setNotice(null);
    setErrorMsg(null);
    startTransition(async () => {
      const result = editingId
        ? await updateCategoryAction(editingId, values)
        : await createCategoryAction(values);

      if (!result.success) {
        setErrorMsg(result.error.message);
        return;
      }

      setNotice(editingId ? 'Category updated.' : 'Category created.');
      resetForm();
      router.refresh();
    });
  }

  const rootCategories = initialCategories.filter((c) => c.parentId === null);

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-serif text-xl">
            <FolderPlus className="size-5 text-primary" />
            {editingId ? 'Edit Category' : 'New Category'}
          </CardTitle>
          <CardDescription>
            Create or organize top-level departments and subcategories.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            noValidate
          >
            <FormField
              id="cat-name"
              label="Category Name"
              required
              error={form.formState.errors.name?.message}
            >
              <Input
                id="cat-name"
                {...form.register('name', {
                  onChange: (e) => {
                    if (!editingId) {
                      form.setValue('slug', slugify(e.target.value));
                    }
                  },
                })}
              />
            </FormField>

            <FormField
              id="cat-slug"
              label="Slug"
              required
              error={form.formState.errors.slug?.message}
            >
              <Input id="cat-slug" {...form.register('slug')} />
            </FormField>

            <FormField
              id="cat-parent"
              label="Parent Category"
              error={form.formState.errors.parentId?.message}
            >
              <Controller
                control={form.control}
                name="parentId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? 'none'}
                    onValueChange={(val) =>
                      field.onChange(val === 'none' ? null : val)
                    }
                  >
                    <SelectTrigger id="cat-parent" className="w-full">
                      <SelectValue placeholder="None (Top-level)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None (Top-level)</SelectItem>
                      {rootCategories
                        .filter((c) => c.id !== editingId)
                        .map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>
                            {cat.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField
              id="cat-sort"
              label="Sort Order"
              error={form.formState.errors.sortOrder?.message}
            >
              <Input
                id="cat-sort"
                type="number"
                {...form.register('sortOrder', { valueAsNumber: true })}
              />
            </FormField>

            <FormField
              id="cat-desc"
              label="Description"
              error={form.formState.errors.description?.message}
            >
              <Textarea id="cat-desc" rows={3} {...form.register('description')} />
            </FormField>

            <div className="flex items-center gap-2">
              <Controller
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <Checkbox
                    id="cat-active"
                    checked={Boolean(field.value)}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                  />
                )}
              />
              <Label htmlFor="cat-active" className="font-normal">
                Active on storefront
              </Label>
            </div>

            {errorMsg && (
              <Alert variant="destructive">
                <AlertCircle className="size-4" />
                <AlertDescription className="text-xs">{errorMsg}</AlertDescription>
              </Alert>
            )}
            {notice && (
              <Alert>
                <CheckCircle2 className="size-4 text-emerald-700" />
                <AlertDescription className="text-xs">{notice}</AlertDescription>
              </Alert>
            )}

            <div className="flex gap-2">
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? 'Saving...'
                  : editingId
                    ? 'Save Changes'
                    : 'Create Category'}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="font-serif text-xl">
            All Categories ({initialCategories.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {initialCategories.map((cat) => {
            const parent = initialCategories.find((p) => p.id === cat.parentId);
            return (
              <div
                key={cat.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3.5 text-sm"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {cat.name}
                    </span>
                    <Badge variant={cat.isActive ? 'secondary' : 'outline'}>
                      {cat.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                    {parent && (
                      <Badge variant="outline">Under {parent.name}</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                    /{cat.slug} · sort {cat.sortOrder}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => startEdit(cat)}
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={isPending}
                    onClick={() =>
                      startTransition(async () => {
                        await toggleCategoryStatusAction({
                          id: cat.id,
                          isActive: !cat.isActive,
                        });
                        router.refresh();
                      })
                    }
                  >
                    {cat.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
