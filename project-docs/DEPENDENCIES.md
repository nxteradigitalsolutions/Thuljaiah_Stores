# Project Dependencies — Thuljaiah Stores

All packages currently installed in `package.json` and the exact architectural reason each is required.

---

## 1. Runtime Dependencies

| Package | Version Spec | Why It Is Required |
| :--- | :--- | :--- |
| `next` | `^16.4.6` | Core full-stack React framework providing App Router, React Server Components (RSC), Server Actions, Route Handlers, `next/image`, `next/font`, and `proxy.ts` request interception. |
| `react` | `^19.1.0` | UI rendering library required by Next.js 16, supporting Server Components and `useActionState`. |
| `react-dom` | `^19.1.0` | Browser DOM renderer paired with `react` for hydration of interactive Client Component leaves. |
| `@supabase/ssr` | `^0.12.7` | Official Supabase SSR integration for Next.js App Router (`createBrowserClient`, `createServerClient`), managing HTTP-only auth session cookies across Server Components, Server Actions, and `proxy.ts`. |
| `@supabase/supabase-js` | `^2.119.2` | Core Supabase client SDK used internally by `@supabase/ssr` and by the server-only service-role admin client (`src/lib/supabase/admin.ts`) for PostgreSQL queries, RPCs, Auth, and Storage. |
| `@hookform/resolvers` | `^7.0.9` | Connects `react-hook-form` to `zod` validation schemas for client-side accessible form errors. |
| `react-hook-form` | `^7.92.0` | Lightweight, accessible form state management for auth, checkout, address, and admin forms. |
| `zod` | `^4.6.7` | Runtime schema validation for environment variables (`src/lib/env.ts`), Server Action inputs, Route Handler payloads, and shared form schemas. |
| `lucide-react` | `^0.511.0` | Tree-shakeable vector icon library used across `shadcn/ui` primitives, storefront navigation, and admin console controls. |
| `radix-ui` | `^1.8.1` | Accessible headless UI primitives installed by `shadcn/ui` (e.g., `Slot` for `Button asChild` composition and accessible ARIA behaviors). |
| `class-variance-authority` | `^0.7.1` | Type-safe component variant builder (`cva`) required by `shadcn/ui` components (`Button`, `Badge`, `Alert`). |
| `clsx` | `^2.1.1` | Conditional CSS class name composition used by `src/lib/utils.ts`. |
| `tailwind-merge` | `^3.3.0` | Resolves conflicting Tailwind utility classes cleanly in `cn()`. |
| `cn` | `^0.5.2` | Lightweight `cn` helper package referenced directly by `shadcn@4.23.0` generated UI components. |
| `server-only` | `^0.0.1` | Build-time marker imported in `src/lib/supabase/admin.ts` so accidentally importing the service-role client into any Client Component fails the Next.js build immediately. |

---

## 2. Development Dependencies

| Package | Version Spec | Why It Is Required |
| :--- | :--- | :--- |
| `typescript` | `^5.8.3` | Static type checking (`tsc --noEmit`) with `strict` and `noUncheckedIndexedAccess` enabled. |
| `@types/node` | `^22.15.0` | TypeScript definitions for Node.js APIs (`process.env`, `node:path`, `node:crypto`). |
| `@types/react` | `^19.1.0` | TypeScript definitions for React 19 components, hooks, and `ReactNode`. |
| `@types/react-dom` | `^19.1.0` | TypeScript definitions for `react-dom`. |
| `tailwindcss` | `^4.3.5` | Utility-first CSS v4 engine powering theme tokens (`@theme inline`) and responsive design. |
| `@tailwindcss/postcss` | `^4.3.5` | Official PostCSS plugin compiling Tailwind CSS v4 in Next.js (`postcss.config.mjs`). |
| `eslint` | `^9.26.0` | Static code analysis using flat configuration (`eslint.config.mjs`). |
| `eslint-config-next` | `^16.4.6` | Official Next.js ESLint preset (`core-web-vitals` and `typescript`) enforcing Core Web Vitals, React Hooks, accessibility (`jsx-a11y`), and TypeScript rules. |
| `vitest` | `^5.1.2` | Unit and security-boundary test runner executing automated checks across `tests/**/*.test.ts`. |
