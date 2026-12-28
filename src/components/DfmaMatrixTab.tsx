import React, { useState } from 'react';
import { Check, CheckCircle2, Circle, Pencil, Plus, Printer, Sparkles, Trash2, X } from 'lucide-react';
import { DfmaItem, EngineeringProject, MakeOrBuy } from '../types/engineering';
import { AiSectionAssistModal } from './AiSectionAssistModal';

interface Props {
  project: EngineeringProject;
  onUpdateDfmaItems: (items: DfmaItem[]) => Promise<void>;
  onPrintDfma: () => void;
}

export function DfmaMatrixTab({ project, onUpdateDfmaItems, onPrintDfma }: Props) {
  const [filter, setFilter] = useState<'ALL' | MakeOrBuy>('ALL');
  const [showAdd, setShowAdd] = useState(false);
  const [showAiAssist, setShowAiAssist] = useState(false);
  const [newItem, setNewItem] = useState<DfmaItem>({
    area: '',
    dfmNote: '',
    dfaNote: '',
    dfmaTradeOff: '',
    makeOrBuy: 'Make',
    estimatedSavingNote: '',
    status: 'Open',
  });
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draft, setDraft] = useState<DfmaItem | null>(null);

  const items = project.dfmaItems || [];
  const filtered =
    filter === 'ALL'
      ? items.map((item, idx) => ({ item, idx }))
      : items
          .map((item, idx) => ({ item, idx }))
          .filter(({ item }) => item.makeOrBuy === filter);

  const countMake = items.filter((i) => i.makeOrBuy === 'Make').length;
  const countBuy = items.filter((i) => i.makeOrBuy === 'Buy').length;
  const countHybrid = items.filter((i) => i.makeOrBuy === 'Hybrid').length;
  const countApplied = items.filter((i) => i.status === 'Applied').length;

  const toggleStatus = async (idx: number) => {
    const next = items.map((entry, i) =>
      i === idx
        ? { ...entry, status: entry.status === 'Applied' ? 'Open' : 'Applied' }
        : entry,
    ) as DfmaItem[];
    await onUpdateDfmaItems(next);
  };

  return (
    <div className="space-y-6">
      {/* Colorful Header Summary & Filter */}
      <div className="bg-white border border-violet-200/80 rounded-2xl p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
          <div className="rounded-xl px-3.5 py-2.5 bg-gradient-to-br from-violet-50 to-purple-50 border border-violet-200/70">
            <div className="text-[11px] font-medium text-violet-700">Diterapkan</div>
            <div className="text-base font-mono font-bold tabular-nums text-violet-900">
              {countApplied}/{items.length}
            </div>
          </div>
          <div className="rounded-xl px-3.5 py-2.5 bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200/70">
            <div className="text-[11px] font-medium text-blue-700">Make</div>
            <div className="text-base font-mono font-bold tabular-nums text-blue-900">
              {countMake}
            </div>
          </div>
          <div className="rounded-xl px-3.5 py-2.5 bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200/70">
            <div className="text-[11px] font-medium text-emerald-700">Buy</div>
            <div className="text-base font-mono font-bold tabular-nums text-emerald-900">
              {countBuy}
            </div>
          </div>
          <div className="rounded-xl px-3.5 py-2.5 bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200/70">
            <div className="text-[11px] font-medium text-amber-700">Hybrid</div>
            <div className="text-base font-mono font-bold tabular-nums text-amber-900">
              {countHybrid}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-violet-100/70 rounded-xl">
            {(['ALL', 'Make', 'Buy', 'Hybrid'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setFilter(opt)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  filter === opt
                    ? 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white shadow-sm'
                    : 'text-violet-800 hover:bg-white/70'
                }`}
              >
                {opt === 'ALL' ? 'Semua' : opt}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onPrintDfma}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-violet-800 bg-violet-50 border border-violet-200 rounded-xl hover:bg-violet-100 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak PDF
          </button>
          <button
            type="button"
            onClick={() => setShowAiAssist(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-xl hover:bg-indigo-100 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Bantu Isi AI
          </button>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#7C3AED] to-[#EC4899] rounded-xl hover:opacity-95 whitespace-nowrap shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah DFMA
          </button>
        </div>
      </div>

      {/* Add Form */}
      {showAdd && (
        <div className="bg-white border border-violet-200 rounded-2xl p-5 shadow-sm space-y-3 text-xs">
          <h4 className="text-sm font-bold text-violet-900">Tambah Baris DFM / DFA / DFMA</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              placeholder="Area / Sub-Assy (mis. 5.0_Conveyor)"
              value={newItem.area}
              onChange={(e) => setNewItem({ ...newItem, area: e.target.value })}
              className="px-3 py-2 border border-violet-200 rounded-lg"
            />
            <input
              placeholder="Estimasi Hemat (mis. Hemat 4 jam CNC)"
              value={newItem.estimatedSavingNote}
              onChange={(e) => setNewItem({ ...newItem, estimatedSavingNote: e.target.value })}
              className="px-3 py-2 border border-violet-200 rounded-lg"
            />
            <select
              value={newItem.makeOrBuy}
              onChange={(e) =>
                setNewItem({ ...newItem, makeOrBuy: e.target.value as MakeOrBuy })
              }
              className="px-3 py-2 bg-white border border-violet-200 rounded-lg"
            >
              <option value="Make">Make</option>
              <option value="Buy">Buy</option>
              <option value="Hybrid">Hybrid</option>
            </select>
            <textarea
              rows={2}
              placeholder="Catatan DFM (Manufacturability)..."
              value={newItem.dfmNote}
              onChange={(e) => setNewItem({ ...newItem, dfmNote: e.target.value })}
              className="px-3 py-2 border border-violet-200 rounded-lg"
            />
            <textarea
              rows={2}
              placeholder="Catatan DFA (Assemblability)..."
              value={newItem.dfaNote}
              onChange={(e) => setNewItem({ ...newItem, dfaNote: e.target.value })}
              className="px-3 py-2 border border-violet-200 rounded-lg"
            />
            <textarea
              rows={2}
              placeholder="Trade-off DFMA & Make/Buy..."
              value={newItem.dfmaTradeOff}
              onChange={(e) => setNewItem({ ...newItem, dfmaTradeOff: e.target.value })}
              className="px-3 py-2 border border-violet-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-1.5 text-slate-500"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!newItem.area.trim()) return;
                await onUpdateDfmaItems(
                  [...items, { ...newItem, status: 'Open' as const }].slice(0, 25),
                );
                setNewItem({
                  area: '',
                  dfmNote: '',
                  dfaNote: '',
                  dfmaTradeOff: '',
                  makeOrBuy: 'Make',
                  estimatedSavingNote: '',
                  status: 'Open',
                });
                setShowAdd(false);
              }}
              className="px-4 py-1.5 text-white font-semibold bg-gradient-to-r from-[#7C3AED] to-[#EC4899] rounded-lg"
            >
              Simpan Item
            </button>
          </div>
        </div>
      )}

      {/* Matrix Table */}
      <div className="bg-white border border-violet-200/80 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="bg-gradient-to-r from-violet-50 via-purple-50 to-fuchsia-50 border-b border-violet-100 text-xs font-bold text-violet-900">
                <th className="py-3 px-5 w-44">Area / Sub-Assy</th>
                <th className="py-3 px-4">DFM (Manufacturability)</th>
                <th className="py-3 px-4">DFA (Assemblability)</th>
                <th className="py-3 px-4">DFMA (Trade-off &amp; Cost)</th>
                <th className="py-3 px-4 w-24">Strategi</th>
                <th className="py-3 px-4 w-28">Status</th>
                <th className="py-3 px-5 w-24 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs leading-relaxed align-top">
              {filtered.map(({ item, idx }) => {
                const isEditing = editingIdx === idx && draft;
                return (
                  <tr key={idx} className="hover:bg-violet-50/25 transition-colors">
                    {isEditing ? (
                      <>
                        <td className="py-3 px-5 space-y-1.5">
                          <input
                            value={draft.area}
                            onChange={(e) => setDraft({ ...draft, area: e.target.value })}
                            className="w-full px-2 py-1 font-mono border border-violet-300 rounded"
                          />
                          <input
                            value={draft.estimatedSavingNote}
                            onChange={(e) =>
                              setDraft({ ...draft, estimatedSavingNote: e.target.value })
                            }
                            placeholder="Catatan hemat"
                            className="w-full px-2 py-1 border border-violet-300 rounded"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <textarea
                            rows={3}
                            value={draft.dfmNote}
                            onChange={(e) => setDraft({ ...draft, dfmNote: e.target.value })}
                            className="w-full px-2 py-1 border border-violet-300 rounded"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <textarea
                            rows={3}
                            value={draft.dfaNote}
                            onChange={(e) => setDraft({ ...draft, dfaNote: e.target.value })}
                            className="w-full px-2 py-1 border border-violet-300 rounded"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <textarea
                            rows={3}
                            value={draft.dfmaTradeOff}
                            onChange={(e) =>
                              setDraft({ ...draft, dfmaTradeOff: e.target.value })
                            }
                            className="w-full px-2 py-1 border border-violet-300 rounded"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={draft.makeOrBuy}
                            onChange={(e) =>
                              setDraft({ ...draft, makeOrBuy: e.target.value as MakeOrBuy })
                            }
                            className="w-full px-2 py-1 bg-white border border-violet-300 rounded"
                          >
                            <option value="Make">Make</option>
                            <option value="Buy">Buy</option>
                            <option value="Hybrid">Hybrid</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-slate-400">Sedang diedit</td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={async () => {
                              const next = items.map((entry, i) => (i === idx ? draft : entry));
                              await onUpdateDfmaItems(next);
                              setEditingIdx(null);
                              setDraft(null);
                            }}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded"
                            aria-label="Simpan DFMA"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingIdx(null);
                              setDraft(null);
                            }}
                            className="p-1.5 text-slate-500 hover:bg-slate-100 rounded"
                            aria-label="Batal edit DFMA"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-4 px-5">
                          <div className="font-mono font-bold text-[#0F172A]">{item.area}</div>
                          <div className="text-violet-700 font-medium mt-1">
                            {item.estimatedSavingNote}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-slate-700">{item.dfmNote}</td>
                        <td className="py-4 px-4 text-slate-700">{item.dfaNote}</td>
                        <td className="py-4 px-4 text-[#0F172A] font-medium">
                          {item.dfmaTradeOff}
                        </td>
                        <td className="py-4 px-4 font-mono font-bold">
                          <span
                            className={
                              item.makeOrBuy === 'Buy'
                                ? 'text-emerald-700'
                                : item.makeOrBuy === 'Make'
                                  ? 'text-blue-700'
                                  : 'text-amber-700'
                            }
                          >
                            {item.makeOrBuy}
                          </span>
                        </td>
                        <td className="py-4 px-4">
                          <button
                            type="button"
                            onClick={() => toggleStatus(idx)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap"
                          >
                            {item.status === 'Applied' ? (
                              <>
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                <span className="text-emerald-700">Selesai</span>
                              </>
                            ) : (
                              <>
                                <Circle className="w-4 h-4 text-slate-400" />
                                <span className="text-slate-600">Terbuka</span>
                              </>
                            )}
                          </button>
                        </td>
                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingIdx(idx);
                              setDraft({ ...item });
                            }}
                            className="p-1.5 text-indigo-500 hover:bg-indigo-50 rounded-lg"
                            aria-label="Edit DFMA"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateDfmaItems(items.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                            aria-label="Hapus DFMA"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 px-6 text-center text-xs text-slate-500">
                    Tidak ada item DFMA pada filter ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AiSectionAssistModal
        open={showAiAssist}
        onClose={() => setShowAiAssist(false)}
        section="dfma"
        project={project}
        existingSummary={items.map((i) => `${i.area} (${i.makeOrBuy}): ${i.dfmNote.slice(0, 60)}`)}
        onApplyDfma={async (newItems) => {
          await onUpdateDfmaItems([...items, ...newItems]);
        }}
      />
    </div>
  );
}
