'use client';

// ====================================================================
// ORGANA — Independent Churches & Services Management (/churches)
// Strictly accessible by Super Admin (usr-admin)
// ====================================================================

import React, { useEffect, useState } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { useAuth } from '@/lib/context/auth-context';
import { Church } from '@/types/organa';
import {
  Church as ChurchIcon,
  Plus,
  Building2,
  Users,
  UserCheck,
  FolderTree,
  ShieldCheck,
  CheckCircle2,
  ArrowLeftRight,
  Trash2,
  Edit2,
  X,
  Loader2,
  Lock,
  Sparkles,
  KeyRound,
  Phone
} from 'lucide-react';

const COLOR_PRESETS = [
  { label: 'أحمر كنسي', hex: '#702C3B' },
  { label: 'أزرق سماوي', hex: '#1E40AF' },
  { label: 'أخضر زمردي', hex: '#065F46' },
  { label: 'بنفسجي ملكي', hex: '#5B21B6' },
  { label: 'ذهبي داكن', hex: '#92400E' },
];

export default function ChurchesPage() {
  const { isSuperAdmin, activeChurchId, switchChurch, refreshChurches } = useAuth();
  const [churches, setChurches] = useState<Church[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingChurch, setEditingChurch] = useState<Church | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form fields
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [diocese, setDiocese] = useState('إيبارشية شبرا الخيمة');
  const [address, setAddress] = useState('');
  const [logoLetter, setLogoLetter] = useState('ك');
  const [primaryColor, setPrimaryColor] = useState('#702C3B');

  // Initial Manager account for new church
  const [createManager, setCreateManager] = useState(true);
  const [leaderName, setLeaderName] = useState('');
  const [leaderPhone, setLeaderPhone] = useState('');
  const [leaderPassword, setLeaderPassword] = useState('123456');
  const [leaderRole, setLeaderRole] = useState<'admin' | 'priest' | 'service_secretary'>('admin');

  const loadChurches = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/churches');
      const data = await res.json();
      if (data.success) {
        setChurches(data.churches || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChurches();
  }, []);

  const openCreateModal = () => {
    setEditingChurch(null);
    setNameAr('');
    setNameEn('');
    setServiceName('');
    setDiocese('إيبارشية شبرا الخيمة');
    setAddress('');
    setLogoLetter('ك');
    setPrimaryColor('#1E40AF');
    setCreateManager(true);
    setLeaderName('');
    setLeaderPhone('');
    setLeaderPassword('123456');
    setLeaderRole('admin');
    setErrorMsg(null);
    setShowModal(true);
  };

  const openEditModal = (c: Church) => {
    setEditingChurch(c);
    setNameAr(c.name_ar);
    setNameEn(c.name_en || '');
    setServiceName(c.service_name);
    setDiocese(c.diocese || '');
    setAddress(c.address || '');
    setLogoLetter(c.logo_letter || 'ك');
    setPrimaryColor(c.primary_color || '#702C3B');
    setErrorMsg(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!nameAr.trim() || !serviceName.trim()) {
      setErrorMsg('يرجى إدخال اسم الكنيسة واسم الخدمة');
      return;
    }

    if (!editingChurch && createManager && (!leaderName.trim() || !leaderPhone.trim())) {
      setErrorMsg('يرجى إدخال اسم ورقم هاتف المسؤول الأول عن الكنيسة الجديدة');
      return;
    }

    setSubmitting(true);
    try {
      const url = '/api/churches';
      const method = editingChurch ? 'PUT' : 'POST';
      const payload = editingChurch
        ? {
            id: editingChurch.id,
            name_ar: nameAr,
            name_en: nameEn,
            service_name: serviceName,
            diocese,
            address,
            logo_letter: logoLetter,
            primary_color: primaryColor,
          }
        : {
            name_ar: nameAr,
            name_en: nameEn,
            service_name: serviceName,
            diocese,
            address,
            logo_letter: logoLetter,
            primary_color: primaryColor,
            ...(createManager
              ? {
                  leader_name: leaderName,
                  leader_phone: leaderPhone,
                  leader_password: leaderPassword,
                  leader_role: leaderRole,
                }
              : {}),
          };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'تعذر حفظ بيانات الكنيسة');
      }

      setShowModal(false);
      await loadChurches();
      await refreshChurches();
    } catch (err: any) {
      setErrorMsg(err.message || 'حدث خطأ غير متوقع');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (c: Church) => {
    if (c.id === 'church-sandbees') {
      alert('لا يمكن حذف الكنيسة الرئيسية');
      return;
    }
    if (!confirm(`هل أنت متأكد تماماً من حذف "${c.name_ar}" وجميع بياناتها (الأسر، الخدام، المخدومين، الحضور)؟ لا يمكن التراجع عن ذلك.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/churches?id=${c.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!data.success) {
        alert(data.error || 'تعذر الحذف');
        return;
      }
      if (activeChurchId === c.id) {
        switchChurch('church-sandbees');
      } else {
        await loadChurches();
        await refreshChurches();
      }
    } catch {
      alert('حدث خطأ أثناء الحذف');
    }
  };

  if (!isSuperAdmin) {
    return (
      <AppLayout>
        <div className="max-w-xl mx-auto mt-16 bg-white rounded-3xl p-8 border border-[#EAE3E4] text-center space-y-3">
          <Lock className="w-10 h-10 text-[#702C3B] mx-auto" />
          <h1 className="text-lg font-bold text-[#421923]">صلاحية مقصورة على الإدارة الرئيسية</h1>
          <p className="text-xs text-[#81777A]">
            هذه الصفحة مخصصة لمسؤول النظام الرئيسي فقط لإدارة الكنائس المستقلة.
          </p>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6 max-w-5xl mx-auto pb-12">
        {/* Header */}
        <div className="bg-white rounded-3xl p-6 border border-[#EAE3E4] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#702C3B] text-white flex items-center justify-center shadow-md shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h1 className="text-xl md:text-2xl font-bold text-[#421923]">
                  إدارة الكنائس والخدمات المستقلة
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  عزل تام 100%
                </span>
              </div>
              <p className="text-xs text-[#81777A] leading-relaxed">
                أضف كنائس أو خدمات مستقلة تماماً؛ لكل كنيسة خدامها ومخدوموها وأسرها وحساباتها المنفصلة دون أي تداخل.
              </p>
            </div>
          </div>

          <button
            onClick={openCreateModal}
            className="px-5 py-3 rounded-2xl bg-[#702C3B] hover:bg-[#58222e] text-white text-xs font-bold shadow-md transition-all flex items-center gap-2 cursor-pointer shrink-0 self-start md:self-center"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة كنيسة جديدة مستقلة</span>
          </button>
        </div>

        {/* Churches Grid */}
        {loading ? (
          <div className="p-12 text-center bg-white rounded-3xl border border-[#EAE3E4] text-xs text-[#81777A] flex flex-col items-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#702C3B]" />
            <span>جاري تحميل الكنائس...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {churches.map((c) => {
              const isCurrent = c.id === activeChurchId;
              return (
                <div
                  key={c.id}
                  className={`bg-white rounded-3xl p-5 border transition-all space-y-4 ${
                    isCurrent
                      ? 'border-[#702C3B] ring-2 ring-[#702C3B]/20 shadow-md'
                      : 'border-[#EAE3E4] hover:border-[#702C3B]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-12 h-12 rounded-2xl text-white flex items-center justify-center font-extrabold text-lg shadow-sm shrink-0"
                        style={{ backgroundColor: c.primary_color || '#702C3B' }}
                      >
                        {c.logo_letter || 'ك'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-base text-[#421923]">{c.name_ar}</h3>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>نشطة حالياً</span>
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-[#702C3B] mt-0.5">{c.service_name}</div>
                        <div className="text-[11px] text-[#81777A] mt-0.5">
                          {c.diocese || 'إيبارشية شبرا الخيمة'} {c.address ? `• ${c.address}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditModal(c)}
                        className="p-2 rounded-xl text-[#81777A] hover:text-[#702C3B] hover:bg-[#FAF5F6] transition-colors cursor-pointer"
                        title="تعديل بيانات الكنيسة"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {c.id !== 'church-sandbees' && (
                        <button
                          onClick={() => handleDelete(c)}
                          className="p-2 rounded-xl text-[#81777A] hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="حذف الكنيسة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#EAE3E4] text-center">
                    <div className="p-2 rounded-xl bg-[#FAF5F6]">
                      <div className="font-bold text-sm text-[#421923]">{c.families_count ?? 0}</div>
                      <div className="text-[10px] text-[#81777A]">الأسر</div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#FAF5F6]">
                      <div className="font-bold text-sm text-[#421923]">{c.servants_count ?? 0}</div>
                      <div className="text-[10px] text-[#81777A]">الخدام</div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#FAF5F6]">
                      <div className="font-bold text-sm text-[#421923]">{c.members_count ?? 0}</div>
                      <div className="text-[10px] text-[#81777A]">المخدومون</div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#FAF5F6]">
                      <div className="font-bold text-sm text-[#421923]">{c.users_count ?? 0}</div>
                      <div className="text-[10px] text-[#81777A]">الحسابات</div>
                    </div>
                  </div>

                  {/* Switch button */}
                  <div className="pt-1">
                    {isCurrent ? (
                      <div className="w-full py-2.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold text-center">
                        أنت تدير هذه الكنيسة حالياً
                      </div>
                    ) : (
                      <button
                        onClick={() => switchChurch(c.id)}
                        className="w-full py-2.5 rounded-xl bg-[#702C3B] hover:bg-[#58222e] text-white text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ArrowLeftRight className="w-4 h-4" />
                        <span>الدخول لإدارة هذه الكنيسة</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Create / Edit Modal */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-sm">
            <div className="bg-white rounded-3xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl border border-[#EAE3E4] overflow-hidden">
              <div className="px-6 py-4 bg-[#702C3B] text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-5 h-5" />
                  <h2 className="text-base font-bold">
                    {editingChurch ? 'تعديل بيانات الكنيسة' : 'إضافة كنيسة جديدة مستقلة'}
                  </h2>
                </div>
                <button onClick={() => setShowModal(false)} className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold">
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#421923] mb-1">اسم الكنيسة بالعربي *</label>
                    <input
                      type="text"
                      required
                      value={nameAr}
                      onChange={(e) => setNameAr(e.target.value)}
                      placeholder="مثال: كنيسة السيدة العذراء بشبرا"
                      className="w-full p-2.5 rounded-xl border border-[#EAE3E4] focus:outline-none focus:border-[#702C3B]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#421923] mb-1">اسم الخدمة المستقلة *</label>
                    <input
                      type="text"
                      required
                      value={serviceName}
                      onChange={(e) => setServiceName(e.target.value)}
                      placeholder="مثال: خدمة الشباب / خدمة مدارس الأحد"
                      className="w-full p-2.5 rounded-xl border border-[#EAE3E4] focus:outline-none focus:border-[#702C3B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#421923] mb-1">الإيبارشية</label>
                    <input
                      type="text"
                      value={diocese}
                      onChange={(e) => setDiocese(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-[#EAE3E4] focus:outline-none focus:border-[#702C3B]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#421923] mb-1">العنوان / المنطقة</label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="اختياري"
                      className="w-full p-2.5 rounded-xl border border-[#EAE3E4] focus:outline-none focus:border-[#702C3B]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block font-bold text-[#421923] mb-1">حرف الشعار</label>
                    <input
                      type="text"
                      maxLength={2}
                      value={logoLetter}
                      onChange={(e) => setLogoLetter(e.target.value)}
                      className="w-24 p-2.5 rounded-xl border border-[#EAE3E4] text-center font-bold focus:outline-none focus:border-[#702C3B]"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#421923] mb-1">اللون المميز للكنيسة</label>
                    <div className="flex items-center gap-2">
                      {COLOR_PRESETS.map((p) => (
                        <button
                          key={p.hex}
                          type="button"
                          onClick={() => setPrimaryColor(p.hex)}
                          title={p.label}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                            primaryColor === p.hex ? 'border-black scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: p.hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {!editingChurch && (
                  <div className="p-4 rounded-2xl bg-[#FAF5F6] border border-[#EAE3E4] space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-[#421923]">
                        <ShieldCheck className="w-4 h-4 text-[#702C3B]" />
                        <span>حساب المسؤول الأول عن الكنيسة الجديدة</span>
                      </div>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={createManager}
                          onChange={(e) => setCreateManager(e.target.checked)}
                        />
                        <span>إنشاء حساب الآن</span>
                      </label>
                    </div>

                    {createManager && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block font-bold text-[#421923] mb-1">الاسم الكامل *</label>
                          <input
                            type="text"
                            value={leaderName}
                            onChange={(e) => setLeaderName(e.target.value)}
                            placeholder="مثال: أبونا بطرس / م. مينا"
                            className="w-full p-2.5 rounded-xl border border-[#EAE3E4] bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-[#421923] mb-1">رقم الهاتف (للدخول) *</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={leaderPhone}
                            onChange={(e) => setLeaderPhone(e.target.value)}
                            placeholder="012xxxxxxxx"
                            className="w-full p-2.5 rounded-xl border border-[#EAE3E4] bg-white"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-[#421923] mb-1">الدور / الصلاحية</label>
                          <select
                            value={leaderRole}
                            onChange={(e) => setLeaderRole(e.target.value as any)}
                            className="w-full p-2.5 rounded-xl border border-[#EAE3E4] bg-white"
                          >
                            <option value="admin">مدير الكنيسة (صلاحية كاملة داخل كنيسته)</option>
                            <option value="priest">كاهن الكنيسة</option>
                            <option value="service_secretary">أمين الخدمة</option>
                          </select>
                        </div>
                        <div>
                          <label className="block font-bold text-[#421923] mb-1">كلمة المرور المبدئية</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={leaderPassword}
                            onChange={(e) => setLeaderPassword(e.target.value)}
                            className="w-full p-2.5 rounded-xl border border-[#EAE3E4] bg-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-3 border-t border-[#EAE3E4] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-xl border border-[#EAE3E4] text-[#81777A] font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 rounded-xl bg-[#702C3B] hover:bg-[#58222e] text-white font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{editingChurch ? 'حفظ التعديلات' : 'إنشاء الكنيسة المستقلة ✓'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
