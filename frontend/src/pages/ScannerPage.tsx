import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { createWorker } from 'tesseract.js';
import {
  Camera,
  Upload,
  ScanLine,
  Sparkles,
  CheckCircle2,
  FileText,
  RefreshCw,
  Receipt,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { Account, Category } from '../types';
import { formatCurrency } from '../utils/format';

interface ParsedReceipt {
  merchantName: string;
  amount: number | null;
  transactionDate: string;
  lineItems: Array<{ name: string; price: number }>;
  categoryId: number;
  categoryName: string;
  confidence: number;
  source: string;
  reasoning: string;
}

interface SampleSpec {
  id: string;
  label: string;
  subtitle: string;
  lines: string[];
}

const SAMPLE_RECEIPTS: SampleSpec[] = [
  {
    id: 'starbucks',
    label: 'Starbucks Receipt',
    subtitle: 'Coffee & Bakery • $14.85',
    lines: [
      'STARBUCKS COFFEE #4421',
      '1204 MARKET ST SAN FRANCISCO CA',
      `DATE ${new Date().toISOString().slice(0, 10)} 08:42 AM`,
      '------------------------------',
      'GRANDE OAT LATTE          5.95',
      'ICED MATCHA LATTE         5.45',
      'ALMOND CROISSANT          3.45',
      '------------------------------',
      'SUBTOTAL                 13.60',
      'TAX                       1.25',
      'GRAND TOTAL             $14.85',
      'VISA **** 1004',
    ],
  },
  {
    id: 'wholefoods',
    label: 'Whole Foods Receipt',
    subtitle: 'Groceries • $46.40',
    lines: [
      'WHOLE FOODS MARKET #10244',
      '399 4TH STREET SAN FRANCISCO',
      `DATE ${new Date().toISOString().slice(0, 10)} 17:15 PM`,
      '------------------------------',
      'ORGANIC AVOCADOS          6.99',
      'PASTURE EGGS 12CT         7.49',
      'WILD SALMON FILLET       18.50',
      'SOURDOUGH BOULE           6.20',
      'SPARKLING WATER 12PK      5.49',
      '------------------------------',
      'TAX                       1.73',
      'TOTAL DUE               $46.40',
      'AMEX **** 1004',
    ],
  },
  {
    id: 'shell',
    label: 'Shell Fuel Receipt',
    subtitle: 'Transportation & Fuel • $52.30',
    lines: [
      'SHELL OIL #574420192',
      '850 VAN NESS AVE',
      `DATE ${new Date().toISOString().slice(0, 10)} 19:04 PM`,
      '------------------------------',
      'PUMP 04 V-POWER FUEL     52.30',
      '11.42 GAL @ 4.580/GAL',
      '------------------------------',
      'TOTAL                   $52.30',
      'DEBIT CARD **** 4821',
    ],
  },
];

function renderReceiptImage(lines: string[]): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    const width = 560;
    const height = Math.max(380, 90 + lines.length * 32);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return reject(new Error('Canvas unavailable'));

    // Crisp thermal paper background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Subtle receipt border
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, width - 24, height - 24);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px "Courier New", Courier, monospace';

    lines.forEach((line, idx) => {
      if (idx > 0) {
        ctx.font = '18px "Courier New", Courier, monospace';
      }
      ctx.fillText(line, 36, 62 + idx * 30);
    });

    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('Failed to create receipt image'));
      resolve(blob);
    }, 'image/png');
  });
}

export const ScannerPage: React.FC = () => {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [mode, setMode] = useState<'upload' | 'camera' | 'samples'>('upload');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [ocrStatus, setOcrStatus] = useState<string>('');
  const [ocrProgress, setOcrProgress] = useState<number>(0);
  const [scanning, setScanning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  // Extracted & Editable form state
  const [rawOcrText, setRawOcrText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [parsed, setParsed] = useState<ParsedReceipt | null>(null);
  const [accountId, setAccountId] = useState('');
  const [merchantName, setMerchantName] = useState('');
  const [amount, setAmount] = useState('');
  const [transactionDate, setTransactionDate] = useState(new Date().toISOString().slice(0, 10));
  const [categoryId, setCategoryId] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [savedHistory, setSavedHistory] = useState<
    Array<{ merchantName: string; amount: number; categoryName: string; date: string }>
  >([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [accRes, catRes] = await Promise.all([
          apiRequest<{ accounts: Account[] }>('/accounts'),
          apiRequest<{ categories: Category[] }>('/categories'),
        ]);
        setAccounts(accRes.accounts);
        setCategories(catRes.categories.filter((c) => c.category_type === 'expense'));
        if (accRes.accounts.length > 0) {
          const defaultAcc = accRes.accounts.find((a) => a.type_code === 'credit_card') || accRes.accounts[0];
          setAccountId(defaultAcc.account_id);
        }
      } catch {
        // Handled on save
      }
    })();

    return () => {
      stopCamera();
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraError('');
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API is unavailable in this browser. Please upload a photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch (err: any) {
      setCameraError(err?.message || 'Camera permission denied or no camera detected. You can still upload a receipt photo.');
    }
  };

  const handleModeSwitch = (nextMode: 'upload' | 'camera' | 'samples') => {
    if (nextMode !== 'camera') {
      stopCamera();
    }
    setMode(nextMode);
    if (nextMode === 'camera') {
      startCamera();
    }
  };

  const sendTextToParser = async (text: string) => {
    setOcrStatus('Running FinTrack AI receipt parser...');
    const res = await apiRequest<ParsedReceipt>('/ai/parse-receipt', {
      method: 'POST',
      body: JSON.stringify({ rawText: text }),
    });
    setParsed(res);
    setMerchantName(res.merchantName);
    setAmount(res.amount !== null ? String(res.amount) : '');
    setTransactionDate(res.transactionDate);
    setCategoryId(String(res.categoryId));
    if (res.lineItems.length > 0) {
      setNotes(`Scanned items: ${res.lineItems.map((i) => `${i.name} ($${i.price.toFixed(2)})`).join(', ')}`);
    } else {
      setNotes('Scanned via FinTrack Smart Receipt Scanner');
    }
  };

  const runOcrPipeline = async (imageSource: File | Blob) => {
    setError('');
    setToast('');
    setScanning(true);
    setOcrProgress(5);
    setOcrStatus('Initializing OCR engine...');

    const url = URL.createObjectURL(imageSource);
    setPreviewUrl(url);

    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      worker = await createWorker('eng', 1, {
        logger: (m) => {
          if (m.status) {
            const label =
              m.status === 'recognizing text'
                ? 'Reading receipt text...'
                : m.status === 'loading language traineddata'
                  ? 'Loading OCR dictionary...'
                  : m.status;
            setOcrStatus(label);
          }
          if (typeof m.progress === 'number') {
            setOcrProgress(Math.max(8, Math.round(m.progress * 90)));
          }
        },
      });

      const {
        data: { text },
      } = await worker.recognize(imageSource);

      const cleanedText = (text || '').trim();
      setRawOcrText(cleanedText);

      if (cleanedText.length < 4) {
        throw new Error('Could not detect readable text on that image. Try a clearer, well-lit photo or edit Raw Text below.');
      }

      setOcrProgress(95);
      await sendTextToParser(cleanedText);
      setOcrProgress(100);
      setOcrStatus('Scan complete');
    } catch (err: any) {
      setError(err instanceof ApiError ? err.message : err?.message || 'Receipt scan failed');
    } finally {
      if (worker) {
        await worker.terminate().catch(() => {});
      }
      setScanning(false);
    }
  };

  const handleFileSelected = (file: File | undefined) => {
    if (!file) return;
    runOcrPipeline(file);
  };

  const handleCaptureFrame = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (blob) {
        stopCamera();
        runOcrPipeline(blob);
      }
    }, 'image/png');
  };

  const handleSampleClick = async (spec: SampleSpec) => {
    try {
      const blob = await renderReceiptImage(spec.lines);
      await runOcrPipeline(blob);
    } catch (err: any) {
      setError(err?.message || 'Failed to generate sample receipt');
    }
  };

  const handleReparseRaw = async () => {
    if (!rawOcrText.trim()) return;
    setError('');
    setScanning(true);
    try {
      await sendTextToParser(rawOcrText);
    } catch (err: any) {
      setError(err?.message || 'Re-parse failed');
    } finally {
      setScanning(false);
    }
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const numericCatId = categoryId ? Number(categoryId) : null;
      await apiRequest('/transactions', {
        method: 'POST',
        body: JSON.stringify({
          accountId,
          categoryId: numericCatId,
          transactionType: 'expense',
          amount: Number(amount),
          transactionDate,
          merchantName: merchantName.trim(),
          rawDescription: rawOcrText.split('\n')[0] || merchantName.trim(),
          notes,
          status: 'posted',
          autoCategorize: true,
        }),
      });

      // If user corrected AI-suggested category, feed back into AI learning rules
      if (parsed && numericCatId && numericCatId !== parsed.categoryId) {
        await apiRequest('/ai/feedback', {
          method: 'POST',
          body: JSON.stringify({
            rawDescription: merchantName.trim(),
            correctedCategoryId: numericCatId,
          }),
        }).catch(() => {});
      }

      const savedCatName =
        categories.find((c) => String(c.category_id) === categoryId)?.category_name || parsed?.categoryName || 'Expense';

      setSavedHistory((prev) => [
        { merchantName: merchantName.trim(), amount: Number(amount), categoryName: savedCatName, date: transactionDate },
        ...prev,
      ]);
      setToast(`Saved "${merchantName}" (${formatCurrency(amount)}) to Transactions & synced account balance!`);
    } catch (err: any) {
      setError(err instanceof ApiError ? err.message : 'Could not save transaction');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Smart Receipt Scanner</h1>
          <p className="text-sm text-slate-500">
            Snap or upload any receipt — on-device OCR extracts totals &amp; line items while FinTrack AI auto-categorizes
          </p>
        </div>
        <Link
          to="/transactions"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
        >
          View Ledger <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Capture Studio */}
        <div className="ft-card p-6 lg:col-span-6">
          <div className="mb-4 flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => handleModeSwitch('upload')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                mode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Photo
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('camera')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                mode === 'camera' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              Live Camera
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('samples')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                mode === 'samples' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              Try Sample
            </button>
          </div>

          {mode === 'upload' && (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileSelected(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center transition hover:border-emerald-500 hover:bg-emerald-50/30"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => handleFileSelected(e.target.files?.[0])}
              />
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-indigo-600 text-white shadow-md">
                <ScanLine className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-bold text-slate-900">Drop a receipt image or tap to take a photo</p>
              <p className="mt-1 text-xs text-slate-500">
                Supports PNG, JPG, WEBP &bull; Mobile browsers open your rear camera directly
              </p>
            </div>
          )}

          {mode === 'camera' && (
            <div className="space-y-3">
              {cameraError ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-800">
                  <p className="font-bold">Camera Unavailable</p>
                  <p className="mt-1">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('upload')}
                    className="mt-3 rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white"
                  >
                    Switch to Photo Upload
                  </button>
                </div>
              ) : (
                <div className="relative overflow-hidden rounded-2xl bg-[#070D19]">
                  <video ref={videoRef} autoPlay playsInline muted className="h-64 w-full object-cover" />
                  {/* Scan reticle overlay */}
                  <div className="pointer-events-none absolute inset-5 rounded-xl border-2 border-emerald-400/60">
                    <div className="absolute inset-x-0 top-1/2 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent opacity-80" />
                  </div>
                  <div className="flex items-center justify-between bg-slate-950/90 px-4 py-3">
                    <span className="text-xs text-slate-300">
                      {cameraActive ? 'Align receipt inside frame' : 'Starting camera...'}
                    </span>
                    <button
                      type="button"
                      disabled={!cameraActive || scanning}
                      onClick={handleCaptureFrame}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Capture &amp; Scan
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {mode === 'samples' && (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-500">
                Click any realistic sample receipt below to test the full OCR + AI extraction pipeline instantly:
              </p>
              <div className="grid grid-cols-1 gap-2.5">
                {SAMPLE_RECEIPTS.map((spec) => (
                  <button
                    key={spec.id}
                    type="button"
                    disabled={scanning}
                    onClick={() => handleSampleClick(spec)}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/50 disabled:opacity-50"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900">{spec.label}</p>
                      <p className="text-[11px] text-slate-500">{spec.subtitle}</p>
                    </div>
                    <span className="rounded-lg bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white">
                      Scan Now
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* OCR Progress Bar */}
          {scanning && (
            <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-indigo-900">
                <span className="flex items-center gap-2">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  {ocrStatus}
                </span>
                <span className="font-mono-num">{ocrProgress}%</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-indigo-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-indigo-600 transition-all duration-200"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Image Preview */}
          {previewUrl && (
            <div className="mt-4">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">Scanned Document Preview</p>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <img src={previewUrl} alt="Scanned receipt" className="mx-auto max-h-64 object-contain p-2" />
              </div>
            </div>
          )}
        </div>

        {/* Right Review & Save Panel */}
        <div className="space-y-6 lg:col-span-6">
          <div className="ft-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900">Extracted Transaction Details</h2>
                  <p className="text-xs text-slate-500">Review AI-extracted fields before saving to your ledger</p>
                </div>
              </div>
              {parsed && (
                <span className="font-mono-num rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 ring-1 ring-indigo-200">
                  {Math.round(parsed.confidence * 100)}% AI
                </span>
              )}
            </div>

            {parsed && (
              <div className="mb-4 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-2.5 text-xs text-emerald-900">
                <span className="font-bold">AI Classification:</span> {parsed.categoryName} &mdash; {parsed.reasoning}
              </div>
            )}

            <form onSubmit={handleSaveTransaction} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Account</label>
                  <select
                    required
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  >
                    {accounts.map((a) => (
                      <option key={a.account_id} value={a.account_id}>
                        {a.account_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Category</label>
                  <select
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  >
                    <option value="">Select category...</option>
                    {categories.map((c) => (
                      <option key={c.category_id} value={c.category_id}>
                        {c.category_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Merchant Name</label>
                <input
                  type="text"
                  required
                  value={merchantName}
                  onChange={(e) => setMerchantName(e.target.value)}
                  placeholder="Scan a receipt or enter merchant"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Total Amount ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="font-mono-num mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Date</label>
                  <input
                    type="date"
                    required
                    value={transactionDate}
                    onChange={(e) => setTransactionDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Itemized Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Line items detected by OCR will appear here"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-indigo-600"
                />
              </div>

              <button
                type="submit"
                disabled={saving || !accountId || !merchantName || !amount}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B1426] to-[#162747] px-4 py-2.5 text-sm font-semibold text-white shadow-md transition hover:brightness-110 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                {saving ? 'Saving to PostgreSQL...' : 'Save to Transactions'}
              </button>
            </form>

            {/* Raw OCR Text Accordion */}
            {rawOcrText && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShowRawText((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5" />
                    Raw OCR Text ({rawOcrText.split('\n').length} lines)
                  </span>
                  {showRawText ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                {showRawText && (
                  <div className="mt-2 space-y-2">
                    <textarea
                      rows={5}
                      value={rawOcrText}
                      onChange={(e) => setRawOcrText(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={handleReparseRaw}
                      className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Re-parse Edited Text
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Session Saved Scans */}
          {savedHistory.length > 0 && (
            <div className="ft-card p-5">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                Saved in This Session ({savedHistory.length})
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {savedHistory.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between py-2">
                    <div>
                      <p className="font-bold text-slate-900">{item.merchantName}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.categoryName} &bull; {item.date}
                      </p>
                    </div>
                    <span className="font-mono-num font-bold text-slate-900">-{formatCurrency(item.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
