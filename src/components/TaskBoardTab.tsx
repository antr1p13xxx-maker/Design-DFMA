import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  MessageSquare,
  Pencil,
  Plus,
  Printer,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ChecklistItem,
  EngineeringProject,
  FourMPillar,
  PriorityLevel,
  ProcessType,
  ReviewComment,
  SubAssemblyTask,
  TaskStatus,
} from '../types/engineering';
import { AiSectionAssistModal, DraftTaskItem } from './AiSectionAssistModal';

interface Props {
  project?: EngineeringProject;
  tasks: SubAssemblyTask[];
  comments: ReviewComment[];
  canDelete: (task: SubAssemblyTask) => boolean;
  canDeleteComment: (comment: ReviewComment) => boolean;
  onUpdateTask: (taskId: string, patch: Partial<SubAssemblyTask>) => Promise<void>;
  onCreateTask: (task: Omit<SubAssemblyTask, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onAddComment: (targetType: 'task', targetId: string, text: string) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onPrintTasks: () => void;
  onPrintTask: (task: SubAssemblyTask) => void;
}

const STATUSES: TaskStatus[] = ['To Do', 'In Progress', 'Gate Review', 'Released'];
const FOUR_M: FourMPillar[] = ['Man', 'Machine', 'Method', 'Material'];
const PRIORITIES: PriorityLevel[] = ['Critical', 'High', 'Medium'];
const PROCESSES: ProcessType[] = [
  'CNC Milling',
  'CNC Turning',
  'Wirecut / EDM',
  'Welding & Fab',
  'Surface Grinding',
  'Buy / Standard',
];

function pillarTextColor(p: FourMPillar): string {
  if (p === 'Man') return 'text-rose-700';
  if (p === 'Machine') return 'text-blue-700';
  if (p === 'Method') return 'text-violet-700';
  return 'text-amber-700';
}

function pillarAccentBar(p: FourMPillar): string {
  if (p === 'Man') return 'from-rose-500 to-pink-500';
  if (p === 'Machine') return 'from-blue-500 to-cyan-500';
  if (p === 'Method') return 'from-violet-500 to-purple-500';
  return 'from-amber-500 to-orange-500';
}

export function TaskBoardTab({
  project,
  tasks,
  comments,
  canDelete,
  canDeleteComment,
  onUpdateTask,
  onCreateTask,
  onDeleteTask,
  onAddComment,
  onDeleteComment,
  onPrintTasks,
  onPrintTask,
}: Props) {
  const [pillarFilter, setPillarFilter] = useState<'ALL' | FourMPillar>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaskStatus>('ALL');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showAiAssist, setShowAiAssist] = useState(false);

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskDraft, setTaskDraft] = useState<Partial<SubAssemblyTask>>({});

  const [newCheckText, setNewCheckText] = useState<Record<string, string>>({});
  const [editingCheck, setEditingCheck] = useState<{ taskId: string; idx: number; text: string } | null>(null);

  const [newTask, setNewTask] = useState({
    code: `${tasks.length + 1}.0`,
    subAssemblyName: '',
    title: '',
    description: '',
    fourMPillar: 'Method' as FourMPillar,
    priority: 'High' as PriorityLevel,
    cadTool: 'SolidWorks',
    gdtNote: '',
    picPrimary: '',
    picBackup: '',
    deadline: '',
    estProcessType: 'CNC Milling' as ProcessType,
    estMaterialIdr: 0,
    estMachiningHours: 0,
    estStandardPartIdr: 0,
    estAssemblyHours: 0,
  });

  const filtered = tasks.filter((t) => {
    if (pillarFilter !== 'ALL' && t.fourMPillar !== pillarFilter) return false;
    if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
    return true;
  });

  const selectedTask = tasks.find((t) => t.id === selectedTaskId) || null;
  const taskComments = selectedTask
    ? comments.filter((c) => c.targetType === 'task' && c.targetId === selectedTask.id)
    : [];

  const recalcPct = (list: ChecklistItem[], fallback: number) =>
    list.length > 0 ? Math.round((list.filter((i) => i.done).length / list.length) * 100) : fallback;

  const handleToggleChecklist = async (task: SubAssemblyTask, idx: number) => {
    const nextList: ChecklistItem[] = task.checklist.map((item, i) =>
      i === idx ? { ...item, done: !item.done } : item,
    );
    await onUpdateTask(task.id, {
      checklist: nextList,
      progressPct: recalcPct(nextList, task.progressPct),
    });
  };

  const handleAddChecklistItem = async (task: SubAssemblyTask) => {
    const text = (newCheckText[task.id] || '').trim();
    if (!text) return;
    const nextList = [...task.checklist, { text, done: false }].slice(0, 15);
    await onUpdateTask(task.id, {
      checklist: nextList,
      progressPct: recalcPct(nextList, task.progressPct),
    });
    setNewCheckText((prev) => ({ ...prev, [task.id]: '' }));
  };

  const handleDeleteChecklistItem = async (task: SubAssemblyTask, idx: number) => {
    const nextList = task.checklist.filter((_, i) => i !== idx);
    await onUpdateTask(task.id, {
      checklist: nextList,
      progressPct: recalcPct(nextList, 0),
    });
  };

  const handleSaveCheckEdit = async (task: SubAssemblyTask) => {
    if (!editingCheck || !editingCheck.text.trim()) return;
    const nextList = task.checklist.map((it, i) =>
      i === editingCheck.idx ? { ...it, text: editingCheck.text.trim() } : it,
    );
    await onUpdateTask(task.id, { checklist: nextList });
    setEditingCheck(null);
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask || !commentInput.trim()) return;
    await onAddComment('task', selectedTask.id, commentInput.trim());
    setCommentInput('');
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.subAssemblyName.trim() || !newTask.title.trim()) return;
    await onCreateTask({
      code: newTask.code.trim() || `${tasks.length + 1}.0`,
      subAssemblyName: newTask.subAssemblyName.trim(),
      title: newTask.title.trim(),
      description: newTask.description.trim(),
      fourMPillar: newTask.fourMPillar,
      priority: newTask.priority,
      cadTool: newTask.cadTool.trim() || 'SolidWorks',
      gdtNote: newTask.gdtNote.trim() || '[ASSUMPTION / PERLU KONFIRMASI]',
      picPrimary: newTask.picPrimary.trim(),
      picBackup: newTask.picBackup.trim(),
      deadline: newTask.deadline,
      status: 'To Do',
      progressPct: 0,
      checklist: [
        { text: '3D Concept & Footprint Check', done: false },
        { text: '2D Drawing + GD&T + BOM Release', done: false },
      ],
      estMaterialIdr: Number(newTask.estMaterialIdr) || 0,
      estMachiningHours: Number(newTask.estMachiningHours) || 0,
      estProcessType: newTask.estProcessType,
      estStandardPartIdr: Number(newTask.estStandardPartIdr) || 0,
      estAssemblyHours: Number(newTask.estAssemblyHours) || 0,
      hasAssumption: !newTask.gdtNote.trim(),
    });
    setShowAddForm(false);
    setNewTask({
      ...newTask,
      code: `${tasks.length + 2}.0`,
      subAssemblyName: '',
      title: '',
      description: '',
      gdtNote: '',
      picPrimary: '',
      picBackup: '',
    });
  };

  const releasedCount = tasks.filter((t) => t.status === 'Released').length;

  return (
    <div className="space-y-6">
      {/* Vibrant Toolbar */}
      <div className="bg-white border border-emerald-200/80 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-emerald-50 rounded-xl border border-emerald-100">
            {(['ALL', ...FOUR_M] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPillarFilter(p)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  pillarFilter === p
                    ? 'bg-gradient-to-r from-[#059669] to-[#0D9488] text-white shadow-sm'
                    : 'text-emerald-900 hover:bg-white/80'
                }`}
              >
                {p === 'ALL' ? 'Semua 4M' : p}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TaskStatus)}
            className="px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50/60 border border-emerald-200 rounded-xl focus:outline-none"
          >
            <option value="ALL">Semua Status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <span className="text-xs font-mono font-bold tabular-nums text-emerald-700">
            Released: {releasedCount}/{tasks.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={onPrintTasks}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak PDF
          </button>
          {project && (
            <button
              type="button"
              onClick={() => setShowAiAssist(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-xl hover:bg-indigo-100 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Bantu Isi AI
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#059669] to-[#0EA5E9] rounded-xl hover:opacity-95 transition-opacity whitespace-nowrap shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Sub-Assembly
          </button>
        </div>
      </div>

      {/* Inline Add Task Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="bg-white border border-emerald-200 rounded-2xl p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-emerald-900">
              Tambah Tugas Sub-Assembly Baru
            </h4>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Tutup
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Kode (mis. 5.0)"
              value={newTask.code}
              onChange={(e) => setNewTask({ ...newTask, code: e.target.value })}
              className="px-3 py-2 text-xs font-mono border border-emerald-200 rounded-lg"
            />
            <input
              type="text"
              required
              placeholder="Nama Sub-Assy (mis. Safety Guard)"
              value={newTask.subAssemblyName}
              onChange={(e) =>
                setNewTask({ ...newTask, subAssemblyName: e.target.value })
              }
              className="sm:col-span-2 px-3 py-2 text-xs border border-emerald-200 rounded-lg"
            />
            <select
              value={newTask.fourMPillar}
              onChange={(e) =>
                setNewTask({ ...newTask, fourMPillar: e.target.value as FourMPillar })
              }
              className="px-3 py-2 text-xs border border-emerald-200 rounded-lg bg-white"
            >
              {FOUR_M.map((p) => (
                <option key={p} value={p}>
                  4M: {p}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Tugas utama..."
              value={newTask.title}
              onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
              className="sm:col-span-2 px-3 py-2 text-xs border border-emerald-200 rounded-lg"
            />
            <input
              type="text"
              placeholder="PIC Utama"
              value={newTask.picPrimary}
              onChange={(e) => setNewTask({ ...newTask, picPrimary: e.target.value })}
              className="px-3 py-2 text-xs border border-emerald-200 rounded-lg"
            />
            <input
              type="text"
              placeholder="Backup PIC"
              value={newTask.picBackup}
              onChange={(e) => setNewTask({ ...newTask, picBackup: e.target.value })}
              className="px-3 py-2 text-xs border border-emerald-200 rounded-lg"
            />
            <input
              type="text"
              placeholder="Catatan GD&T kritis"
              value={newTask.gdtNote}
              onChange={(e) => setNewTask({ ...newTask, gdtNote: e.target.value })}
              className="sm:col-span-2 px-3 py-2 text-xs border border-emerald-200 rounded-lg"
            />
            <select
              value={newTask.estProcessType}
              onChange={(e) =>
                setNewTask({ ...newTask, estProcessType: e.target.value as ProcessType })
              }
              className="px-3 py-2 text-xs border border-emerald-200 rounded-lg bg-white"
            >
              {PROCESSES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={newTask.deadline}
              onChange={(e) => setNewTask({ ...newTask, deadline: e.target.value })}
              className="px-3 py-2 text-xs font-mono border border-emerald-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#059669] to-[#0EA5E9] rounded-lg whitespace-nowrap"
            >
              Simpan Task
            </button>
          </div>
        </form>
      )}

      {/* Task list + side comment panel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className={`${selectedTask ? 'xl:col-span-2' : 'xl:col-span-3'} space-y-4`}>
          {filtered.map((task) => {
            const countComments = comments.filter(
              (c) => c.targetType === 'task' && c.targetId === task.id,
            ).length;
            const isSelected = selectedTaskId === task.id;
            const isEditing = editingTaskId === task.id;
            return (
              <article
                key={task.id}
                className={`bg-white border rounded-2xl overflow-hidden shadow-sm transition-colors ${
                  isSelected ? 'border-emerald-500 ring-2 ring-emerald-200/70' : 'border-slate-200'
                }`}
              >
                <div className={`h-1.5 bg-gradient-to-r ${pillarAccentBar(task.fourMPillar)}`} />
                <div className="p-5">
                  {isEditing ? (
                    <div className="space-y-3 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                        <input
                          value={taskDraft.code || ''}
                          onChange={(e) => setTaskDraft({ ...taskDraft, code: e.target.value })}
                          placeholder="Kode"
                          className="px-2.5 py-1.5 font-mono border border-indigo-200 rounded-lg"
                        />
                        <input
                          value={taskDraft.subAssemblyName || ''}
                          onChange={(e) =>
                            setTaskDraft({ ...taskDraft, subAssemblyName: e.target.value })
                          }
                          placeholder="Sub-Assembly"
                          className="sm:col-span-2 px-2.5 py-1.5 border border-indigo-200 rounded-lg"
                        />
                        <select
                          value={taskDraft.fourMPillar || task.fourMPillar}
                          onChange={(e) =>
                            setTaskDraft({
                              ...taskDraft,
                              fourMPillar: e.target.value as FourMPillar,
                            })
                          }
                          className="px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg"
                        >
                          {FOUR_M.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        <input
                          value={taskDraft.title || ''}
                          onChange={(e) => setTaskDraft({ ...taskDraft, title: e.target.value })}
                          placeholder="Judul tugas"
                          className="sm:col-span-2 px-2.5 py-1.5 border border-indigo-200 rounded-lg"
                        />
                        <select
                          value={taskDraft.priority || task.priority}
                          onChange={(e) =>
                            setTaskDraft({
                              ...taskDraft,
                              priority: e.target.value as PriorityLevel,
                            })
                          }
                          className="px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg"
                        >
                          {PRIORITIES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                        <input
                          value={taskDraft.cadTool || ''}
                          onChange={(e) =>
                            setTaskDraft({ ...taskDraft, cadTool: e.target.value })
                          }
                          placeholder="Tool CAD/CAM"
                          className="px-2.5 py-1.5 border border-indigo-200 rounded-lg"
                        />
                        <textarea
                          rows={2}
                          value={taskDraft.description || ''}
                          onChange={(e) =>
                            setTaskDraft({ ...taskDraft, description: e.target.value })
                          }
                          placeholder="Deskripsi tugas"
                          className="sm:col-span-4 px-2.5 py-1.5 border border-indigo-200 rounded-lg"
                        />
                        <input
                          value={taskDraft.gdtNote || ''}
                          onChange={(e) =>
                            setTaskDraft({ ...taskDraft, gdtNote: e.target.value })
                          }
                          placeholder="Catatan GD&T"
                          className="sm:col-span-4 px-2.5 py-1.5 font-mono border border-indigo-200 rounded-lg"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTaskId(null);
                            setTaskDraft({});
                          }}
                          className="px-3 py-1.5 text-slate-500"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onUpdateTask(task.id, {
                              code: (taskDraft.code || task.code).trim(),
                              subAssemblyName: (taskDraft.subAssemblyName || task.subAssemblyName).trim(),
                              title: (taskDraft.title || task.title).trim(),
                              description: (taskDraft.description ?? task.description).trim(),
                              fourMPillar: (taskDraft.fourMPillar || task.fourMPillar) as FourMPillar,
                              priority: (taskDraft.priority || task.priority) as PriorityLevel,
                              cadTool: (taskDraft.cadTool || task.cadTool).trim(),
                              gdtNote: (taskDraft.gdtNote ?? task.gdtNote).trim(),
                            });
                            setEditingTaskId(null);
                            setTaskDraft({});
                          }}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 text-white font-semibold bg-emerald-600 rounded-lg"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Simpan Task
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-3 border-b border-slate-100">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-bold text-indigo-700">
                              {task.code}_{task.subAssemblyName}
                            </span>
                            <span>·</span>
                            <span className={`font-mono font-bold ${pillarTextColor(task.fourMPillar)}`}>
                              {task.fourMPillar}
                            </span>
                            <span>·</span>
                            <span
                              className={
                                task.priority === 'Critical'
                                  ? 'text-rose-600 font-bold'
                                  : task.priority === 'High'
                                    ? 'text-amber-600 font-semibold'
                                    : 'text-slate-600'
                              }
                            >
                              {task.priority}
                            </span>
                            <span>·</span>
                            <span>{task.cadTool}</span>
                          </div>
                          <h4 className="text-sm font-bold text-[#0F172A] mt-1">
                            {task.title}
                          </h4>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            value={task.status}
                            onChange={(e) =>
                              onUpdateTask(task.id, {
                                status: e.target.value as TaskStatus,
                                progressPct:
                                  e.target.value === 'Released' ? 100 : task.progressPct,
                              })
                            }
                            className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                          >
                            {STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedTaskId(isSelected ? null : task.id)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span className="font-mono tabular-nums font-bold">{countComments}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onPrintTask(task)}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg"
                            aria-label="Cetak SPK sub-assembly PDF"
                            title="Cetak SPK / Lembar Kerja PDF"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTaskId(task.id);
                              setTaskDraft({ ...task });
                            }}
                            className="p-1.5 text-indigo-500 hover:bg-indigo-50 rounded-lg"
                            aria-label="Edit task"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {canDelete(task) && (
                            <button
                              type="button"
                              onClick={() => onDeleteTask(task.id)}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                              aria-label="Hapus task"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed mt-3">
                        {task.description}
                      </p>

                      {task.gdtNote && (
                        <p className="text-xs font-mono text-sky-800 mt-2 bg-sky-50/70 px-3 py-1.5 rounded-lg border border-sky-100">
                          GD&amp;T: {task.gdtNote}
                        </p>
                      )}
                    </>
                  )}

                  {/* PIC & Deadline Inline Editable */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-3 border-t border-slate-100">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        PIC Utama
                      </label>
                      <input
                        type="text"
                        defaultValue={task.picPrimary}
                        onBlur={(e) => {
                          if (e.target.value !== task.picPrimary) {
                            onUpdateTask(task.id, { picPrimary: e.target.value.trim() });
                          }
                        }}
                        placeholder="Nama engineer..."
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Backup PIC
                      </label>
                      <input
                        type="text"
                        defaultValue={task.picBackup}
                        onBlur={(e) => {
                          if (e.target.value !== task.picBackup) {
                            onUpdateTask(task.id, { picBackup: e.target.value.trim() });
                          }
                        }}
                        placeholder="Delegasi cadangan..."
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Deadline
                      </label>
                      <input
                        type="date"
                        value={task.deadline}
                        onChange={(e) => onUpdateTask(task.id, { deadline: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Progress bar + Full CRUD Checklist */}
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-medium text-slate-600">Checklist Output Staf</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700">
                        {task.progressPct}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mb-3">
                      <div
                        className={`h-full transition-all duration-200 bg-gradient-to-r ${
                          task.progressPct >= 100
                            ? 'from-emerald-500 to-teal-500'
                            : 'from-blue-500 via-indigo-500 to-violet-500'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, task.progressPct))}%` }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      {task.checklist.map((ck, idx) => {
                        const editingThis =
                          editingCheck &&
                          editingCheck.taskId === task.id &&
                          editingCheck.idx === idx;
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 text-xs group"
                          >
                            {editingThis ? (
                              <div className="flex-1 flex items-center gap-1.5">
                                <input
                                  value={editingCheck.text}
                                  onChange={(e) =>
                                    setEditingCheck({
                                      ...editingCheck,
                                      text: e.target.value,
                                    })
                                  }
                                  onKeyDown={(e) =>
                                    e.key === 'Enter' && handleSaveCheckEdit(task)
                                  }
                                  className="flex-1 px-2 py-1 border border-emerald-300 rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveCheckEdit(task)}
                                  className="p-1 text-emerald-600 hover:bg-emerald-50 rounded"
                                  aria-label="Simpan checklist"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCheck(null)}
                                  className="p-1 text-slate-400"
                                  aria-label="Batal"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleToggleChecklist(task, idx)}
                                  className="flex-1 flex items-center gap-2 text-left hover:text-[#0F172A]"
                                >
                                  {ck.done ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  ) : (
                                    <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <span
                                    className={
                                      ck.done ? 'line-through text-slate-400' : 'text-slate-700'
                                    }
                                  >
                                    {ck.text}
                                  </span>
                                </button>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingCheck({
                                        taskId: task.id,
                                        idx,
                                        text: ck.text,
                                      })
                                    }
                                    className="p-1 text-indigo-400 hover:text-indigo-600 rounded"
                                    aria-label="Edit checklist"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteChecklistItem(task, idx)}
                                    className="p-1 text-rose-400 hover:text-rose-600 rounded"
                                    aria-label="Hapus checklist"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Add checklist input */}
                    <div className="flex items-center gap-2 mt-2.5">
                      <input
                        type="text"
                        placeholder="Tambah item checklist..."
                        value={newCheckText[task.id] || ''}
                        onChange={(e) =>
                          setNewCheckText((prev) => ({ ...prev, [task.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddChecklistItem(task);
                          }
                        }}
                        className="flex-1 px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddChecklistItem(task)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                      >
                        <Plus className="w-3 h-3" />
                        Tambah
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}

          {filtered.length === 0 && (
            <div className="bg-white border border-emerald-200/80 rounded-2xl py-12 px-6 text-center text-xs text-slate-500">
              Tidak ada tugas sub-assembly yang sesuai dengan filter saat ini.
            </div>
          )}
        </div>

        {/* Real-time Comments Side Drawer */}
        {selectedTask && (
          <aside className="bg-white border border-indigo-200 rounded-2xl flex flex-col overflow-hidden sticky top-4 shadow-sm">
            <div className="px-4 py-3 bg-gradient-to-r from-[#4F46E5] to-[#0EA5E9] text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-indigo-100 truncate">
                  {selectedTask.code}_{selectedTask.subAssemblyName}
                </div>
                <h4 className="text-xs font-bold">Diskusi Tim Real-Time</h4>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onPrintTask(selectedTask)}
                  className="p-1 text-white/85 hover:text-white rounded"
                  aria-label="Cetak SPK PDF"
                  title="Cetak SPK Sub-Assembly PDF"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedTaskId(null)}
                  className="p-1 text-white/80 hover:text-white"
                  aria-label="Tutup diskusi"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-3 max-h-[380px] overflow-y-auto flex-1">
              {taskComments.map((c) => (
                <div key={c.id} className="pb-3 border-b border-slate-100 last:border-b-0 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-indigo-900">
                      {c.authorName}
                    </div>
                    <p className="text-xs text-slate-700 mt-1 leading-relaxed">
                      {c.text}
                    </p>
                  </div>
                  {canDeleteComment(c) && (
                    <button
                      type="button"
                      onClick={() => onDeleteComment(c.id)}
                      className="p-1 text-rose-400 hover:text-rose-600 shrink-0"
                      aria-label="Hapus komentar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {taskComments.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-6">
                  Belum ada catatan diskusi untuk sub-assembly ini.
                </p>
              )}
            </div>

            <form
              onSubmit={handleSendComment}
              className="p-3 border-t border-slate-100 flex items-center gap-2"
            >
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="Tulis catatan teknis / revisi..."
                className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-indigo-200 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={!commentInput.trim()}
                className="p-2 text-white bg-gradient-to-r from-[#4F46E5] to-[#0EA5E9] rounded-lg disabled:opacity-40"
                aria-label="Kirim catatan"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </aside>
        )}
      </div>

      {project && (
        <AiSectionAssistModal
          open={showAiAssist}
          onClose={() => setShowAiAssist(false)}
          section="tasks"
          project={project}
          nextCodeHint={`${tasks.length + 1}.0`}
          existingSummary={tasks.map((t) => `${t.code} ${t.subAssemblyName}: ${t.title}`)}
          onApplyTasks={async (drafts: DraftTaskItem[]) => {
            const baseDate = new Date();
            for (const d of drafts) {
              const due = new Date(baseDate.getTime() + Math.max(1, d.deadlineOffsetDays) * 86400000);
              await onCreateTask({
                code: d.code,
                subAssemblyName: d.subAssemblyName,
                title: d.title,
                description: d.description,
                fourMPillar: d.fourMPillar,
                priority: d.priority,
                cadTool: d.cadTool,
                gdtNote: d.gdtNote,
                picPrimary: d.picPrimary,
                picBackup: d.picBackup,
                deadline: due.toISOString().slice(0, 10),
                status: 'To Do',
                progressPct: 0,
                checklist: d.checklist.map((text) => ({ text, done: false })),
                estMaterialIdr: d.estMaterialIdr,
                estMachiningHours: d.estMachiningHours,
                estProcessType: d.estProcessType,
                estStandardPartIdr: d.estStandardPartIdr,
                estAssemblyHours: d.estAssemblyHours,
                hasAssumption: d.hasAssumption,
              });
            }
          }}
        />
      )}
    </div>
  );
}
