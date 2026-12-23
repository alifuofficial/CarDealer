"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  History,
  Layout,
  Loader2,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  Sparkles,
  Square,
  User,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  refreshNotifyData,
  sendMarketingSmsBatch,
} from "@/lib/actions/marketing";

const BATCH_SIZE = 25;
const PAGE_SIZE = 60;

type NotifyCustomer = {
  id: string;
  name: string;
  phone: string;
  type: string;
};

type SmsLogItem = {
  id: string;
  to: string;
  message: string;
  status: string;
  providerResponse: string | null;
  createdAt: Date | string;
};

type SmsTemplateItem = {
  id: string;
  name: string;
  content: string;
  isActive: boolean;
};

type SmsStats = {
  success: number;
  error: number;
};

type CampaignProgress = {
  status: "running" | "completed" | "cancelled" | "error";
  total: number;
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
  currentBatch: number;
  totalBatches: number;
  failedIds: string[];
  lastError?: string;
};

function hasUnicodeChars(text: string): boolean {
  // Any char outside basic printable ASCII / GSM-like range triggers UCS-2 encoding
  return /[^\x00-\x7F]/.test(text);
}

function getSmsMetrics(text: string) {
  const length = text.length;
  const unicode = hasUnicodeChars(text);
  const singleLimit = unicode ? 70 : 160;
  const multiLimit = unicode ? 67 : 153;
  const segments =
    length === 0 ? 0 : length <= singleLimit ? 1 : Math.ceil(length / multiLimit);

  return { length, unicode, singleLimit, multiLimit, segments };
}

function previewMessage(template: string, sampleName: string) {
  return template
    .replace(/\[CustomerName\]/gi, sampleName)
    .replace(/\[Year\]/gi, new Date().getFullYear().toString());
}

export function NotifyClient({
  customers,
  initialLogs,
  templates,
  initialStats,
  isSmsConfigured,
}: {
  customers: NotifyCustomer[];
  initialLogs: SmsLogItem[];
  templates: SmsTemplateItem[];
  initialStats: SmsStats;
  isSmsConfigured: boolean;
}) {
  const [selectedSet, setSelectedSet] = useState<Set<string>>(() => new Set());
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "INDIVIDUAL" | "BUSINESS">("ALL");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [logs, setLogs] = useState<SmsLogItem[]>(initialLogs);
  const [stats, setStats] = useState<SmsStats>(initialStats);
  const [logFilter, setLogFilter] = useState<"ALL" | "success" | "error">("ALL");
  const [isRefreshingLogs, setIsRefreshingLogs] = useState(false);

  const [isSending, setIsSending] = useState(false);
  const [progress, setProgress] = useState<CampaignProgress | null>(null);
  const cancelRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const marketingTemplates = useMemo(() => {
    const marketing = templates.filter((t) => t.name.startsWith("MARKETING"));
    return marketing.length > 0 ? marketing : templates.filter((t) => t.isActive);
  }, [templates]);

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (typeFilter !== "ALL" && c.type !== typeFilter) return false;
      if (!query) return true;
      return (
        c.name.toLowerCase().includes(query) ||
        (c.phone || "").toLowerCase().includes(query)
      );
    });
  }, [customers, search, typeFilter]);

  const visibleCustomers = useMemo(
    () => filteredCustomers.slice(0, visibleCount),
    [filteredCustomers, visibleCount]
  );

  const filteredLogs = useMemo(() => {
    if (logFilter === "ALL") return logs;
    return logs.filter((l) => l.status === logFilter);
  }, [logs, logFilter]);

  const allFilteredSelected = useMemo(() => {
    if (filteredCustomers.length === 0) return false;
    return filteredCustomers.every((c) => selectedSet.has(c.id));
  }, [filteredCustomers, selectedSet]);

  const selectedCount = selectedSet.size;
  const totalBatchesPreview = selectedCount > 0 ? Math.ceil(selectedCount / BATCH_SIZE) : 0;

  const sampleCustomerName = useMemo(() => {
    for (const c of customers) {
      if (selectedSet.has(c.id)) {
        return c.name.split(" - ")[0] || "Customer";
      }
    }
    return "Abdi";
  }, [customers, selectedSet]);

  const metrics = useMemo(() => getSmsMetrics(message), [message]);
  const estimatedSegmentsTotal = selectedCount * (metrics.segments || 0);

  const toggleSelect = (id: string) => {
    if (isSending) return;
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAllMatching = () => {
    if (isSending) return;
    setSelectedSet((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const c of filteredCustomers) {
          next.delete(c.id);
        }
      } else {
        for (const c of filteredCustomers) {
          next.add(c.id);
        }
      }
      return next;
    });
  };

  const clearSelection = () => {
    if (isSending) return;
    setSelectedSet(new Set());
  };

  const insertVariable = (variable: string) => {
    const el = textareaRef.current;
    if (!el) {
      setMessage((prev) => `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${variable}`);
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const next = message.slice(0, start) + variable + message.slice(end);
    setMessage(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + variable.length, start + variable.length);
    }, 0);
  };

  const handleRefreshLogs = async () => {
    setIsRefreshingLogs(true);
    try {
      const fresh = await refreshNotifyData();
      setLogs(fresh.logs);
      setStats(fresh.stats);
    } catch {
      toast.error("Failed to refresh delivery logs");
    } finally {
      setIsRefreshingLogs(false);
    }
  };

  const runCampaign = async (targetIds: string[]) => {
    const trimmed = message.trim();
    if (targetIds.length === 0 || !trimmed) {
      toast.error("Please select recipients and enter a message");
      return;
    }

    if (!isSmsConfigured) {
      toast.error("SMS gateway is disabled or missing an API key.");
      return;
    }

    const total = targetIds.length;
    const totalBatches = Math.ceil(total / BATCH_SIZE);

    cancelRef.current = false;
    setIsSending(true);
    setProgress({
      status: "running",
      total,
      processed: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      currentBatch: 0,
      totalBatches,
      failedIds: [],
    });

    let processed = 0;
    let sent = 0;
    let failed = 0;
    let skipped = 0;
    const failedIds: string[] = [];
    let lastError: string | undefined;
    let aborted = false;

    try {
      for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
        if (cancelRef.current) {
          aborted = true;
          break;
        }

        const chunk = targetIds.slice(batchIdx * BATCH_SIZE, (batchIdx + 1) * BATCH_SIZE);

        setProgress({
          status: "running",
          total,
          processed,
          sent,
          failed,
          skipped,
          currentBatch: batchIdx + 1,
          totalBatches,
          failedIds: [...failedIds],
          lastError,
        });

        try {
          const res = await sendMarketingSmsBatch(chunk, trimmed);

          if ("error" in res) {
            lastError = res.error;
            setProgress({
              status: "error",
              total,
              processed,
              sent,
              failed,
              skipped,
              currentBatch: batchIdx + 1,
              totalBatches,
              failedIds: [...failedIds],
              lastError,
            });
            toast.error(res.error);
            aborted = true;
            break;
          }

          processed += chunk.length;
          sent += res.sent;
          failed += res.failed;
          skipped += res.skipped;
          failedIds.push(...res.failedIds);
          if (res.sampleError) {
            lastError = res.sampleError;
          }
        } catch (err: any) {
          processed += chunk.length;
          failed += chunk.length;
          failedIds.push(...chunk);
          lastError = err?.message || "Network or server timeout during batch";
        }

        setProgress({
          status: "running",
          total,
          processed,
          sent,
          failed,
          skipped,
          currentBatch: batchIdx + 1,
          totalBatches,
          failedIds: [...failedIds],
          lastError,
        });
      }

      if (cancelRef.current && aborted) {
        setProgress({
          status: "cancelled",
          total,
          processed,
          sent,
          failed,
          skipped,
          currentBatch: Math.ceil(processed / BATCH_SIZE),
          totalBatches,
          failedIds,
          lastError,
        });
        toast.info(
          `Campaign stopped: ${sent.toLocaleString()} sent, ${failed.toLocaleString()} failed, ${(
            total - processed
          ).toLocaleString()} remaining.`
        );
      } else if (!aborted) {
        setProgress({
          status: failed > 0 && sent === 0 ? "error" : "completed",
          total,
          processed,
          sent,
          failed,
          skipped,
          currentBatch: totalBatches,
          totalBatches,
          failedIds,
          lastError,
        });

        if (failed === 0 && skipped === 0) {
          toast.success(`Successfully sent ${sent.toLocaleString()} SMS messages!`);
        } else {
          toast.warning(
            `Campaign finished: ${sent.toLocaleString()} sent, ${failed.toLocaleString()} failed${
              skipped > 0 ? `, ${skipped.toLocaleString()} skipped` : ""
            }.`
          );
        }

        if (failedIds.length > 0) {
          setSelectedSet(new Set(failedIds));
        }
      }
    } finally {
      setIsSending(false);
      try {
        const fresh = await refreshNotifyData();
        setLogs(fresh.logs);
        setStats(fresh.stats);
      } catch {
        // Ignore refresh errors; user can click Refresh Logs manually
      }
    }
  };

  const handleSend = () => {
    void runCampaign(Array.from(selectedSet));
  };

  const handleRetryFailed = () => {
    if (!progress || progress.failedIds.length === 0) return;
    void runCampaign(progress.failedIds);
  };

  const handleCancel = () => {
    cancelRef.current = true;
    toast.info("Stopping after current batch finishes...");
  };

  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.processed / progress.total) * 100))
      : 0;

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">
            SMS Campaigns
          </h1>
          <p className="text-sm font-medium text-slate-500">
            Reliable batched delivery for 10 to 10,000+ customers via SMSEthiopia.
          </p>
        </div>

        {isSmsConfigured ? (
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Gateway Active
          </div>
        ) : (
          <Link
            href="/settings"
            className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition-colors"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            SMS Disabled — Configure in Settings
            <Settings className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
              Total Audience
            </span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 tabular-nums">
            {customers.length.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-widest text-blue-600/80">
              Selected
            </span>
            <Send className="h-4 w-4 text-blue-600" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-blue-700 tabular-nums">
            {selectedCount.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600/80">
              Total Delivered
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 tabular-nums">
            {stats.success.toLocaleString()}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-100 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-widest text-rose-600/80">
              Total Failed
            </span>
            <AlertCircle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 tabular-nums">
            {stats.error.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Warning banner when gateway is off */}
      {!isSmsConfigured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-amber-900">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider">
                SMS Gateway Not Configured
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Enable SMS notifications and enter your SMSEthiopia API key before launching a campaign.
              </p>
            </div>
          </div>
          <Link
            href="/settings"
            className="inline-flex h-9 w-fit items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white hover:bg-amber-700 shrink-0"
          >
            Open Settings
          </Link>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left: Composer + Audience + Campaign Runner */}
        <div className="lg:col-span-2 space-y-5">
          {/* 1. Message Composer */}
          <div className="rounded-3xl border bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-900">
                <MessageSquare className="h-4 w-4 text-blue-600" />
                <h2 className="text-xs font-black uppercase tracking-widest">
                  1. Message Composer
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {metrics.unicode && (
                  <Badge
                    variant="outline"
                    className="border-amber-200 bg-amber-50 text-amber-700 text-[10px] font-bold"
                  >
                    Unicode (70/SMS)
                  </Badge>
                )}
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[10px] font-bold tabular-nums",
                    metrics.segments > 1
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : "bg-slate-100 text-slate-600"
                  )}
                >
                  {metrics.length} chars · {metrics.segments || 1}{" "}
                  {metrics.segments > 1 ? "segments" : "segment"}
                </span>
                {selectedCount > 0 && message.trim().length > 0 && (
                  <span className="rounded-md bg-blue-50 border border-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700 tabular-nums">
                    ~{estimatedSegmentsTotal.toLocaleString()} SMS total
                  </span>
                )}
              </div>
            </div>

            <textarea
              ref={textareaRef}
              placeholder="Write your SMS campaign message... Use [CustomerName] to personalize each message."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={isSending}
              className="w-full min-h-[140px] rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-base sm:text-sm font-medium text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all resize-y placeholder:text-slate-400"
            />

            {/* Variables & Templates */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">
                Variables:
              </span>
              {["[CustomerName]", "[Year]"].map((token) => (
                <button
                  key={token}
                  type="button"
                  disabled={isSending}
                  onClick={() => insertVariable(token)}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-mono font-bold text-blue-700 hover:bg-blue-100 transition-colors"
                >
                  + {token}
                </button>
              ))}

              {marketingTemplates.length > 0 && (
                <>
                  <span className="hidden sm:inline text-slate-200 mx-1">|</span>
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Templates:
                  </span>
                  {marketingTemplates.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      disabled={isSending}
                      onClick={() => setMessage(template.content)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-blue-200 hover:bg-blue-50/50 hover:text-blue-600 transition-colors"
                    >
                      <Sparkles className="h-3 w-3" />
                      {template.name
                        .replace(/^MARKETING_/, "")
                        .replace(/_/g, " ")
                        .toLowerCase()}
                    </button>
                  ))}
                </>
              )}
            </div>

            {/* Live Preview */}
            {message.trim().length > 0 && (
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1">
                  Live Preview (for {sampleCustomerName})
                </p>
                <p className="text-xs font-medium text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {previewMessage(message.trim(), sampleCustomerName)}
                </p>
              </div>
            )}
          </div>

          {/* 2. Audience Selector */}
          <div className="rounded-3xl border bg-white shadow-sm flex flex-col overflow-hidden">
            <div className="p-4 sm:p-5 border-b space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-slate-900">
                  <Users className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-xs font-black uppercase tracking-widest">
                    2. Audience ({selectedCount.toLocaleString()} selected)
                  </h2>
                </div>

                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border">
                  {(["ALL", "INDIVIDUAL", "BUSINESS"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={isSending}
                      onClick={() => {
                        setTypeFilter(t);
                        setVisibleCount(PAGE_SIZE);
                      }}
                      className={cn(
                        "px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all",
                        typeFilter === t
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      )}
                    >
                      {t === "ALL" ? "All" : t === "INDIVIDUAL" ? "Individual" : "Business"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-3 sm:top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    placeholder="Search by customer name or phone..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setVisibleCount(PAGE_SIZE);
                    }}
                    className="h-10 sm:h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 text-base sm:text-xs font-medium focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                      aria-label="Clear search"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isSending || filteredCustomers.length === 0}
                    onClick={toggleSelectAllMatching}
                    className="h-9 flex-1 sm:flex-initial text-[10px] font-black uppercase tracking-wider"
                  >
                    {allFilteredSelected
                      ? `Deselect (${filteredCustomers.length.toLocaleString()})`
                      : `Select All (${filteredCustomers.length.toLocaleString()})`}
                  </Button>
                  {selectedCount > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isSending}
                      onClick={clearSelection}
                      className="h-9 px-2.5 text-[10px] font-bold uppercase text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Paginated Audience Grid (fast even with 5,000+ customers) */}
            <div className="max-h-[380px] overflow-y-auto p-4">
              {filteredCustomers.length === 0 ? (
                <div className="py-10 text-center text-xs font-medium text-slate-400">
                  No customers match your filter.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {visibleCustomers.map((customer) => {
                      const isSelected = selectedSet.has(customer.id);
                      const displayName = customer.name.split(" - ")[0];
                      return (
                        <button
                          key={customer.id}
                          type="button"
                          disabled={isSending}
                          onClick={() => toggleSelect(customer.id)}
                          className={cn(
                            "p-3 rounded-2xl border text-left transition-all flex items-center justify-between gap-2",
                            isSelected
                              ? "bg-blue-50 border-blue-300 ring-1 ring-blue-100"
                              : "bg-white border-slate-100 hover:border-slate-200 hover:bg-slate-50/50"
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={cn(
                                "h-8 w-8 shrink-0 rounded-xl flex items-center justify-center font-bold text-xs",
                                isSelected
                                  ? "bg-blue-600 text-white"
                                  : "bg-slate-100 text-slate-500"
                              )}
                            >
                              {customer.type === "BUSINESS" ? (
                                <Building2 className="h-3.5 w-3.5" />
                              ) : (
                                <User className="h-3.5 w-3.5" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {displayName}
                              </p>
                              <p className="text-[10px] font-mono font-medium text-slate-400 truncate">
                                +{customer.phone}
                              </p>
                            </div>
                          </div>
                          {isSelected && (
                            <span className="h-5 w-5 shrink-0 bg-blue-600 rounded-full flex items-center justify-center">
                              <Check className="h-3 w-3 text-white" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {filteredCustomers.length > visibleCount && (
                    <div className="pt-4 text-center">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                        className="h-9 gap-1.5 text-xs font-bold"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                        Show {Math.min(PAGE_SIZE, filteredCustomers.length - visibleCount)} More (
                        {(filteredCustomers.length - visibleCount).toLocaleString()} hidden)
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 3. Campaign Runner & Live Progress */}
            <div className="p-4 sm:p-5 border-t bg-slate-50/70 space-y-4">
              {progress && (
                <div className="rounded-2xl border bg-white p-4 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {progress.status === "running" && (
                        <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                      )}
                      {progress.status === "completed" && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      )}
                      {(progress.status === "error" || progress.status === "cancelled") && (
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                      )}
                      <span className="text-xs font-black uppercase tracking-wider text-slate-900">
                        {progress.status === "running"
                          ? `Sending batch ${progress.currentBatch} of ${progress.totalBatches}...`
                          : progress.status === "completed"
                          ? "Campaign Completed"
                          : progress.status === "cancelled"
                          ? "Campaign Stopped"
                          : "Campaign Stopped With Errors"}
                      </span>
                    </div>
                    <span className="text-xs font-black text-slate-700 tabular-nums">
                      {progress.processed.toLocaleString()} / {progress.total.toLocaleString()} (
                      {progressPct}%)
                    </span>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-300",
                        progress.status === "error"
                          ? "bg-rose-500"
                          : progress.failed > 0
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                      )}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-emerald-600">
                        Sent: {progress.sent.toLocaleString()}
                      </span>
                      <span className="text-rose-600">
                        Failed: {progress.failed.toLocaleString()}
                      </span>
                      {progress.skipped > 0 && (
                        <span className="text-slate-500">
                          Skipped: {progress.skipped.toLocaleString()}
                        </span>
                      )}
                    </div>

                    {!isSending && progress.failedIds.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleRetryFailed}
                        className="h-7 gap-1.5 border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-[10px] font-black uppercase"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Retry {progress.failedIds.length.toLocaleString()} Failed
                      </Button>
                    )}
                  </div>

                  {progress.lastError && (
                    <p className="rounded-lg bg-rose-50 border border-rose-100 px-3 py-1.5 text-[11px] font-medium text-rose-700 break-words">
                      Last error: {progress.lastError}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <Button
                  type="button"
                  disabled={
                    isSending ||
                    selectedCount === 0 ||
                    !message.trim() ||
                    !isSmsConfigured
                  }
                  onClick={handleSend}
                  className="h-12 flex-1 bg-slate-900 hover:bg-blue-600 text-xs font-black uppercase tracking-widest text-white shadow-md transition-all"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Sending in batches...
                    </>
                  ) : (
                    <>
                      <Send className="mr-2 h-4 w-4" />
                      Send to {selectedCount.toLocaleString()} Customers
                      {totalBatchesPreview > 1 ? ` (${totalBatchesPreview} batches)` : ""}
                    </>
                  )}
                </Button>

                {isSending && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={handleCancel}
                    className="h-12 sm:w-32 gap-1.5 text-xs font-black uppercase tracking-wider"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop
                  </Button>
                )}
              </div>
              <p className="text-[10px] font-medium text-slate-400 text-center">
                Messages are sent in safe batches of {BATCH_SIZE} to prevent timeouts and SQLite limits on 1,000+ campaigns. Keep this tab open until finished.
              </p>
            </div>
          </div>
        </div>

        {/* Right: Delivery Logs */}
        <div className="lg:col-span-1">
          <div className="rounded-3xl border bg-white shadow-sm overflow-hidden flex flex-col lg:sticky lg:top-20 max-h-[760px]">
            <div className="p-4 sm:p-5 border-b bg-slate-50/50 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-slate-900">
                    <History className="h-4 w-4 text-slate-500" />
                    <h2 className="text-xs font-black uppercase tracking-widest">
                      Delivery Logs
                    </h2>
                  </div>
                  <p className="text-[10px] font-medium text-slate-400 mt-0.5">
                    Latest 100 gateway records
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isRefreshingLogs}
                  onClick={handleRefreshLogs}
                  className="h-8 w-8 p-0"
                  title="Refresh logs"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", isRefreshingLogs && "animate-spin")} />
                </Button>
              </div>

              <div className="flex items-center gap-1 bg-white p-1 rounded-xl border w-fit">
                {(["ALL", "success", "error"] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setLogFilter(status)}
                    className={cn(
                      "px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all",
                      logFilter === status
                        ? status === "error"
                          ? "bg-rose-600 text-white"
                          : status === "success"
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-900 text-white"
                        : "text-slate-500 hover:text-slate-800"
                    )}
                  >
                    {status === "ALL" ? "All" : status === "success" ? "Sent" : "Failed"}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
              {filteredLogs.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center text-center opacity-50">
                  <Layout className="h-9 w-9 text-slate-300 mb-2" />
                  <p className="text-[11px] font-bold uppercase text-slate-400">
                    No matching logs
                  </p>
                </div>
              ) : (
                filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className={cn(
                      "p-3.5 rounded-2xl border transition-all",
                      log.status === "error"
                        ? "border-rose-100 bg-rose-50/30"
                        : "border-slate-100 bg-white"
                    )}
                  >
                    <div className="flex justify-between items-start gap-2 mb-1.5">
                      <div>
                        <span className="text-xs font-mono font-bold text-slate-900 leading-tight block">
                          +{log.to}
                        </span>
                        <span className="text-[9px] text-slate-400 font-bold uppercase tracking-tight">
                          {format(new Date(log.createdAt), "MMM dd • HH:mm")}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider shrink-0",
                          log.status === "success"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-rose-100 text-rose-700"
                        )}
                      >
                        {log.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2 italic">
                      &ldquo;{log.message}&rdquo;
                    </p>
                    {log.status === "error" && log.providerResponse && (
                      <p className="mt-1.5 rounded bg-rose-100/70 px-2 py-1 text-[10px] font-mono text-rose-700 break-words">
                        {log.providerResponse}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
