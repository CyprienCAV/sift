import {
  Check,
  Clock,
  Inbox,
  Mail,
  MessageSquarePlus,
  Pencil,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';

const STATUS_OPTIONS = ['nouveau', 'en_cours', 'traite'];
const FILTER_OPTIONS = ['all', ...STATUS_OPTIONS];

const STATUS_BADGE_STYLES = {
  nouveau:
    'border-blue-200 bg-blue-50 text-[#2563EB] dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
  en_cours:
    'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300',
  traite:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
};

function formatDate(rawDate, lang) {
  if (!rawDate) return '';
  const iso = rawDate.includes('T') ? rawDate : `${rawDate.replace(' ', 'T')}Z`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return rawDate;
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export default function ContactsSection({ onNotify }) {
  const { lang, t } = useLanguage();

  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('all');

  // Formulaire de création
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // État d'édition / suppression inline
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
    status: 'nouveau',
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getContacts()
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setContacts(data);
        }
      })
      .catch(() => {
        // Silencieux si backend hors ligne (l'alerte globale est déjà visible)
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => {
    const map = { all: contacts.length, nouveau: 0, en_cours: 0, traite: 0 };
    for (const c of contacts) {
      if (map[c.status] !== undefined) {
        map[c.status] += 1;
      }
    }
    return map;
  }, [contacts]);

  const filteredContacts = useMemo(() => {
    if (activeFilter === 'all') return contacts;
    return contacts.filter((c) => c.status === activeFilter);
  }, [contacts, activeFilter]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      setFormError(t('contact.validationRequired'));
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      const created = await api.createContact({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
      });
      setContacts((prev) => [created, ...prev]);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      onNotify?.({ type: 'success', message: t('contact.createdToast') });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStatusChange = async (contact, nextStatus) => {
    try {
      const updated = await api.updateContact(contact.id, { status: nextStatus });
      setContacts((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      onNotify?.({ type: 'success', message: t('contact.updatedToast') });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    }
  };

  const startEditing = (contact) => {
    setEditingId(contact.id);
    setEditDraft({
      name: contact.name,
      email: contact.email,
      subject: contact.subject,
      message: contact.message,
      status: contact.status,
    });
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (id) => {
    setSavingEdit(true);
    try {
      const updated = await api.updateContact(id, {
        name: editDraft.name.trim(),
        email: editDraft.email.trim(),
        subject: editDraft.subject.trim(),
        message: editDraft.message.trim(),
        status: editDraft.status,
      });
      setContacts((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setEditingId(null);
      onNotify?.({ type: 'success', message: t('contact.updatedToast') });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteContact(id);
      setContacts((prev) => prev.filter((c) => c.id !== id));
      setConfirmDeleteId(null);
      if (editingId === id) setEditingId(null);
      onNotify?.({ type: 'success', message: t('contact.deletedToast') });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    }
  };

  return (
    <section
      id="contact"
      className="bg-slate-50/70 py-20 sm:py-24 dark:bg-[#0D1426]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2563EB] dark:text-blue-400">
            {t('contact.sectionTag')}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-[#0F172A] sm:text-3xl dark:text-white">
            {t('contact.title')}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
            {t('contact.subtitle')}
          </p>
        </div>

        <div className="mt-10 grid items-start gap-6 lg:grid-cols-12">
          {/* Formulaire de création (Create) */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
              <h3 className="text-base font-semibold tracking-tight text-[#0F172A] dark:text-white">
                {t('contact.formTitle')}
              </h3>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="contact-name"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('contact.nameLabel')}
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('contact.namePlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition-colors placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('contact.emailLabel')}
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('contact.emailPlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition-colors placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-subject"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('contact.subjectLabel')}
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={t('contact.subjectPlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition-colors placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-message"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('contact.messageLabel')}
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t('contact.messagePlaceholder')}
                  className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition-colors placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <button
                id="contact-submit-btn"
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? t('contact.submitting') : t('contact.submitButton')}</span>
              </button>
            </form>
          </div>

          {/* Liste filtrable des fiches (Read / Update / Delete) */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Inbox className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
                <h3 className="text-base font-semibold tracking-tight text-[#0F172A] dark:text-white">
                  {t('contact.listTitle')}
                </h3>
              </div>

              {/* Filtres par statut */}
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-50 p-1 dark:border-slate-800 dark:bg-slate-950">
                {FILTER_OPTIONS.map((filterKey) => {
                  const active = activeFilter === filterKey;
                  return (
                    <button
                      key={filterKey}
                      id={`contact-filter-${filterKey}`}
                      type="button"
                      onClick={() => setActiveFilter(filterKey)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white text-[#0F172A] shadow-2xs dark:bg-slate-800 dark:text-white'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <span>{t(`contact.filters.${filterKey}`)}</span>
                      <span className="font-mono text-[11px] opacity-70 tabular-nums">
                        {counts[filterKey]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {loading ? (
                <div className="space-y-3">
                  {[1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-28 animate-pulse rounded-xl border border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40"
                    />
                  ))}
                </div>
              ) : filteredContacts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {t('contact.empty')}
                </div>
              ) : (
                filteredContacts.map((contact) => {
                  const isEditing = editingId === contact.id;
                  const isConfirmingDelete = confirmDeleteId === contact.id;

                  if (isEditing) {
                    return (
                      <div
                        key={contact.id}
                        className="space-y-3 rounded-xl border border-[#2563EB]/40 bg-slate-50/70 p-4 dark:border-blue-500/40 dark:bg-slate-950/60"
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={(e) =>
                              setEditDraft((prev) => ({ ...prev, name: e.target.value }))
                            }
                            placeholder={t('contact.nameLabel')}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                          <input
                            type="email"
                            value={editDraft.email}
                            onChange={(e) =>
                              setEditDraft((prev) => ({ ...prev, email: e.target.value }))
                            }
                            placeholder={t('contact.emailLabel')}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                          <input
                            type="text"
                            value={editDraft.subject}
                            onChange={(e) =>
                              setEditDraft((prev) => ({ ...prev, subject: e.target.value }))
                            }
                            placeholder={t('contact.subjectLabel')}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                          <select
                            value={editDraft.status}
                            onChange={(e) =>
                              setEditDraft((prev) => ({ ...prev, status: e.target.value }))
                            }
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          >
                            {STATUS_OPTIONS.map((status) => (
                              <option key={status} value={status}>
                                {t(`contact.statuses.${status}`)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <textarea
                          rows={3}
                          value={editDraft.message}
                          onChange={(e) =>
                            setEditDraft((prev) => ({ ...prev, message: e.target.value }))
                          }
                          className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>{t('contact.cancel')}</span>
                          </button>
                          <button
                            id={`contact-save-edit-${contact.id}`}
                            type="button"
                            disabled={savingEdit}
                            onClick={() => handleSaveEdit(contact.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{t('contact.saveChanges')}</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <article
                      key={contact.id}
                      id={`contact-card-${contact.id}`}
                      className="rounded-xl border border-slate-200/85 bg-slate-50/40 p-4 transition-colors hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700 dark:hover:bg-slate-900/90"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                          {contact.subject}
                        </h4>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE_STYLES[contact.status] || STATUS_BADGE_STYLES.nouveau
                          }`}
                        >
                          {t(`contact.statuses.${contact.status}`)}
                        </span>
                      </div>

                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {contact.message}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3.5 w-3.5" />
                          {contact.name}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5" />
                          {contact.email}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDate(contact.created_at, lang)}
                        </span>
                      </div>

                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-3 dark:border-slate-800/80">
                        {/* Sélecteur rapide de statut */}
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor={`contact-status-select-${contact.id}`}
                            className="text-xs font-medium text-slate-500 dark:text-slate-400"
                          >
                            {t('contact.statusLabel')} :
                          </label>
                          <select
                            id={`contact-status-select-${contact.id}`}
                            value={contact.status}
                            onChange={(e) => handleQuickStatusChange(contact, e.target.value)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            {STATUS_OPTIONS.map((status) => (
                              <option key={status} value={status}>
                                {t(`contact.statuses.${status}`)}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Actions Modifier / Supprimer */}
                        <div className="flex items-center gap-1">
                          <button
                            id={`contact-edit-${contact.id}`}
                            type="button"
                            onClick={() => startEditing(contact)}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>{t('contact.editAction')}</span>
                          </button>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                id={`contact-confirm-delete-${contact.id}`}
                                type="button"
                                onClick={() => handleDelete(contact.id)}
                                className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                              >
                                {t('contact.confirmDelete')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                              >
                                {t('contact.cancel')}
                              </button>
                            </div>
                          ) : (
                            <button
                              id={`contact-delete-${contact.id}`}
                              type="button"
                              onClick={() => setConfirmDeleteId(contact.id)}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>{t('contact.deleteAction')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
