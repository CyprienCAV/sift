const KEYS = {
  presets: 'sift_standalone_presets_v1',
  contacts: 'sift_standalone_contacts_v1',
  history: 'sift_standalone_history_v1',
  workflows: 'sift_standalone_workflows_v1',
  settings: 'sift_standalone_settings_v1',
};

const memoryFallback = new Map();

function nowIso() {
  return new Date().toISOString();
}

function readJson(key, seedFactory) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) {
      return JSON.parse(raw);
    }
  } catch {
    if (memoryFallback.has(key)) {
      return memoryFallback.get(key);
    }
  }

  const seeded = typeof seedFactory === 'function' ? seedFactory() : seedFactory;
  writeJson(key, seeded);
  return seeded;
}

function writeJson(key, value) {
  memoryFallback.set(key, value);
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota / private browsing errors gracefully
  }
}

function nextId(items) {
  if (!Array.isArray(items) || items.length === 0) return 1;
  return items.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}

function defaultPresets() {
  const ts = nowIso();
  return [
    {
      id: 1,
      name: 'Web Léger (JPG 75%)',
      target_format: 'jpg',
      quality: 75,
      as_zip: 0,
      description: 'Compression rapide pour publication web et envoi léger',
      created_at: ts,
    },
    {
      id: 2,
      name: 'Archive Document (PDF)',
      target_format: 'pdf',
      quality: 85,
      as_zip: 0,
      description: 'Export PDF propre prêt pour partage ou archivage',
      created_at: ts,
    },
  ];
}

function defaultWorkflows() {
  const ts = nowIso();
  return [
    {
      id: 1,
      name: 'Pack Web Ultra-Léger',
      description:
        'Convertit vos images en WebP 80 %, redimensionne à 1920 px max, purge EXIF et empaquette en ZIP.',
      target_format: 'webp',
      quality: 80,
      max_width: 1920,
      max_height: null,
      strip_metadata: 1,
      rename_pattern: '{date}_{name}_{index}',
      merge_pdf: 0,
      as_zip: 1,
      created_at: ts,
      updated_at: ts,
    },
    {
      id: 2,
      name: 'Dossier Admin PDF',
      description: 'Fusionne vos images et PDF en un document PDF unique sans métadonnées.',
      target_format: 'pdf',
      quality: 85,
      max_width: null,
      max_height: null,
      strip_metadata: 1,
      rename_pattern: 'dossier_{date}',
      merge_pdf: 1,
      as_zip: 0,
      created_at: ts,
      updated_at: ts,
    },
  ];
}

// --- Performance Settings ---

export function getCpuCount() {
  if (typeof navigator !== 'undefined' && Number.isFinite(navigator.hardwareConcurrency)) {
    return Math.max(1, Math.floor(navigator.hardwareConcurrency));
  }
  return 4;
}

export function buildPerformanceConfig(profile) {
  const cpuCount = getCpuCount();
  const normalized = ['eco', 'normal', 'turbo'].includes(profile) ? profile : 'normal';

  if (normalized === 'eco') {
    return {
      performanceProfile: 'eco',
      concurrency: 1,
      ffmpegThreads: 1,
      cpuCount,
    };
  }
  if (normalized === 'turbo') {
    return {
      performanceProfile: 'turbo',
      concurrency: Math.max(2, cpuCount),
      ffmpegThreads: 0,
      cpuCount,
    };
  }
  return {
    performanceProfile: 'normal',
    concurrency: 2,
    ffmpegThreads: Math.max(1, Math.floor(cpuCount / 2)),
    cpuCount,
  };
}

export function getStoredPerformanceSettings() {
  const data = readJson(KEYS.settings, () => ({ performanceProfile: 'normal' }));
  return buildPerformanceConfig(data?.performanceProfile);
}

export function savePerformanceSettings(profile) {
  if (!['eco', 'normal', 'turbo'].includes(profile)) {
    throw new Error('Profil de performance invalide (eco, normal ou turbo attendu).');
  }
  writeJson(KEYS.settings, { performanceProfile: profile, updated_at: nowIso() });
  return buildPerformanceConfig(profile);
}

// --- Presets CRUD ---

export function listPresets() {
  return readJson(KEYS.presets, defaultPresets);
}

export function createPreset(payload) {
  const items = listPresets();
  const name = String(payload?.name || '').trim();
  if (!name) throw new Error('Le nom du preset est requis.');

  const created = {
    id: nextId(items),
    name,
    target_format: String(payload?.target_format || 'jpg').toLowerCase(),
    quality: Math.max(10, Math.min(100, Number(payload?.quality ?? 80))),
    as_zip: payload?.as_zip ? 1 : 0,
    description: String(payload?.description || '').trim(),
    created_at: nowIso(),
  };

  const next = [created, ...items];
  writeJson(KEYS.presets, next);
  return created;
}

export function updatePreset(id, payload) {
  const items = listPresets();
  const numericId = Number(id);
  const index = items.findIndex((p) => Number(p.id) === numericId);
  if (index === -1) throw new Error('Preset introuvable.');

  const current = items[index];
  const updated = {
    ...current,
    name: payload?.name !== undefined ? String(payload.name).trim() || current.name : current.name,
    target_format:
      payload?.target_format !== undefined
        ? String(payload.target_format).toLowerCase()
        : current.target_format,
    quality:
      payload?.quality !== undefined
        ? Math.max(10, Math.min(100, Number(payload.quality)))
        : current.quality,
    as_zip: payload?.as_zip !== undefined ? (payload.as_zip ? 1 : 0) : current.as_zip,
    description:
      payload?.description !== undefined ? String(payload.description).trim() : current.description,
  };

  const next = [...items];
  next[index] = updated;
  writeJson(KEYS.presets, next);
  return updated;
}

export function deletePreset(id) {
  const items = listPresets();
  const numericId = Number(id);
  const next = items.filter((p) => Number(p.id) !== numericId);
  writeJson(KEYS.presets, next);
  return { deleted: true, id: numericId };
}

// --- Contacts CRUD ---

export function listContacts(status) {
  const items = readJson(KEYS.contacts, () => []);
  if (status && status !== 'all') {
    return items.filter((c) => c.status === status);
  }
  return items;
}

export function createContact(payload) {
  const items = readJson(KEYS.contacts, () => []);
  const created = {
    id: nextId(items),
    name: String(payload?.name || '').trim(),
    email: String(payload?.email || '').trim(),
    subject: String(payload?.subject || '').trim(),
    message: String(payload?.message || '').trim(),
    status: 'nouveau',
    created_at: nowIso(),
  };

  const next = [created, ...items];
  writeJson(KEYS.contacts, next);
  return created;
}

export function updateContact(id, payload) {
  const items = readJson(KEYS.contacts, () => []);
  const numericId = Number(id);
  const index = items.findIndex((c) => Number(c.id) === numericId);
  if (index === -1) throw new Error('Fiche contact introuvable.');

  const current = items[index];
  const nextStatus = ['nouveau', 'en_cours', 'traite'].includes(payload?.status)
    ? payload.status
    : current.status;

  const updated = {
    ...current,
    name: payload?.name !== undefined ? String(payload.name).trim() : current.name,
    email: payload?.email !== undefined ? String(payload.email).trim() : current.email,
    subject: payload?.subject !== undefined ? String(payload.subject).trim() : current.subject,
    message: payload?.message !== undefined ? String(payload.message).trim() : current.message,
    status: nextStatus,
  };

  const next = [...items];
  next[index] = updated;
  writeJson(KEYS.contacts, next);
  return updated;
}

export function deleteContact(id) {
  const items = readJson(KEYS.contacts, () => []);
  const numericId = Number(id);
  const next = items.filter((c) => Number(c.id) !== numericId);
  writeJson(KEYS.contacts, next);
  return { deleted: true, id: numericId };
}

// --- History & Stats ---

export function listHistory(limit = 50) {
  const items = readJson(KEYS.history, () => []);
  const max = Math.max(1, Number(limit) || 50);
  return items.slice(0, max);
}

export function recordHistoryEntry({
  fileCount,
  sourceFormats,
  targetFormat,
  originalSize,
  outputSize,
  asZip,
}) {
  const items = readJson(KEYS.history, () => []);
  const orig = Math.max(0, Number(originalSize) || 0);
  const out = Math.max(0, Number(outputSize) || 0);
  const entry = {
    id: nextId(items),
    file_count: Math.max(1, Number(fileCount) || 1),
    source_formats: Array.isArray(sourceFormats)
      ? Array.from(new Set(sourceFormats)).join(',')
      : String(sourceFormats || ''),
    target_format: String(targetFormat || ''),
    original_size: orig,
    output_size: out,
    saved_bytes: orig - out,
    as_zip: asZip ? 1 : 0,
    created_at: nowIso(),
  };

  const next = [entry, ...items].slice(0, 200);
  writeJson(KEYS.history, next);
  return entry;
}

export function getHistoryStats() {
  const items = readJson(KEYS.history, () => []);
  return items.reduce(
    (acc, entry) => {
      acc.totalConversions += 1;
      acc.totalFiles += Number(entry.file_count) || 0;
      acc.totalOriginalBytes += Number(entry.original_size) || 0;
      acc.totalOutputBytes += Number(entry.output_size) || 0;
      acc.totalSavedBytes += Number(entry.saved_bytes) || 0;
      return acc;
    },
    {
      totalConversions: 0,
      totalFiles: 0,
      totalOriginalBytes: 0,
      totalOutputBytes: 0,
      totalSavedBytes: 0,
    },
  );
}

export function deleteHistoryEntry(id) {
  const items = readJson(KEYS.history, () => []);
  const numericId = Number(id);
  const next = items.filter((e) => Number(e.id) !== numericId);
  writeJson(KEYS.history, next);
  return { deleted: true, id: numericId };
}

export function clearHistory() {
  writeJson(KEYS.history, []);
  return { cleared: true };
}

// --- Workflows (Chained Pipelines) CRUD ---

export function listWorkflows() {
  return readJson(KEYS.workflows, defaultWorkflows);
}

export function getWorkflowById(id) {
  const numericId = Number(id);
  return listWorkflows().find((w) => Number(w.id) === numericId) || null;
}

export function createWorkflow(payload) {
  const items = listWorkflows();
  const name = String(payload?.name || '').trim();
  if (!name) throw new Error('Le nom du pipeline est requis.');
  const ts = nowIso();

  const created = {
    id: nextId(items),
    name,
    description: String(payload?.description || '').trim(),
    target_format: String(payload?.target_format || 'webp').toLowerCase(),
    quality: Math.max(10, Math.min(100, Number(payload?.quality ?? 80))),
    max_width: payload?.max_width ? Math.max(1, Number(payload.max_width)) : null,
    max_height: payload?.max_height ? Math.max(1, Number(payload.max_height)) : null,
    strip_metadata: payload?.strip_metadata === 0 || payload?.strip_metadata === false ? 0 : 1,
    rename_pattern: String(payload?.rename_pattern || '').trim(),
    merge_pdf: payload?.merge_pdf ? 1 : 0,
    as_zip: payload?.as_zip ? 1 : 0,
    created_at: ts,
    updated_at: ts,
  };

  const next = [created, ...items];
  writeJson(KEYS.workflows, next);
  return created;
}

export function updateWorkflow(id, payload) {
  const items = listWorkflows();
  const numericId = Number(id);
  const index = items.findIndex((w) => Number(w.id) === numericId);
  if (index === -1) throw new Error('Pipeline introuvable.');

  const current = items[index];
  const updated = {
    ...current,
    name: payload?.name !== undefined ? String(payload.name).trim() || current.name : current.name,
    description:
      payload?.description !== undefined ? String(payload.description).trim() : current.description,
    target_format:
      payload?.target_format !== undefined
        ? String(payload.target_format).toLowerCase()
        : current.target_format,
    quality:
      payload?.quality !== undefined
        ? Math.max(10, Math.min(100, Number(payload.quality)))
        : current.quality,
    max_width:
      payload?.max_width !== undefined
        ? payload.max_width
          ? Math.max(1, Number(payload.max_width))
          : null
        : current.max_width,
    max_height:
      payload?.max_height !== undefined
        ? payload.max_height
          ? Math.max(1, Number(payload.max_height))
          : null
        : current.max_height,
    strip_metadata:
      payload?.strip_metadata !== undefined
        ? payload.strip_metadata
          ? 1
          : 0
        : current.strip_metadata,
    rename_pattern:
      payload?.rename_pattern !== undefined
        ? String(payload.rename_pattern).trim()
        : current.rename_pattern,
    merge_pdf: payload?.merge_pdf !== undefined ? (payload.merge_pdf ? 1 : 0) : current.merge_pdf,
    as_zip: payload?.as_zip !== undefined ? (payload.as_zip ? 1 : 0) : current.as_zip,
    updated_at: nowIso(),
  };

  const next = [...items];
  next[index] = updated;
  writeJson(KEYS.workflows, next);
  return updated;
}

export function deleteWorkflow(id) {
  const items = listWorkflows();
  const numericId = Number(id);
  const next = items.filter((w) => Number(w.id) !== numericId);
  writeJson(KEYS.workflows, next);
  return { deleted: true, id: numericId };
}
