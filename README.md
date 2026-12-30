# Oryza Descriptor Data Collector (Next.js + Supabase)

A field-ready Next.js (App Router, TypeScript, Tailwind CSS) application for collecting wild and cultivated rice (*Oryza* spp.) characterization and evaluation data based on the **Bioversity International, IRRI, and WARDA (2007)** descriptor standard.

## Features Included
- **Multi-Accession Management**: Create, switch between, duplicate, and delete multiple rice accessions (with independent passport data, plot design, observations, and photos).
- **Replications & Plant-Level Matrix**: Track `R1..Rn` replications and `P1..Pn` individual plants per replication.
- **Auto-calculated Mean ± SD**: Live summary statistics per replication and across all replications for numeric traits.
- **Photo Capture per Plant**: Upload or capture photos directly from a mobile camera (`capture="environment"`) attached to each `Rep × Plant` cell, stored offline as compressed data URLs and synced to Supabase.
- **Supabase / PostgreSQL Sync**: Full two-way cloud sync (`Sync to Supabase` and `Pull from Supabase`) with graceful offline-first `localStorage` fallback.
- **CSV & JSON Export**: Export all accessions or the active accession in tidy CSV format (ready for R, Python, or Excel).

## Quick Start
1. Install dependencies:
   ```bash
   pnpm install
   ```
2. (Optional) Enable Supabase Cloud Sync:
   - Create a project at [https://supabase.com](https://supabase.com).
   - Open the **SQL Editor** and run `supabase/schema.sql`.
   - Copy `.env.local.example` to `.env.local` and paste your `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Run the development server:
   ```bash
   pnpm dev
   ```
4. Open [http://localhost:3000](http://localhost:3000).
