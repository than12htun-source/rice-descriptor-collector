"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Camera,
  Cloud,
  CloudOff,
  Download,
  Filter,
  Plus,
  RefreshCw,
  RotateCcw,
  Sprout,
  Trash2,
  Users,
  Calculator,
  X,
} from "lucide-react";
import { DESCRIPTOR_CATEGORIES, RICE_DESCRIPTORS } from "@/data/descriptors";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  AccessionRecord,
  DescriptorCategory,
  DescriptorDef,
  PlantPhoto,
  UserRole,
} from "@/types/rice-descriptors";

const STORAGE_KEY = "rice-descriptor-collector-v2";

function makeId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "acc-" + Math.random().toString(36).slice(2, 11);
}

function createNewAccession(index = 1): AccessionRecord {
  return {
    id: makeId(),
    instituteCode: "",
    accessionNumber: `IRGC-${String(index).padStart(4, "0")}`,
    accessionName: "",
    speciesType: "cultivated",
    scientificName: "Oryza sativa",
    cultivarGroup: "1",
    sowingDate: "20270515",
    environment: "1",
    plotNumber: `Block-A / Row-${index}`,
    plantSpacingCm: "20",
    rowSpacingCm: "25",
    replications: 3,
    plantsPerRep: 5,
    observations: {},
    photos: {},
    updatedAt: new Date().toISOString(),
  };
}

function computeStats(values: number[]) {
  if (values.length === 0) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.length > 1
      ? values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (values.length - 1)
      : 0;
  return { n: values.length, mean, sd: Math.sqrt(variance) };
}

export default function RiceDataCollector() {
  const [role, setRole] = useState<UserRole>("researcher");
  const [accessions, setAccessions] = useState<AccessionRecord[]>([createNewAccession(1)]);
  const [activeId, setActiveId] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<DescriptorCategory>("vegetative");
  const [activeRep, setActiveRep] = useState<number>(1);
  const [onlyAnnexI, setOnlyAnnexI] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<string>("");
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [photoModal, setPhotoModal] = useState<{ rep: number; plant: number } | null>(null);

  // Load saved records from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.accessions) && parsed.accessions.length > 0) {
          setAccessions(parsed.accessions);
          setActiveId(parsed.activeId || parsed.accessions[0].id);
          return;
        }
      }
    } catch {
      // ignore corrupted storage
    }
    const first = createNewAccession(1);
    setAccessions([first]);
    setActiveId(first.id);
  }, []);

  // Auto-save to localStorage
  useEffect(() => {
    if (!activeId || accessions.length === 0) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ accessions, activeId }));
    } catch {
      // ignore quota errors
    }
  }, [accessions, activeId]);

  const activeAccession = useMemo(() => {
    return accessions.find((a) => a.id === activeId) || accessions[0];
  }, [accessions, activeId]);

  const updateActive = (patch: Partial<AccessionRecord>) => {
    if (!activeAccession) return;
    setAccessions((prev) =>
      prev.map((a) =>
        a.id === activeAccession.id
          ? { ...a, ...patch, updatedAt: new Date().toISOString() }
          : a
      )
    );
  };

  const addAccession = () => {
    const next = createNewAccession(accessions.length + 1);
    setAccessions((prev) => [...prev, next]);
    setActiveId(next.id);
    setActiveRep(1);
  };

  const deleteAccession = (id: string) => {
    if (accessions.length <= 1) {
      alert("At least one accession must remain.");
      return;
    }
    if (!confirm("Delete this accession and all its recorded data?")) return;
    const remaining = accessions.filter((a) => a.id !== id);
    setAccessions(remaining);
    if (activeId === id) setActiveId(remaining[0].id);
  };

  const visibleDescriptors = useMemo(() => {
    if (!activeAccession) return [];
    return RICE_DESCRIPTORS.filter((d) => {
      if (d.category !== activeCategory) return false;
      if (onlyAnnexI && !d.highlyDiscriminating) return false;
      if (d.speciesScope && d.speciesScope !== "all" && d.speciesScope !== activeAccession.speciesType) {
        return false;
      }
      return true;
    });
  }, [activeCategory, onlyAnnexI, activeAccession]);

  const updateCell = (rep: number, plant: number, descriptorId: string, value: string) => {
    if (!activeAccession) return;
    const key = `${rep}_${plant}_${descriptorId}`;
    updateActive({ observations: { ...activeAccession.observations, [key]: value } });
  };

  const getCell = (rep: number, plant: number, descriptorId: string) => {
    return activeAccession?.observations[`${rep}_${plant}_${descriptorId}`] ?? "";
  };

  const getPlantPhotos = (rep: number, plant: number): PlantPhoto[] => {
    if (!activeAccession) return [];
    return activeAccession.photos?.[`${rep}_${plant}`] ?? [];
  };

  const handlePhotoUpload = (rep: number, plant: number, files: FileList | null) => {
    if (!files || !activeAccession) return;
    const key = `${rep}_${plant}`;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        if (!dataUrl) return;
        const newPhoto: PlantPhoto = {
          id: makeId(),
          dataUrl,
          caption: file.name,
          takenAt: new Date().toISOString(),
        };
        setAccessions((prev) =>
          prev.map((a) => {
            if (a.id !== activeAccession.id) return a;
            const current = a.photos?.[key] ?? [];
            return {
              ...a,
              photos: { ...a.photos, [key]: [...current, newPhoto] },
              updatedAt: new Date().toISOString(),
            };
          })
        );
      };
      reader.readAsDataURL(file);
    });
  };

  const removePhoto = (rep: number, plant: number, photoId: string) => {
    if (!activeAccession) return;
    const key = `${rep}_${plant}`;
    const current = activeAccession.photos?.[key] ?? [];
    updateActive({
      photos: {
        ...activeAccession.photos,
        [key]: current.filter((p) => p.id !== photoId),
      },
    });
  };

  const getDescriptorStats = (d: DescriptorDef, scope: "rep" | "all") => {
    if (!activeAccession || d.inputType !== "number") return null;
    const vals: number[] = [];
    const reps =
      scope === "rep"
        ? [activeRep]
        : Array.from({ length: activeAccession.replications }, (_, i) => i + 1);
    for (const r of reps) {
      for (let p = 1; p <= activeAccession.plantsPerRep; p++) {
        const num = parseFloat(getCell(r, p, d.id));
        if (!Number.isNaN(num)) vals.push(num);
      }
    }
    return computeStats(vals);
  };

  const pushToSupabase = async () => {
    if (!supabase) {
      setSyncStatus("Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL & ANON_KEY in .env.local.");
      return;
    }
    setIsSyncing(true);
    setSyncStatus("Syncing to Supabase...");
    try {
      const payload = accessions.map((a) => ({
        id: a.id,
        accession_number: a.accessionNumber,
        accession_name: a.accessionName,
        institute_code: a.instituteCode,
        species_type: a.speciesType,
        scientific_name: a.scientificName,
        cultivar_group: a.cultivarGroup,
        sowing_date: a.sowingDate,
        environment: a.environment,
        plot_number: a.plotNumber,
        plant_spacing_cm: a.plantSpacingCm,
        row_spacing_cm: a.rowSpacingCm,
        replications: a.replications,
        plants_per_rep: a.plantsPerRep,
        observations: a.observations,
        photos: a.photos,
        updated_at: a.updatedAt,
      }));
      const { error } = await supabase.from("accessions").upsert(payload, { onConflict: "id" });
      if (error) throw error;
      setSyncStatus(`Synced ${payload.length} accession(s) at ${new Date().toLocaleTimeString()}`);
    } catch (err: unknown) {
      setSyncStatus(`Sync error: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const pullFromSupabase = async () => {
    if (!supabase) {
      setSyncStatus("Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL & ANON_KEY in .env.local.");
      return;
    }
    setIsSyncing(true);
    setSyncStatus("Loading from Supabase...");
    try {
      const { data, error } = await supabase
        .from("accessions")
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      if (data && data.length > 0) {
        const mapped: AccessionRecord[] = data.map((row) => ({
          id: row.id,
          instituteCode: row.institute_code ?? "",
          accessionNumber: row.accession_number ?? "",
          accessionName: row.accession_name ?? "",
          speciesType: row.species_type === "wild" ? "wild" : "cultivated",
          scientificName: row.scientific_name ?? "Oryza sativa",
          cultivarGroup: row.cultivar_group ?? "1",
          sowingDate: row.sowing_date ?? "",
          environment: row.environment ?? "1",
          plotNumber: row.plot_number ?? "",
          plantSpacingCm: row.plant_spacing_cm ?? "20",
          rowSpacingCm: row.row_spacing_cm ?? "25",
          replications: Number(row.replications) || 3,
          plantsPerRep: Number(row.plants_per_rep) || 5,
          observations: row.observations ?? {},
          photos: row.photos ?? {},
          updatedAt: row.updated_at ?? new Date().toISOString(),
        }));
        setAccessions(mapped);
        setActiveId(mapped[0].id);
        setSyncStatus(`Pulled ${mapped.length} accession(s) from Supabase`);
      } else {
        setSyncStatus("No accessions found in Supabase yet.");
      }
    } catch (err: unknown) {
      setSyncStatus(`Load error: ${err instanceof Error ? err.message : "Unknown error"}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const exportCSV = (scope: "active" | "all") => {
    const targets = scope === "active" && activeAccession ? [activeAccession] : accessions;
    const headers = [
      "AccessionNumber",
      "AccessionName",
      "SpeciesType",
      "ScientificName",
      "Plot",
      "Replication",
      "PlantNumber",
      "DescriptorID",
      "DescriptorName",
      "Unit",
      "Value",
      "PhotoCount",
    ];
    const rows: string[][] = [];
    for (const acc of targets) {
      for (let r = 1; r <= acc.replications; r++) {
        for (let p = 1; p <= acc.plantsPerRep; p++) {
          const photoCount = String((acc.photos?.[`${r}_${p}`] ?? []).length);
          for (const d of RICE_DESCRIPTORS) {
            const val = acc.observations[`${r}_${p}_${d.id}`] ?? "";
            if (val !== "") {
              rows.push([
                acc.accessionNumber,
                `"${acc.accessionName.replace(/"/g, '""')}"`,
                acc.speciesType,
                acc.scientificName,
                `"${acc.plotNumber.replace(/"/g, '""')}"`,
                `R${r}`,
                `P${p}`,
                d.id,
                `"${d.name.replace(/"/g, '""')}"`,
                d.unit ?? "",
                val,
                photoCount,
              ]);
            }
          }
        }
      }
    }
    const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      scope === "active"
        ? `${activeAccession?.accessionNumber || "rice"}_descriptors.csv`
        : `all_rice_accessions.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJSON = () => {
    const blob = new Blob(
      [JSON.stringify({ accessions, exportedAt: new Date().toISOString() }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rice_accessions_backup.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetActiveObservations = () => {
    if (!activeAccession) return;
    if (confirm(`Clear all observations for ${activeAccession.accessionNumber}?`)) {
      updateActive({ observations: {} });
    }
  };

  if (!activeAccession) return null;

  const plantNumbers = Array.from({ length: activeAccession.plantsPerRep }, (_, i) => i + 1);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Header */}
        <header className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-100 text-emerald-700 rounded-xl">
              <Sprout className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Oryza Descriptor Data Collector
              </h1>
              <p className="text-sm text-slate-500">
                Multi-Accession • Replications • Plant Photo Capture • Supabase Sync
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Role Toggle */}
            <div className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-medium">
              <Users className="w-3.5 h-3.5 ml-2 text-slate-500" />
              {(["researcher", "student", "teacher"] as UserRole[]).map((r) => (
                <button
                  key={r}
                  onClick={() => setRole(r)}
                  className={`px-3 py-1.5 rounded-lg capitalize transition ${
                    role === r
                      ? "bg-white text-emerald-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <button
              onClick={pushToSupabase}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 transition disabled:opacity-60"
            >
              {isSupabaseConfigured ? (
                <Cloud className="w-4 h-4" />
              ) : (
                <CloudOff className="w-4 h-4" />
              )}
              Sync Cloud
            </button>

            <button
              onClick={pullFromSupabase}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-medium hover:bg-indigo-100 transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
              Pull
            </button>

            <button
              onClick={() => exportCSV("active")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition"
            >
              <Download className="w-4 h-4" />
              CSV
            </button>

            <button
              onClick={() => exportCSV("all")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-medium hover:bg-slate-900 transition"
            >
              All CSV
            </button>

            <button
              onClick={exportJSON}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-100 transition"
            >
              JSON
            </button>

            <button
              onClick={resetActiveObservations}
              className="inline-flex items-center p-2 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 transition"
              title="Clear observations for current accession"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </header>

        {syncStatus && (
          <div className="bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs px-4 py-2 rounded-xl">
            {syncStatus}
          </div>
        )}

        {/* Multi-Accession Selector Bar */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Accessions ({accessions.length})
            </h2>
            <button
              onClick={addAccession}
              className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Accession
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {accessions.map((acc) => {
              const isSelected = acc.id === activeAccession.id;
              return (
                <div
                  key={acc.id}
                  onClick={() => {
                    setActiveId(acc.id);
                    setActiveRep(1);
                  }}
                  className={`group flex items-center gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer transition ${
                    isSelected
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <div>
                    <div className="font-semibold">{acc.accessionNumber || "Untitled"}</div>
                    {acc.accessionName && (
                      <div className={isSelected ? "text-slate-300" : "text-slate-500"}>
                        {acc.accessionName}
                      </div>
                    )}
                  </div>
                  {accessions.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteAccession(acc.id);
                      }}
                      className={`p-1 rounded-md opacity-60 hover:opacity-100 ${
                        isSelected ? "hover:bg-slate-700" : "hover:bg-slate-200"
                      }`}
                      title="Delete accession"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Passport & Trial Design Panel */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Passport, Site &amp; Experimental Design
            </h2>
            {role === "student" && (
              <span className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1 rounded-full">
                Tip: Leave blank for missing data, enter 0 when a trait is absent.
              </span>
            )}
            {role === "teacher" && (
              <span className="text-xs bg-blue-50 text-blue-800 border border-blue-200 px-2.5 py-1 rounded-full">
                Classroom Mode: Export “All CSV” for ANOVA / mean ± SD exercises.
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-sm">
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">1.2 Accession No.</span>
              <input
                value={activeAccession.accessionNumber}
                onChange={(e) => updateActive({ accessionNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">1.9.1 Variety Name</span>
              <input
                value={activeAccession.accessionName}
                onChange={(e) => updateActive({ accessionName: e.target.value })}
                placeholder="e.g. Paw San Hmwe"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Species Type</span>
              <select
                value={activeAccession.speciesType}
                onChange={(e) =>
                  updateActive({
                    speciesType: e.target.value as AccessionRecord["speciesType"],
                    scientificName:
                      e.target.value === "wild" ? "Oryza rufipogon" : "Oryza sativa",
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              >
                <option value="cultivated">Cultivated Rice</option>
                <option value="wild">Wild Rice (Oryza spp.)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">5.5 Plot / Block</span>
              <input
                value={activeAccession.plotNumber}
                onChange={(e) => updateActive({ plotNumber: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Replications (R)</span>
              <input
                type="number"
                min={1}
                max={20}
                value={activeAccession.replications}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(20, Number(e.target.value) || 1));
                  updateActive({ replications: val });
                  if (activeRep > val) setActiveRep(val);
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-600">Plants / Rep (P)</span>
              <input
                type="number"
                min={1}
                max={50}
                value={activeAccession.plantsPerRep}
                onChange={(e) =>
                  updateActive({
                    plantsPerRep: Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
            </label>
          </div>
        </section>

        {/* Controls: Category Tabs, Rep Selector, Annex I Filter */}
        <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {DESCRIPTOR_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium transition border ${
                  activeCategory === cat.id
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 px-3 py-2 rounded-xl cursor-pointer">
              <Filter className="w-3.5 h-3.5 text-emerald-600" />
              <input
                type="checkbox"
                checked={onlyAnnexI}
                onChange={(e) => setOnlyAnnexI(e.target.checked)}
                className="accent-emerald-600"
              />
              Annex I Key Traits Only
            </label>

            <div className="inline-flex flex-wrap items-center gap-1 bg-white border border-slate-200 p-1 rounded-xl">
              {Array.from({ length: activeAccession.replications }, (_, i) => i + 1).map((r) => (
                <button
                  key={r}
                  onClick={() => setActiveRep(r)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                    activeRep === r
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  Rep {r}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Data Entry Matrix */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-slate-100 text-slate-700 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="text-left p-3 sticky left-0 bg-slate-100 z-10 w-72">
                  Descriptor (ID &amp; Trait)
                </th>
                {plantNumbers.map((p) => {
                  const count = getPlantPhotos(activeRep, p).length;
                  return (
                    <th key={p} className="text-center p-2 min-w-[115px]">
                      <div className="flex flex-col items-center gap-1">
                        <span>
                          R{activeRep} · P{p}
                        </span>
                        <button
                          onClick={() => setPhotoModal({ rep: activeRep, plant: p })}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition ${
                            count > 0
                              ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                              : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <Camera className="w-3 h-3" />
                          {count > 0 ? `${count} photo${count > 1 ? "s" : ""}` : "Photo"}
                        </button>
                      </div>
                    </th>
                  );
                })}
                <th className="text-center p-3 bg-emerald-50 text-emerald-800 min-w-[155px]">
                  <span className="inline-flex items-center gap-1">
                    <Calculator className="w-3.5 h-3.5" />
                    Mean ± SD
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {visibleDescriptors.map((d) => {
                const repStats = getDescriptorStats(d, "rep");
                const allStats = getDescriptorStats(d, "all");
                return (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="p-3 sticky left-0 bg-white z-10 border-r border-slate-100">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                          {d.id}
                        </span>
                        {d.highlyDiscriminating && (
                          <span className="text-[10px] font-semibold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                            Annex I
                          </span>
                        )}
                      </div>
                      <div className="font-medium text-slate-900 mt-1">
                        {d.name}{" "}
                        {d.unit ? <span className="text-slate-500">[{d.unit}]</span> : null}
                      </div>
                      {(d.stage || d.recommendedSamples || d.hint) && (
                        <div className="text-xs text-slate-500 mt-0.5">
                          {[d.stage, d.recommendedSamples, d.hint].filter(Boolean).join(" • ")}
                        </div>
                      )}
                    </td>

                    {plantNumbers.map((p) => {
                      const val = getCell(activeRep, p, d.id);
                      return (
                        <td key={p} className="p-2 text-center align-middle">
                          {d.inputType === "select" && d.options ? (
                            <select
                              value={val}
                              onChange={(e) => updateCell(activeRep, p, d.id, e.target.value)}
                              className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            >
                              <option value="">—</option>
                              {d.options.map((opt) => (
                                <option key={opt.code} value={opt.code}>
                                  {opt.code}: {opt.label}
                                  {opt.irriCode ? ` (${opt.irriCode})` : ""}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type={d.inputType === "number" ? "number" : "text"}
                              step="any"
                              value={val}
                              onChange={(e) => updateCell(activeRep, p, d.id, e.target.value)}
                              placeholder={d.unit ?? ""}
                              className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs text-center focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          )}
                        </td>
                      );
                    })}

                    <td className="p-3 text-center bg-emerald-50/40 text-xs">
                      {d.inputType === "number" && repStats ? (
                        <div className="space-y-0.5">
                          <div className="font-semibold text-emerald-900">
                            R{activeRep}: {repStats.mean.toFixed(2)} ± {repStats.sd.toFixed(2)}
                          </div>
                          {allStats && activeAccession.replications > 1 && (
                            <div className="text-slate-600">
                              All (n={allStats.n}): {allStats.mean.toFixed(2)} ±{" "}
                              {allStats.sd.toFixed(2)}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>

      {/* Photo Capture Modal per Plant */}
      {photoModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Photos: {activeAccession.accessionNumber} — R{photoModal.rep} · P{photoModal.plant}
                </h3>
                <p className="text-xs text-slate-500">
                  Capture from camera or upload images directly from device
                </p>
              </div>
              <button
                onClick={() => setPhotoModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="flex flex-col items-center justify-center border-2 border-dashed border-emerald-300 bg-emerald-50/50 rounded-xl p-5 cursor-pointer hover:bg-emerald-50 transition">
              <Camera className="w-7 h-7 text-emerald-600 mb-1" />
              <span className="text-sm font-medium text-emerald-800">
                Tap to Take Photo or Upload
              </span>
              <span className="text-xs text-slate-500">Supports PNG, JPG (mobile rear camera)</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="hidden"
                onChange={(e) => handlePhotoUpload(photoModal.rep, photoModal.plant, e.target.files)}
              />
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {getPlantPhotos(photoModal.rep, photoModal.plant).map((photo) => (
                <div
                  key={photo.id}
                  className="relative group rounded-xl overflow-hidden border border-slate-200"
                >
                  <img
                    src={photo.dataUrl}
                    alt={photo.caption || "Plant photo"}
                    className="w-full h-32 object-cover"
                  />
                  <button
                    onClick={() => removePhoto(photoModal.rep, photoModal.plant, photo.id)}
                    className="absolute top-1.5 right-1.5 p-1 rounded-full bg-red-600 text-white opacity-90 hover:opacity-100"
                    title="Remove photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <div className="p-1.5 text-[10px] text-slate-600 truncate bg-white">
                    {photo.caption || "Captured"}
                  </div>
                </div>
              ))}
              {getPlantPhotos(photoModal.rep, photoModal.plant).length === 0 && (
                <p className="col-span-full text-center text-xs text-slate-400 py-4">
                  No photos attached for this plant yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
