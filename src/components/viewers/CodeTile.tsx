import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Save,
  FolderOpen,
  FilePlus,
  Trash2,
  Download,
  Upload,
  FolderInput,
  FileArchive,
  Copy,
  Pencil,
  Check,
  X,
  Plus,
  Loader2,
  Clock,
  Cpu,
  Terminal,
  Link2,
  ArrowLeft,
  ExternalLink,
  Eye,
  Maximize2,
  Minimize2,
  RotateCcw,
  Trash,
  Keyboard,
} from 'lucide-react';
import type { CodeFileMeta, Tile } from '../../types';
import { useWorkspaceStore } from '../../store/useWorkspace';
import { useThemeStore } from '../../store/useTheme';
import { deleteFileBlob, getFileBlob, saveFileBlob } from '../../utils/db';
import {
  CODE_LANGUAGES,
  CODE_LANGUAGE_GROUPS,
  detectLanguageFromFilename,
  getFileBadge,
  getLanguageSpec,
  getMonacoLanguageForFile,
  sanitizeRelativeCodePath,
  type CodeLanguage,
} from '../../utils/codeLanguages';
import {
  buildInteractiveTranscript,
  codeNeedsStdin,
  extractInputPrompts,
  type ConsolePrompt,
} from '../../utils/codeConsole';
import { createZipBlob } from '../../utils/codeZip';
import { getOnlineGdbEmbedUrl } from '../../utils/urlHelper';

const MonacoEditor = lazy(() => import('@monaco-editor/react'));

type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';
type OutputTab = 'console' | 'preview';

interface RunResult {
  engine?: 'judge0' | 'godbolt' | 'wandbox' | 'sandbox';
  status: string;
  statusId?: number;
  stdout: string;
  stderr: string;
  compileOutput: string;
  time: string | null;
  memory: string | null;
  truncated?: boolean;
  error?: string;
  isError?: boolean;
}

const runJavaScriptInSandbox = (sourceCode: string, stdin: string): Promise<RunResult> => {
  return new Promise((resolve) => {
    const token = `js-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const startedAt = performance.now();
    const iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts'); // Strictly NO allow-same-origin
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.pointerEvents = 'none';
    iframe.style.opacity = '0';

    let settled = false;
    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timer);
      iframe.remove();
    };

    const finish = (result: RunResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow) return;
      const data = event.data;
      if (!data || data.token !== token) return;
      const elapsedSec = ((performance.now() - startedAt) / 1000).toFixed(2);
      const stdout = typeof data.stdout === 'string' ? data.stdout : '';
      const stderr = typeof data.stderr === 'string' ? data.stderr : '';
      const hasErr = Boolean(data.hasError);
      finish({
        engine: 'sandbox',
        status: hasErr ? 'Runtime Error' : 'Accepted',
        statusId: hasErr ? 11 : 3,
        stdout,
        stderr,
        compileOutput: '',
        time: `${elapsedSec}s`,
        memory: null,
        isError: hasErr,
      });
    };

    const timer = window.setTimeout(() => {
      finish({
        engine: 'sandbox',
        status: 'Time Limit Exceeded',
        statusId: 5,
        stdout: '',
        stderr: 'JavaScript execution exceeded the 5s local sandbox limit.',
        compileOutput: '',
        time: '5.00s',
        memory: null,
        isError: true,
      });
    }, 5000);

    window.addEventListener('message', onMessage);

    const safeCode = JSON.stringify(sourceCode).replace(/<\/script/gi, '<\\/script');
    const safeStdin = JSON.stringify(stdin).replace(/<\/script/gi, '<\\/script');

    iframe.srcdoc = `<!doctype html><html><body><script>
      (function () {
        var token = ${JSON.stringify(token)};
        var out = [];
        var err = [];
        var hasError = false;
        function fmt(args) {
          return Array.prototype.slice.call(args).map(function (a) {
            if (typeof a === 'string') return a;
            try { return JSON.stringify(a, null, 2); } catch (_) { return String(a); }
          }).join(' ');
        }
        console.log = function () { out.push(fmt(arguments)); };
        console.info = console.log;
        console.warn = function () { err.push('[warn] ' + fmt(arguments)); };
        console.error = function () { hasError = true; err.push(fmt(arguments)); };
        var stdinLines = (${safeStdin}).split(/\\r?\\n/);
        var stdinIdx = 0;
        window.prompt = function () { return stdinIdx < stdinLines.length ? stdinLines[stdinIdx++] : ''; };
        function send() {
          parent.postMessage({ token: token, stdout: out.join('\\n'), stderr: err.join('\\n'), hasError: hasError }, '*');
        }
        try {
          var fn = new Function(${safeCode});
          var res = fn();
          if (res && typeof res.then === 'function') {
            res.then(send, function (e) { hasError = true; err.push(e && e.stack ? e.stack : String(e)); send(); });
          } else {
            send();
          }
        } catch (e) {
          hasError = true;
          err.push(e && e.stack ? e.stack : String(e));
          send();
        }
      })();
    <\/script></body></html>`;

    document.body.appendChild(iframe);
  });
};

const getBlobKey = (tileId: string, fileId: string) => `code-file-${tileId}-${fileId}`;

const makeFileId = () => `cf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const IGNORED_REPO_SEGMENTS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.vercel',
  '__pycache__',
  '.cache',
  'coverage',
  '.idea',
  '.vscode',
]);

const BINARY_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'tiff',
  'mp3', 'mp4', 'wav', 'ogg', 'webm', 'mov', 'avi',
  'zip', 'tar', 'gz', 'rar', '7z',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
  'woff', 'woff2', 'ttf', 'otf', 'eot',
  'exe', 'dll', 'so', 'dylib', 'bin', 'class', 'jar', 'o', 'pyc', 'wasm',
]);

const MAX_IMPORT_FILES = 50;
const MAX_IMPORT_FILE_BYTES = 512 * 1024;
const MAX_IMPORT_TOTAL_BYTES = 5 * 1024 * 1024;

const isLikelyBinaryFile = (name: string): boolean => {
  const base = name.split('/').pop() || name;
  if (base === '.DS_Store' || base === 'Thumbs.db') return true;
  const dot = base.lastIndexOf('.');
  if (dot <= 0) return false;
  return BINARY_EXTENSIONS.has(base.slice(dot + 1).toLowerCase());
};

const shouldSkipRepoPath = (relPath: string): boolean =>
  relPath.split('/').some((seg) => IGNORED_REPO_SEGMENTS.has(seg));

const splitDirAndName = (relPath: string): { dir: string; base: string } => {
  const idx = relPath.lastIndexOf('/');
  if (idx === -1) return { dir: '', base: relPath };
  return { dir: relPath.slice(0, idx + 1), base: relPath.slice(idx + 1) };
};

const ensureUniquePath = (desired: string, existingLower: Set<string>): string => {
  if (!existingLower.has(desired.toLowerCase())) return desired;
  const { dir, base } = splitDirAndName(desired);
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : '';
  for (let n = 2; n < 200; n++) {
    const candidate = `${dir}${stem}-${n}${ext}`;
    if (!existingLower.has(candidate.toLowerCase())) return candidate;
  }
  return `${dir}${stem}-${Date.now().toString(36).slice(-4)}${ext}`;
};

const escapeRegExp = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildWebSrcDoc = (
  activeFile: CodeFileMeta | undefined,
  files: CodeFileMeta[],
  contents: Record<string, string>
): string => {
  const htmlFile =
    (activeFile && /\.html?$/i.test(activeFile.name) ? activeFile : undefined) ||
    files.find((f) => /\.html?$/i.test(f.name));

  let html = htmlFile ? contents[htmlFile.id] ?? '' : '';
  const cssFiles = files.filter((f) => /\.css$/i.test(f.name));
  const jsFiles = files.filter((f) => /\.(m?js)$/i.test(f.name));

  const usedCss = new Set<string>();
  const usedJs = new Set<string>();

  if (html) {
    for (const cssFile of cssFiles) {
      const pattern = new RegExp(
        `<link[^>]+href=["'](?:\\./)?${escapeRegExp(cssFile.name)}["'][^>]*>`,
        'i'
      );
      if (pattern.test(html)) {
        const css = contents[cssFile.id] ?? '';
        html = html.replace(pattern, () => `<style>\n${css}\n</style>`);
        usedCss.add(cssFile.id);
      }
    }
    for (const jsFile of jsFiles) {
      const pattern = new RegExp(
        `<script[^>]+src=["'](?:\\./)?${escapeRegExp(jsFile.name)}["'][^>]*>\\s*</script>`,
        'i'
      );
      if (pattern.test(html)) {
        const js = (contents[jsFile.id] ?? '').replace(/<\/script>/gi, '<\\/script>');
        html = html.replace(pattern, () => `<script>\n${js}\n</script>`);
        usedJs.add(jsFile.id);
      }
    }
  } else {
    html = '<!doctype html><html><head><meta charset="UTF-8" /></head><body></body></html>';
  }

  const extraCss = cssFiles
    .filter((f) => !usedCss.has(f.id))
    .map((f) => `<style>\n${contents[f.id] ?? ''}\n</style>`)
    .join('\n');

  const extraJs = jsFiles
    .filter((f) => !usedJs.has(f.id))
    .map((f) => {
      const js = (contents[f.id] ?? '').replace(/<\/script>/gi, '<\\/script>');
      return `<script>\n${js}\n</script>`;
    })
    .join('\n');

  if (extraCss) {
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, () => `${extraCss}\n</head>`);
    } else {
      html = `${extraCss}\n${html}`;
    }
  }
  if (extraJs) {
    if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, () => `${extraJs}\n</body>`);
    } else {
      html = `${html}\n${extraJs}`;
    }
  }

  return html;
};

interface CodeTileProps {
  tile: Tile;
}

export const CodeTile: React.FC<CodeTileProps> = ({ tile }) => {
  const updateTileSettings = useWorkspaceStore((s) => s.updateTileSettings);
  const { activeThemeId, themes } = useThemeStore();

  const isLightTheme = useMemo(() => {
    const active = themes.find((t) => t.id === activeThemeId) || themes[0];
    if (!active) return false;
    return (
      active.id === 'clean-light' ||
      active.colors.bg.toLowerCase() === '#ffffff' ||
      active.colors.bg.toLowerCase() === '#fafafa'
    );
  }, [activeThemeId, themes]);

  const codeLanguage: CodeLanguage = tile.settings.codeLanguage || 'python';
  const files: CodeFileMeta[] = tile.settings.codeFiles || [];
  const activeFileId = tile.settings.activeCodeFileId || files[0]?.id || '';
  const activeFile = files.find((f) => f.id === activeFileId) || files[0];
  const onlineGdbUrl = tile.settings.onlineGdbUrl || '';

  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [loadedIds, setLoadedIds] = useState<Record<string, boolean>>({});
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [showExplorer, setShowExplorer] = useState(true);
  const [creatingFile, setCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);

  const [stdin, setStdin] = useState('');
  const [lastUsedStdin, setLastUsedStdin] = useState('');
  const [lastUsedPrompts, setLastUsedPrompts] = useState<ConsolePrompt[]>([]);
  const [showBatchInput, setShowBatchInput] = useState(false);
  const [awaitingInput, setAwaitingInput] = useState(false);
  const [interactivePrompts, setInteractivePrompts] = useState<ConsolePrompt[]>([]);
  const [promptValues, setPromptValues] = useState<string[]>([]);
  const [promptDraft, setPromptDraft] = useState('');
  const [consoleHeight, setConsoleHeight] = useState(210);
  const [outputTab, setOutputTab] = useState<OutputTab>(codeLanguage === 'web' ? 'preview' : 'console');
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [webSrcDoc, setWebSrcDoc] = useState<string | null>(null);
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const inlinePromptInputRef = useRef<HTMLInputElement>(null);
  const consoleScrollRef = useRef<HTMLDivElement>(null);
  const batchStdinRef = useRef<HTMLTextAreaElement>(null);

  const [showEmbedForm, setShowEmbedForm] = useState(false);
  const [embedInput, setEmbedInput] = useState(onlineGdbUrl);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [embedMode, setEmbedMode] = useState<boolean>(Boolean(onlineGdbUrl));

  // Open slide tabs (multi-language simultaneous tabs)
  const [openTabIds, setOpenTabIds] = useState<string[]>(() => {
    const initial = files.slice(0, 12).map((f) => f.id);
    if (activeFile && !initial.includes(activeFile.id)) initial.push(activeFile.id);
    return initial;
  });

  // Import / Export UI state
  const [importMenuOpen, setImportMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [showLinkImportForm, setShowLinkImportForm] = useState(false);
  const [linkImportInput, setLinkImportInput] = useState('');
  const [isImportingLink, setIsImportingLink] = useState(false);
  const [importNotice, setImportNotice] = useState<{
    message: string;
    isError?: boolean;
    canEmbedUrl?: string;
  } | null>(null);
  const [showExportAsForm, setShowExportAsForm] = useState(false);
  const [exportAsFilename, setExportAsFilename] = useState('');
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const importMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const dirtyRef = useRef<Set<string>>(new Set());
  const contentsRef = useRef<Record<string, string>>({});
  const filesRef = useRef<CodeFileMeta[]>(files);
  const activeFileRef = useRef<CodeFileMeta | undefined>(activeFile);
  const saveTimerRef = useRef<number | null>(null);
  const initDoneRef = useRef(false);

  // Keep active file open as a slide tab and drop deleted IDs
  useEffect(() => {
    setOpenTabIds((prev) => {
      const validIds = new Set(files.map((f) => f.id));
      const next = prev.filter((id) => validIds.has(id));
      if (activeFile?.id && !next.includes(activeFile.id)) {
        next.push(activeFile.id);
      }
      if (next.length === prev.length && next.every((id, i) => id === prev[i])) return prev;
      return next;
    });
  }, [activeFile?.id, files]);

  // Dismiss import/export menus on outside click or Escape
  useEffect(() => {
    if (!importMenuOpen && !exportMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (importMenuOpen && importMenuRef.current && !importMenuRef.current.contains(e.target as Node)) {
        setImportMenuOpen(false);
      }
      if (exportMenuOpen && exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setImportMenuOpen(false);
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [importMenuOpen, exportMenuOpen]);

  useEffect(() => {
    contentsRef.current = fileContents;
  }, [fileContents]);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    activeFileRef.current = activeFile;
  }, [activeFile]);

  // Seed a starter file if tile has no code files yet
  useEffect(() => {
    if (initDoneRef.current) return;
    if (files.length > 0) {
      initDoneRef.current = true;
      return;
    }
    initDoneRef.current = true;
    const spec = getLanguageSpec(codeLanguage);
    const id = makeFileId();
    const initialMeta: CodeFileMeta = {
      id,
      name: spec.defaultFilename,
      language: spec.id,
      updatedAt: Date.now(),
    };
    const starter = spec.starterCode;
    contentsRef.current[id] = starter;
    setFileContents((prev) => ({ ...prev, [id]: starter }));
    setLoadedIds((prev) => ({ ...prev, [id]: true }));
    updateTileSettings(tile.id, {
      codeLanguage: spec.id,
      codeFiles: [initialMeta],
      activeCodeFileId: id,
    });
    saveFileBlob(getBlobKey(tile.id, id), new Blob([starter], { type: 'text/plain;charset=utf-8' })).catch(
      () => setSaveStatus('error')
    );
  }, [codeLanguage, files.length, tile.id, updateTileSettings]);

  // Load file contents from per-profile IndexedDB when files appear
  useEffect(() => {
    let cancelled = false;
    const toLoad = files.filter((f) => !loadedIds[f.id]);
    if (toLoad.length === 0) return;

    (async () => {
      const nextContents: Record<string, string> = {};
      const nextLoaded: Record<string, boolean> = {};
      for (const meta of toLoad) {
        try {
          const blob = await getFileBlob(getBlobKey(tile.id, meta.id));
          if (blob) {
            nextContents[meta.id] = await blob.text();
          } else {
            nextContents[meta.id] = contentsRef.current[meta.id] ?? '';
          }
        } catch {
          nextContents[meta.id] = contentsRef.current[meta.id] ?? '';
        }
        nextLoaded[meta.id] = true;
      }
      if (!cancelled) {
        setFileContents((prev) => ({ ...prev, ...nextContents }));
        setLoadedIds((prev) => ({ ...prev, ...nextLoaded }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [files, loadedIds, tile.id]);

  // Persist all dirty files immediately into IndexedDB
  const flushDirtyFiles = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const dirtyIds = Array.from(dirtyRef.current);
    if (dirtyIds.length === 0) return;

    setSaveStatus('saving');
    try {
      const updatedAt = Date.now();
      for (const fid of dirtyIds) {
        const text = contentsRef.current[fid] ?? '';
        await saveFileBlob(getBlobKey(tile.id, fid), new Blob([text], { type: 'text/plain;charset=utf-8' }));
        dirtyRef.current.delete(fid);
      }
      const latestFiles = filesRef.current.map((f) =>
        dirtyIds.includes(f.id) ? { ...f, updatedAt } : f
      );
      updateTileSettings(tile.id, { codeFiles: latestFiles });
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  }, [tile.id, updateTileSettings]);

  const scheduleAutoSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    setSaveStatus('unsaved');
    saveTimerRef.current = window.setTimeout(() => {
      void flushDirtyFiles();
    }, 600);
  }, [flushDirtyFiles]);

  // Flush on global save event (Backup, logout, pagehide, auto-resume) and unmount
  useEffect(() => {
    const onFlush = () => {
      void flushDirtyFiles();
    };
    window.addEventListener('genztv:flush-save', onFlush);
    window.addEventListener('pagehide', onFlush);
    return () => {
      window.removeEventListener('genztv:flush-save', onFlush);
      window.removeEventListener('pagehide', onFlush);
      void flushDirtyFiles();
    };
  }, [flushDirtyFiles]);

  const handleCodeChange = useCallback(
    (value: string | undefined) => {
      const current = activeFileRef.current;
      if (!current) return;
      const next = value ?? '';
      contentsRef.current[current.id] = next;
      setFileContents((prev) => ({ ...prev, [current.id]: next }));
      dirtyRef.current.add(current.id);
      scheduleAutoSave();
    },
    [scheduleAutoSave]
  );

  const handleLanguageChange = useCallback(
    async (lang: CodeLanguage) => {
      await flushDirtyFiles();
      const spec = getLanguageSpec(lang);
      if (lang === 'web') {
        setOutputTab('preview');
      } else if (outputTab === 'preview') {
        setOutputTab('console');
      }

      const existingMatch = filesRef.current.find((f) => detectLanguageFromFilename(f.name) === lang);
      if (existingMatch) {
        updateTileSettings(tile.id, {
          codeLanguage: lang,
          activeCodeFileId: existingMatch.id,
        });
        return;
      }

      const current = activeFileRef.current;
      const detected = current ? detectLanguageFromFilename(current.name) : null;
      if (detected !== lang) {
        const id = makeFileId();
        let fileName = spec.defaultFilename;
        if (filesRef.current.some((f) => f.name.toLowerCase() === fileName.toLowerCase())) {
          const dot = fileName.lastIndexOf('.');
          fileName =
            dot > 0
              ? `${fileName.slice(0, dot)}-${Date.now().toString(36).slice(-3)}${fileName.slice(dot)}`
              : `${fileName}-${Date.now().toString(36).slice(-3)}`;
        }
        const meta: CodeFileMeta = {
          id,
          name: fileName,
          language: lang,
          updatedAt: Date.now(),
        };
        const starter = spec.starterCode;
        contentsRef.current[id] = starter;
        setFileContents((prev) => ({ ...prev, [id]: starter }));
        setLoadedIds((prev) => ({ ...prev, [id]: true }));
        updateTileSettings(tile.id, {
          codeLanguage: lang,
          codeFiles: [...filesRef.current, meta],
          activeCodeFileId: id,
        });
        void saveFileBlob(
          getBlobKey(tile.id, id),
          new Blob([starter], { type: 'text/plain;charset=utf-8' })
        );
      } else {
        updateTileSettings(tile.id, { codeLanguage: lang });
      }
    },
    [flushDirtyFiles, outputTab, tile.id, updateTileSettings]
  );

  const handleCreateFile = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const raw = sanitizeRelativeCodePath(newFileName);
      setFileError(null);
      if (!raw) {
        if (newFileName.trim()) setFileError('Invalid path (avoid .., :, *, ?, ", <, >, |).');
        return;
      }
      if (filesRef.current.some((f) => f.name.toLowerCase() === raw.toLowerCase())) {
        setFileError('A file with that path already exists.');
        return;
      }

      const detected = detectLanguageFromFilename(raw);
      const isSiblingWebAsset =
        codeLanguage === 'web' && /\.(html?|css|m?js)$/i.test(raw);
      const lang: string = isSiblingWebAsset ? 'web' : detected || 'custom';
      const starter =
        /\.css$/i.test(raw)
          ? '/* Styles */\nbody {\n  font-family: system-ui, sans-serif;\n}\n'
          : /\.js$/i.test(raw) && isSiblingWebAsset
          ? '// Browser script\nconsole.log("Loaded");\n'
          : detected
          ? getLanguageSpec(detected).starterCode
          : '';

      const id = makeFileId();
      const meta: CodeFileMeta = { id, name: raw, language: lang, updatedAt: Date.now() };
      contentsRef.current[id] = starter;
      setFileContents((prev) => ({ ...prev, [id]: starter }));
      setLoadedIds((prev) => ({ ...prev, [id]: true }));
      setOpenTabIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      updateTileSettings(tile.id, {
        codeFiles: [...filesRef.current, meta],
        activeCodeFileId: id,
        ...(!isSiblingWebAsset && detected ? { codeLanguage: detected } : {}),
      });
      setNewFileName('');
      setCreatingFile(false);
      await saveFileBlob(getBlobKey(tile.id, id), new Blob([starter], { type: 'text/plain;charset=utf-8' }));
    },
    [codeLanguage, newFileName, tile.id, updateTileSettings]
  );

  const handleRenameSubmit = useCallback(
    (fileId: string) => {
      const trimmed = renameValue.trim();
      setFileError(null);
      if (!trimmed) {
        setRenamingId(null);
        return;
      }
      const raw = sanitizeRelativeCodePath(trimmed);
      if (!raw) {
        setFileError('Invalid characters in file path.');
        return;
      }
      if (filesRef.current.some((f) => f.id !== fileId && f.name.toLowerCase() === raw.toLowerCase())) {
        setFileError('Another file already uses that path.');
        return;
      }
      const detected = detectLanguageFromFilename(raw);
      const updated = filesRef.current.map((f) =>
        f.id === fileId
          ? { ...f, name: raw, language: detected || f.language, updatedAt: Date.now() }
          : f
      );
      updateTileSettings(tile.id, { codeFiles: updated });
      setRenamingId(null);
    },
    [renameValue, tile.id, updateTileSettings]
  );

  const ingestImportedFiles = useCallback(
    async (
      incoming: Array<{ name: string; content: string }>,
      skippedCount = 0,
      sourceLabel = 'device'
    ) => {
      if (incoming.length === 0) {
        setImportNotice({
          message:
            skippedCount > 0
              ? `Skipped ${skippedCount} ignored/binary/oversized file(s). No text code files found.`
              : 'No readable code files were found to import.',
          isError: true,
        });
        return;
      }

      await flushDirtyFiles();
      const existingLower = new Set(filesRef.current.map((f) => f.name.toLowerCase()));
      const newMetas: CodeFileMeta[] = [];
      const newContents: Record<string, string> = {};
      const newLoaded: Record<string, boolean> = {};
      const now = Date.now();

      for (const item of incoming) {
        const sanitized = sanitizeRelativeCodePath(item.name);
        if (!sanitized) continue;
        const uniquePath = ensureUniquePath(sanitized, existingLower);
        existingLower.add(uniquePath.toLowerCase());
        const detected = detectLanguageFromFilename(uniquePath);
        const id = makeFileId();
        newMetas.push({
          id,
          name: uniquePath,
          language: detected || 'custom',
          updatedAt: now,
        });
        newContents[id] = item.content;
        newLoaded[id] = true;
        contentsRef.current[id] = item.content;
        await saveFileBlob(
          getBlobKey(tile.id, id),
          new Blob([item.content], { type: 'text/plain;charset=utf-8' })
        );
      }

      if (newMetas.length === 0) {
        setImportNotice({ message: 'No valid file paths to import.', isError: true });
        return;
      }

      const firstMeta = newMetas[0];
      const firstDetected = detectLanguageFromFilename(firstMeta.name);
      setFileContents((prev) => ({ ...prev, ...newContents }));
      setLoadedIds((prev) => ({ ...prev, ...newLoaded }));
      setOpenTabIds((prev) => {
        const combined = [...prev, ...newMetas.map((m) => m.id)];
        return combined.slice(-15);
      });
      setEmbedMode(false);
      updateTileSettings(tile.id, {
        codeFiles: [...filesRef.current, ...newMetas],
        activeCodeFileId: firstMeta.id,
        ...(firstDetected ? { codeLanguage: firstDetected } : {}),
      });
      setImportNotice({
        message: `Imported ${newMetas.length} file${newMetas.length === 1 ? '' : 's'} from ${sourceLabel}${
          skippedCount > 0 ? ` (${skippedCount} skipped)` : ''
        }.`,
      });
    },
    [flushDirtyFiles, tile.id, updateTileSettings]
  );

  const readBrowserFiles = useCallback(
    async (fileList: FileList | File[], stripTopFolder = false, sourceLabel = 'device') => {
      const incoming: Array<{ name: string; content: string }> = [];
      let skipped = 0;
      let totalBytes = 0;
      const arr = Array.from(fileList);

      for (const file of arr) {
        if (incoming.length >= MAX_IMPORT_FILES) {
          skipped += arr.length - incoming.length - skipped;
          break;
        }
        const relRaw =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        let rel = relRaw.replace(/\\/g, '/');
        if (stripTopFolder && rel.includes('/')) {
          rel = rel.slice(rel.indexOf('/') + 1);
        }
        if (
          !rel ||
          shouldSkipRepoPath(rel) ||
          isLikelyBinaryFile(rel) ||
          file.size > MAX_IMPORT_FILE_BYTES ||
          totalBytes + file.size > MAX_IMPORT_TOTAL_BYTES
        ) {
          skipped += 1;
          continue;
        }
        try {
          const text = await file.text();
          if (text.includes('\0')) {
            skipped += 1;
            continue;
          }
          totalBytes += file.size;
          incoming.push({ name: rel, content: text });
        } catch {
          skipped += 1;
        }
      }

      await ingestImportedFiles(incoming, skipped, sourceLabel);
    },
    [ingestImportedFiles]
  );

  const handleImportFromLink = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const target = linkImportInput.trim();
      if (!target) return;
      setIsImportingLink(true);
      setImportNotice(null);
      try {
        const res = await fetch('/api/code-import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: target }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 404 || !contentType.includes('application/json')) {
          const maybeEmbed = getOnlineGdbEmbedUrl(target);
          setImportNotice({
            message:
              'The /api/code-import endpoint is not reachable here. Upload the file locally or embed an OnlineGDB link instead.',
            isError: true,
            canEmbedUrl: maybeEmbed || undefined,
          });
          return;
        }
        const data = await res.json();
        if (!res.ok) {
          setImportNotice({
            message: data.error || 'Could not import code from that link.',
            isError: true,
            canEmbedUrl: data.canEmbed && data.embedUrl ? data.embedUrl : undefined,
          });
          return;
        }
        await ingestImportedFiles(data.files || [], 0, data.source || 'link');
        setLinkImportInput('');
        setShowLinkImportForm(false);
      } catch {
        setImportNotice({
          message: 'Network error importing from link. Check your connection or upload the file.',
          isError: true,
        });
      } finally {
        setIsImportingLink(false);
      }
    },
    [ingestImportedFiles, linkImportInput]
  );

  const handleExportCustomFile = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const current = activeFileRef.current;
      if (!current) return;
      const desired = sanitizeRelativeCodePath(exportAsFilename || current.name);
      if (!desired) {
        setImportNotice({ message: 'Enter a valid export filename (e.g. solution.kt).', isError: true });
        return;
      }
      const downloadName = desired.split('/').pop() || desired;
      const content = contentsRef.current[current.id] ?? '';
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setShowExportAsForm(false);
      setImportNotice({ message: `Exported "${downloadName}".` });
    },
    [exportAsFilename]
  );

  const handleExportRepoZip = useCallback(async () => {
    await flushDirtyFiles();
    const list = filesRef.current;
    if (list.length === 0) return;

    const zipEntries: Array<{ path: string; content: string }> = [];
    for (const meta of list) {
      let text = contentsRef.current[meta.id];
      if (text === undefined) {
        const blob = await getFileBlob(getBlobKey(tile.id, meta.id));
        text = blob ? await blob.text() : '';
      }
      zipEntries.push({ path: meta.name, content: text });
    }

    const zipBlob = createZipBlob(zipEntries);
    const safeTitle =
      tile.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'genztv-code';
    const fileName = `${safeTitle}-repo.zip`;
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportMenuOpen(false);
    setImportNotice({ message: `Exported ${zipEntries.length} file(s) to ${fileName}.` });
  }, [flushDirtyFiles, tile.id, tile.title]);

  const handleCopyCurrentFile = useCallback(async () => {
    const current = activeFileRef.current;
    if (!current) return;
    try {
      await navigator.clipboard.writeText(contentsRef.current[current.id] ?? '');
      setImportNotice({ message: `Copied "${current.name}" to clipboard.` });
    } catch {
      setImportNotice({ message: 'Clipboard copy failed.', isError: true });
    }
    setExportMenuOpen(false);
  }, []);

  const handleCloseTab = useCallback(
    (tabId: string) => {
      setOpenTabIds((prev) => {
        const next = prev.filter((id) => id !== tabId);
        if (activeFileRef.current?.id === tabId && next.length > 0) {
          const fallbackId = next[next.length - 1];
          const meta = filesRef.current.find((f) => f.id === fallbackId);
          const detected = meta ? detectLanguageFromFilename(meta.name) : null;
          updateTileSettings(tile.id, {
            activeCodeFileId: fallbackId,
            ...(detected ? { codeLanguage: detected } : {}),
          });
        }
        return next;
      });
    },
    [tile.id, updateTileSettings]
  );

  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingFiles(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) {
      setIsDraggingFiles(false);
    }
  };

  const handleDropFiles = async (e: React.DragEvent) => {
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFiles(false);
    await readBrowserFiles(e.dataTransfer.files, false, 'drag & drop');
  };

  const handleDeleteFile = useCallback(
    async (file: CodeFileMeta) => {
      if (filesRef.current.length <= 1) {
        setFileError('Keep at least one file in this code tile.');
        return;
      }
      if (!window.confirm(`Delete "${file.name}"? This cannot be undone.`)) return;
      dirtyRef.current.delete(file.id);
      const remaining = filesRef.current.filter((f) => f.id !== file.id);
      const nextActive = activeFileRef.current?.id === file.id ? remaining[0]?.id : activeFileRef.current?.id;
      updateTileSettings(tile.id, {
        codeFiles: remaining,
        activeCodeFileId: nextActive,
      });
      await deleteFileBlob(getBlobKey(tile.id, file.id));
    },
    [tile.id, updateTileSettings]
  );

  const handleDownloadFile = useCallback((file: CodeFileMeta) => {
    const content = contentsRef.current[file.id] ?? '';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  const handleRun = useCallback(async (skipInputPrompt = false, stdinOverride?: string) => {
    if (embedMode) return;
    await flushDirtyFiles();

    const current = activeFileRef.current;
    const hasHtml = filesRef.current.some((f) => /\.html?$/i.test(f.name));
    const isWebProjectFile =
      Boolean(current && /\.(html?|css)$/i.test(current.name)) ||
      (codeLanguage === 'web' && hasHtml && Boolean(current && /\.m?js$/i.test(current.name)));
    const detectedForFile = current ? detectLanguageFromFilename(current.name) : null;
    const hasCustomExt =
      Boolean(current && current.name.includes('.') && !isWebProjectFile && !detectedForFile && current.language === 'custom');

    if (hasCustomExt && current) {
      setAwaitingInput(false);
      setRunResult({
        status: 'Edit-Only File',
        stdout: '',
        stderr: `"${current.name}" is saved and syntax-highlighted, and can be exported in any extension or zipped with the repo. To execute code, switch to one of the 25 runnable languages or use Embed Link for an external compiler.`,
        compileOutput: '',
        time: null,
        memory: null,
        isError: false,
      });
      setOutputTab('console');
      return;
    }

    const activeLang: CodeLanguage =
      isWebProjectFile ? 'web' : detectedForFile || codeLanguage;

    if (activeLang === 'web') {
      setAwaitingInput(false);
      const doc = buildWebSrcDoc(current, filesRef.current, contentsRef.current);
      setWebSrcDoc(doc);
      setRunResult({
        engine: 'sandbox',
        status: 'Preview Ready',
        stdout: 'Rendered in isolated sandbox (no same-origin access).',
        stderr: '',
        compileOutput: '',
        time: null,
        memory: null,
      });
      setOutputTab('preview');
      return;
    }

    const sourceCode = current ? contentsRef.current[current.id] ?? '' : '';
    if (!sourceCode.trim()) {
      setAwaitingInput(false);
      setRunResult({
        status: 'Empty File',
        stdout: '',
        stderr: 'Write some code before running.',
        compileOutput: '',
        time: null,
        memory: null,
        isError: true,
      });
      setOutputTab('console');
      return;
    }

    const effectiveStdin = stdinOverride !== undefined ? stdinOverride : stdin;
    const prompts = extractInputPrompts(activeLang, sourceCode);

    // Interactive terminal prompt inside the SAME console window when stdin is empty
    if (
      stdinOverride === undefined &&
      !skipInputPrompt &&
      !showBatchInput &&
      !effectiveStdin.trim() &&
      codeNeedsStdin(activeLang, sourceCode)
    ) {
      const nextPrompts =
        prompts.length > 0 ? prompts : [{ id: 'p-0', label: 'Enter input:' }];
      setInteractivePrompts(nextPrompts);
      setPromptValues([]);
      setPromptDraft('');
      setRunResult(null);
      setAwaitingInput(true);
      setOutputTab('console');
      window.setTimeout(() => inlinePromptInputRef.current?.focus(), 40);
      return;
    }

    setAwaitingInput(false);
    setLastUsedStdin(effectiveStdin);
    setLastUsedPrompts(prompts);
    setOutputTab('console');

    if (activeLang === 'javascript') {
      // Run JS immediately in an isolated browser sandbox (no same-origin access)
      setIsRunning(true);
      try {
        const sandboxRes = await runJavaScriptInSandbox(sourceCode, effectiveStdin);
        setRunResult(sandboxRes);
      } finally {
        setIsRunning(false);
      }
      return;
    }

    setIsRunning(true);
    try {
      const res = await fetch('/api/code-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: activeLang,
          sourceCode,
          stdin: effectiveStdin,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (res.status === 404 || !contentType.includes('application/json')) {
        setRunResult({
          status: 'API Unavailable',
          stdout: '',
          stderr:
            'The /api/code-run endpoint is not running in this environment. Restart "npm run dev" / "npm run preview", deploy to Vercel, or use HTML/CSS/JS or JavaScript locally.',
          compileOutput: '',
          time: null,
          memory: null,
          isError: true,
        });
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setRunResult({
          status: res.status === 503 ? 'Not Configured' : `Error (${res.status})`,
          stdout: '',
          stderr: data.error || 'Failed to execute code.',
          compileOutput: '',
          time: null,
          memory: null,
          isError: true,
        });
        return;
      }

      const hasError = Boolean(data.stderr || data.compileOutput || (data.statusId && data.statusId !== 3));
      setRunResult({
        engine: data.engine,
        status: data.status || 'Completed',
        statusId: data.statusId,
        stdout: data.stdout || '',
        stderr: data.stderr || '',
        compileOutput: data.compileOutput || '',
        time: data.time || null,
        memory: data.memory || null,
        truncated: Boolean(data.truncated),
        isError: hasError,
      });
    } catch {
      setRunResult({
        status: 'Network Error',
        stdout: '',
        stderr: 'Could not reach /api/code-run. Check your connection or try HTML/CSS/JS or JavaScript locally.',
        compileOutput: '',
        time: null,
        memory: null,
        isError: true,
      });
    } finally {
      setIsRunning(false);
    }
  }, [codeLanguage, embedMode, flushDirtyFiles, showBatchInput, stdin]);

  const handleSubmitInlinePrompt = useCallback(
    (forceRunNow = false) => {
      const nextValues = [...promptValues, promptDraft];
      setPromptDraft('');
      if (forceRunNow || nextValues.length >= interactivePrompts.length) {
        const combined = nextValues.join('\n');
        setPromptValues(nextValues);
        setStdin(combined);
        void handleRun(true, combined);
      } else {
        setPromptValues(nextValues);
        window.setTimeout(() => inlinePromptInputRef.current?.focus(), 20);
      }
    },
    [handleRun, interactivePrompts.length, promptDraft, promptValues]
  );

  const handleConsoleResizeStart = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const startY = e.clientY;
      const startHeight = consoleHeight;
      const onMove = (moveEvent: PointerEvent) => {
        const delta = startY - moveEvent.clientY;
        setConsoleHeight(Math.max(120, Math.min(520, startHeight + delta)));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [consoleHeight]
  );

  // Keep latest handlers in refs for Monaco commands
  const runRef = useRef(handleRun);
  const saveRef = useRef(flushDirtyFiles);
  useEffect(() => {
    runRef.current = handleRun;
  }, [handleRun]);
  useEffect(() => {
    saveRef.current = flushDirtyFiles;
  }, [flushDirtyFiles]);

  const handleContainerKeyDown = useCallback((e: React.KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === 's') {
      e.preventDefault();
      e.stopPropagation();
      void saveRef.current();
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      void runRef.current();
    }
  }, []);

  const handleEmbedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setEmbedError(null);
    const normalized = getOnlineGdbEmbedUrl(embedInput);
    if (!normalized) {
      setEmbedError('Paste a valid OnlineGDB link (e.g. onlinegdb.com/edit/ID, /fork/ID, /embed/ID, or /ID).');
      return;
    }
    updateTileSettings(tile.id, { onlineGdbUrl: normalized });
    setEmbedInput(normalized);
    setEmbedMode(true);
    setShowEmbedForm(false);
  };

  const handleClearEmbed = () => {
    updateTileSettings(tile.id, { onlineGdbUrl: '' });
    setEmbedInput('');
    setEmbedMode(false);
    setShowEmbedForm(false);
    setEmbedError(null);
  };

  const currentContent = activeFile ? fileContents[activeFile.id] ?? '' : '';
  const monacoLang = activeFile
    ? getMonacoLanguageForFile(activeFile.name, codeLanguage)
    : getLanguageSpec(codeLanguage).monacoLanguage;

  const isWebMode =
    codeLanguage === 'web' ||
    Boolean(activeFile && /\.(html?|css)$/i.test(activeFile.name));

  const errorText = [runResult?.compileOutput, runResult?.stderr].filter(Boolean).join('\n\n');

  const statusToneClass = !runResult
    ? 'text-aether-muted'
    : runResult.isError
    ? 'text-red-400 bg-red-500/10 border-red-500/30'
    : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';

  return (
    <div
      className="w-full h-full flex flex-col bg-aether-bg text-aether-text overflow-hidden relative"
      onKeyDown={handleContainerKeyDown}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDropFiles(e)}
    >
      {/* Hidden local file & folder pickers */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void readBrowserFiles(e.target.files, false, 'device');
          }
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void readBrowserFiles(e.target.files, true, 'folder');
          }
          e.target.value = '';
        }}
      />

      {/* Drag-and-drop overlay */}
      {isDraggingFiles && (
        <div className="absolute inset-0 z-50 bg-aether-bg/85 backdrop-blur-sm border-2 border-dashed border-aether-primary flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Upload className="w-7 h-7 text-aether-primary" aria-hidden="true" />
          <p className="text-sm font-semibold text-aether-text">Drop code files to import</p>
          <p className="text-xs text-aether-muted">Any language or extension supported</p>
        </div>
      )}

      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-aether-border/50 bg-aether-surface/80 flex-shrink-0 flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0">
          {!embedMode && (
            <button
              type="button"
              onClick={() => setShowExplorer((v) => !v)}
              aria-label={showExplorer ? 'Hide files' : 'Show files'}
              title={showExplorer ? 'Hide file explorer' : 'Show file explorer'}
              className={`p-1.5 rounded-md border text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                showExplorer
                  ? 'bg-aether-text/[0.1] border-aether-border/60 text-aether-text'
                  : 'bg-transparent border-transparent text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          {!embedMode ? (
            <select
              aria-label="Programming language"
              value={codeLanguage}
              onChange={(e) => void handleLanguageChange(e.target.value as CodeLanguage)}
              className="px-2 py-1 rounded-md bg-aether-bg/80 border border-aether-border/60 text-xs font-medium text-aether-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary cursor-pointer max-w-[180px]"
            >
              {CODE_LANGUAGE_GROUPS.map((group) => (
                <optgroup key={group} label={group} className="bg-zinc-900 text-zinc-200">
                  {CODE_LANGUAGES.filter((lang) => lang.group === group).map((lang) => (
                    <option key={lang.id} value={lang.id} className="bg-zinc-900 text-zinc-100">
                      {lang.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          ) : (
            <button
              type="button"
              onClick={() => setEmbedMode(false)}
              className="px-2 py-1 rounded-md border border-aether-border/60 text-xs font-medium text-aether-text hover:bg-aether-text/[0.06] flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              <ArrowLeft className="w-3 h-3" aria-hidden="true" />
              <span>Editor</span>
            </button>
          )}

          {!embedMode && activeFile && (
            <span className="hidden sm:inline text-[11px] font-mono text-aether-muted truncate max-w-[140px]">
              {activeFile.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {!embedMode && (
            <>
              <button
                type="button"
                onClick={() => void flushDirtyFiles()}
                title="Save (Ctrl/Cmd+S)"
                aria-label="Save code file"
                className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                  saveStatus === 'error'
                    ? 'border-red-500/40 text-red-400 bg-red-500/10'
                    : saveStatus === 'unsaved'
                    ? 'border-amber-500/40 text-amber-400 bg-amber-500/10'
                    : 'border-aether-border/50 text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
                }`}
              >
                {saveStatus === 'saving' ? (
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="w-3 h-3" aria-hidden="true" />
                )}
                <span className="hidden md:inline">
                  {saveStatus === 'saving'
                    ? 'Saving...'
                    : saveStatus === 'unsaved'
                    ? 'Unsaved'
                    : saveStatus === 'error'
                    ? 'Save failed'
                    : 'Saved'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleRun()}
                disabled={isRunning}
                title="Run code (Ctrl/Cmd+Enter)"
                className="px-2.5 py-1 rounded-md bg-aether-primary hover:bg-aether-primary-hover disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
              >
                {isRunning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                )}
                <span>{isRunning ? 'Running' : 'Run'}</span>
              </button>
            </>
          )}

          {embedMode && onlineGdbUrl && (
            <>
              <a
                href={onlineGdbUrl.replace('/embed/', '/')}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2 py-1 rounded-md border border-aether-border/60 text-[11px] font-medium text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06] flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                <span className="hidden sm:inline">Open</span>
              </a>
              <button
                type="button"
                onClick={handleClearEmbed}
                className="px-2 py-1 rounded-md border border-aether-border/60 text-[11px] font-medium text-aether-muted hover:text-red-400 hover:bg-red-500/10"
              >
                Remove
              </button>
            </>
          )}

          {/* Import Menu */}
          <div ref={importMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setImportMenuOpen((v) => !v);
                setExportMenuOpen(false);
              }}
              title="Import files, folder repo, or code link"
              aria-label="Import code"
              aria-expanded={importMenuOpen}
              className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                importMenuOpen
                  ? 'border-aether-primary/50 bg-aether-primary/15 text-aether-text'
                  : 'border-aether-border/50 text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
              }`}
            >
              <Upload className="w-3 h-3" aria-hidden="true" />
              <span className="hidden md:inline">Import</span>
            </button>
            {importMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1.5 w-52 rounded-lg border border-aether-border/70 bg-aether-surface shadow-2xl p-1 z-50 flex flex-col gap-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setImportMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-md text-left text-xs text-aether-text hover:bg-aether-text/[0.08] flex items-center gap-2"
                >
                  <Upload className="w-3.5 h-3.5 text-aether-muted" aria-hidden="true" />
                  <span>Import File(s)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setImportMenuOpen(false);
                    folderInputRef.current?.click();
                  }}
                  className="w-full px-2.5 py-1.5 rounded-md text-left text-xs text-aether-text hover:bg-aether-text/[0.08] flex items-center gap-2"
                >
                  <FolderInput className="w-3.5 h-3.5 text-aether-muted" aria-hidden="true" />
                  <span>Import Folder / Repo</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setImportMenuOpen(false);
                    setShowLinkImportForm(true);
                    setShowEmbedForm(false);
                    setShowExportAsForm(false);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-md text-left text-xs text-aether-text hover:bg-aether-text/[0.08] flex items-center gap-2"
                >
                  <Link2 className="w-3.5 h-3.5 text-aether-muted" aria-hidden="true" />
                  <span>Import from Link</span>
                </button>
              </div>
            )}
          </div>

          {/* Export Menu */}
          {!embedMode && activeFile && (
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setExportMenuOpen((v) => !v);
                  setImportMenuOpen(false);
                }}
                title="Export current file or full repository"
                aria-label="Export code"
                aria-expanded={exportMenuOpen}
                className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                  exportMenuOpen
                    ? 'border-aether-primary/50 bg-aether-primary/15 text-aether-text'
                    : 'border-aether-border/50 text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
                }`}
              >
                <Download className="w-3 h-3" aria-hidden="true" />
                <span className="hidden md:inline">Export</span>
              </button>
              {exportMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-1.5 w-52 rounded-lg border border-aether-border/70 bg-aether-surface shadow-2xl p-1 z-50 flex flex-col gap-0.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportMenuOpen(false);
                      setExportAsFilename(activeFile.name.split('/').pop() || activeFile.name);
                      setShowExportAsForm(true);
                      setShowLinkImportForm(false);
                      setShowEmbedForm(false);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-md text-left text-xs text-aether-text hover:bg-aether-text/[0.08] flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5 text-aether-muted" aria-hidden="true" />
                    <span>Export File As…</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleExportRepoZip()}
                    className="w-full px-2.5 py-1.5 rounded-md text-left text-xs text-aether-text hover:bg-aether-text/[0.08] flex items-center gap-2"
                  >
                    <FileArchive className="w-3.5 h-3.5 text-aether-muted" aria-hidden="true" />
                    <span>Export Repo (.zip)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleCopyCurrentFile()}
                    className="w-full px-2.5 py-1.5 rounded-md text-left text-xs text-aether-text hover:bg-aether-text/[0.08] flex items-center gap-2"
                  >
                    <Copy className="w-3.5 h-3.5 text-aether-muted" aria-hidden="true" />
                    <span>Copy Current File</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setEmbedInput(onlineGdbUrl);
              setEmbedError(null);
              setShowEmbedForm((v) => !v);
              setShowLinkImportForm(false);
              setShowExportAsForm(false);
            }}
            title="Embed an OnlineGDB share link"
            aria-label="Embed OnlineGDB share link"
            className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
              showEmbedForm || embedMode
                ? 'border-aether-primary/50 bg-aether-primary/15 text-aether-text'
                : 'border-aether-border/50 text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
            }`}
          >
            <Link2 className="w-3 h-3" aria-hidden="true" />
            <span className="hidden lg:inline">Embed</span>
          </button>
        </div>
      </div>

      {/* Inline OnlineGDB Share Link Bar */}
      {showEmbedForm && (
        <form
          onSubmit={handleEmbedSubmit}
          className="px-3 py-2 border-b border-aether-border/50 bg-aether-surface flex flex-col gap-1.5 flex-shrink-0"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={embedInput}
              onChange={(e) => setEmbedInput(e.target.value)}
              placeholder="Paste OnlineGDB link (e.g. https://onlinegdb.com/edit/AbCdEf123)"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-aether-bg border border-aether-border/60 text-xs text-aether-text placeholder-aether-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
              autoFocus
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-md bg-aether-primary hover:bg-aether-primary-hover text-white text-xs font-semibold flex-shrink-0"
            >
              Embed
            </button>
            <button
              type="button"
              onClick={() => setShowEmbedForm(false)}
              aria-label="Close embed form"
              className="p-1.5 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          {embedError && <p className="text-[11px] text-red-400">{embedError}</p>}
          <p className="text-[10px] text-aether-muted">
            Converted automatically to <span className="font-mono">onlinegdb.com/embed/ID</span>.
          </p>
        </form>
      )}

      {/* Inline Import from Code Link Bar */}
      {showLinkImportForm && (
        <form
          onSubmit={(e) => void handleImportFromLink(e)}
          className="px-3 py-2 border-b border-aether-border/50 bg-aether-surface flex flex-col gap-1.5 flex-shrink-0"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={linkImportInput}
              onChange={(e) => setLinkImportInput(e.target.value)}
              placeholder="Paste OnlineGDB, GitHub Gist/file, Pastebin, Wandbox permlink, or raw code URL"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-aether-bg border border-aether-border/60 text-xs text-aether-text placeholder-aether-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
              autoFocus
            />
            <button
              type="submit"
              disabled={isImportingLink}
              className="px-3 py-1.5 rounded-md bg-aether-primary hover:bg-aether-primary-hover disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 flex-shrink-0"
            >
              {isImportingLink && <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />}
              <span>{isImportingLink ? 'Importing…' : 'Import'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowLinkImportForm(false)}
              aria-label="Close import link form"
              className="p-1.5 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="text-[10px] text-aether-muted">
            Supports GitHub Gist (all files), GitHub file links, Wandbox permlinks, Pastebin, OnlineGDB (with Embed fallback), and raw text URLs.
          </p>
        </form>
      )}

      {/* Inline Export File As (any language / extension) */}
      {showExportAsForm && activeFile && (
        <form
          onSubmit={handleExportCustomFile}
          className="px-3 py-2 border-b border-aether-border/50 bg-aether-surface flex flex-col gap-1.5 flex-shrink-0"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={exportAsFilename}
              onChange={(e) => setExportAsFilename(e.target.value)}
              placeholder="filename.ext (e.g. solution.kt, main.cpp, notes.txt)"
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-aether-bg border border-aether-border/60 text-xs font-mono text-aether-text placeholder-aether-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
              autoFocus
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-md bg-aether-primary hover:bg-aether-primary-hover text-white text-xs font-semibold flex-shrink-0"
            >
              Download
            </button>
            <button
              type="button"
              onClick={() => setShowExportAsForm(false)}
              aria-label="Close export form"
              className="p-1.5 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="text-[10px] text-aether-muted">
            Type any filename and extension to export in any language.
          </p>
        </form>
      )}

      {/* Import / Export Notice Banner */}
      {importNotice && (
        <div
          role="status"
          className={`px-3 py-1.5 border-b text-[11px] flex items-center justify-between gap-2 flex-shrink-0 ${
            importNotice.isError
              ? 'bg-red-500/10 border-red-500/25 text-red-300'
              : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
          }`}
        >
          <span className="truncate">{importNotice.message}</span>
          <div className="flex items-center gap-2 flex-shrink-0">
            {importNotice.canEmbedUrl && (
              <button
                type="button"
                onClick={() => {
                  const url = importNotice.canEmbedUrl!;
                  updateTileSettings(tile.id, { onlineGdbUrl: url });
                  setEmbedInput(url);
                  setEmbedMode(true);
                  setShowLinkImportForm(false);
                  setImportNotice(null);
                }}
                className="px-2 py-0.5 rounded bg-aether-primary hover:bg-aether-primary-hover text-white text-[10px] font-semibold"
              >
                Embed Instead
              </button>
            )}
            <button
              type="button"
              onClick={() => setImportNotice(null)}
              aria-label="Dismiss message"
              className="p-0.5 rounded hover:bg-white/10"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Embedded OnlineGDB Mode */}
      {embedMode && onlineGdbUrl ? (
        <div className="flex-1 min-h-0 w-full bg-black/40 relative">
          <iframe
            src={onlineGdbUrl}
            title="Embedded Code Share"
            className="w-full h-full border-0"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            referrerPolicy="no-referrer"
          />
        </div>
      ) : (
        /* Main Editor + Explorer + Output Layout */
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* File Explorer Sidebar */}
          {showExplorer && (
            <aside
              aria-label="Code files"
              className="w-44 sm:w-48 flex-shrink-0 border-r border-aether-border/50 bg-aether-surface/50 flex flex-col min-h-0"
            >
              <div className="px-2.5 py-2 border-b border-aether-border/40 flex items-center justify-between gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-aether-muted">
                  Files
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingFile(true);
                    setFileError(null);
                    setNewFileName('');
                  }}
                  title="New file"
                  aria-label="Create new file"
                  className="p-1 rounded hover:bg-aether-text/[0.08] text-aether-muted hover:text-aether-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                >
                  <FilePlus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {creatingFile && (
                <form onSubmit={(e) => void handleCreateFile(e)} className="p-2 border-b border-aether-border/40 flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="src/app.py"
                    className="flex-1 min-w-0 px-1.5 py-1 rounded bg-aether-bg border border-aether-border/70 text-[11px] font-mono text-aether-text focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-aether-primary"
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setCreatingFile(false);
                    }}
                  />
                  <button
                    type="submit"
                    aria-label="Confirm new file"
                    className="p-1 rounded bg-aether-primary text-white"
                  >
                    <Check className="w-3 h-3" aria-hidden="true" />
                  </button>
                </form>
              )}

              {fileError && (
                <div className="px-2 py-1.5 text-[10px] text-red-400 bg-red-500/10 border-b border-red-500/20 flex items-start justify-between gap-1">
                  <span>{fileError}</span>
                  <button
                    type="button"
                    onClick={() => setFileError(null)}
                    aria-label="Dismiss file error"
                    className="flex-shrink-0 hover:text-red-300"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto py-1 px-1.5 space-y-0.5 scrollbar-thin">
                {files.map((file) => {
                  const isActive = file.id === activeFile?.id;
                  const isRenaming = renamingId === file.id;

                  return (
                    <div
                      key={file.id}
                      onClick={() => {
                        if (!isRenaming) {
                          void flushDirtyFiles();
                          const hasHtml = filesRef.current.some((f) => /\.html?$/i.test(f.name));
                          const keepWebMode =
                            codeLanguage === 'web' && hasHtml && /\.(html?|css|m?js)$/i.test(file.name);
                          const detected = keepWebMode ? 'web' : detectLanguageFromFilename(file.name);
                          updateTileSettings(tile.id, {
                            activeCodeFileId: file.id,
                            ...(detected ? { codeLanguage: detected } : {}),
                          });
                        }
                      }}
                      className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded-md text-xs cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-aether-text/[0.12] text-aether-text font-medium'
                          : 'text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.05]'
                      }`}
                    >
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={() => handleRenameSubmit(file.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameSubmit(file.id);
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          className="w-full px-1 py-0.5 rounded bg-aether-bg border border-aether-primary/60 text-[11px] font-mono text-aether-text focus:outline-none"
                        />
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[9px] font-mono font-semibold px-1 py-px rounded bg-aether-text/[0.08] text-aether-muted flex-shrink-0">
                              {getFileBadge(file.name)}
                            </span>
                            <span className="font-mono text-[11px] truncate" title={file.name}>
                              {file.name.includes('/') ? (
                                <>
                                  <span className="text-aether-muted/70">{splitDirAndName(file.name).dir}</span>
                                  <span>{splitDirAndName(file.name).base}</span>
                                </>
                              ) : (
                                file.name
                              )}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 flex-shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRenamingId(file.id);
                                setRenameValue(file.name);
                              }}
                              title="Rename file"
                              aria-label={`Rename ${file.name}`}
                              className="p-0.5 rounded hover:bg-aether-text/[0.1] text-aether-muted hover:text-aether-text"
                            >
                              <Pencil className="w-2.5 h-2.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadFile(file);
                              }}
                              title="Download file"
                              aria-label={`Download ${file.name}`}
                              className="p-0.5 rounded hover:bg-aether-text/[0.1] text-aether-muted hover:text-aether-text"
                            >
                              <Download className="w-2.5 h-2.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteFile(file);
                              }}
                              title="Delete file"
                              aria-label={`Delete ${file.name}`}
                              className="p-0.5 rounded hover:bg-red-500/15 text-aether-muted hover:text-red-400"
                            >
                              <Trash2 className="w-2.5 h-2.5" aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="px-2.5 py-1.5 border-t border-aether-border/30 text-[10px] text-aether-muted/80 leading-tight">
                Saved per profile & included in Backup
              </div>
            </aside>
          )}

          {/* Editor + Output Vertical Split */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
            {/* Multi-language Open File Tabs (Slides Bar) */}
            {!previewExpanded && openTabIds.length > 0 && (
              <div
                role="tablist"
                aria-label="Open code tabs"
                className="flex items-center gap-0.5 px-1.5 py-1 border-b border-aether-border/40 bg-aether-surface/60 overflow-x-auto scrollbar-thin flex-shrink-0"
              >
                {openTabIds.map((tabId) => {
                  const tabFile = files.find((f) => f.id === tabId);
                  if (!tabFile) return null;
                  const isTabActive = tabFile.id === activeFile?.id;
                  const { base } = splitDirAndName(tabFile.name);
                  return (
                    <div
                      key={tabFile.id}
                      role="tab"
                      tabIndex={0}
                      aria-selected={isTabActive}
                      onClick={() => {
                        void flushDirtyFiles();
                        const hasHtml = filesRef.current.some((f) => /\.html?$/i.test(f.name));
                        const keepWebMode =
                          codeLanguage === 'web' && hasHtml && /\.(html?|css|m?js)$/i.test(tabFile.name);
                        const detected = keepWebMode ? 'web' : detectLanguageFromFilename(tabFile.name);
                        updateTileSettings(tile.id, {
                          activeCodeFileId: tabFile.id,
                          ...(detected ? { codeLanguage: detected } : {}),
                        });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          const detected = detectLanguageFromFilename(tabFile.name);
                          updateTileSettings(tile.id, {
                            activeCodeFileId: tabFile.id,
                            ...(detected ? { codeLanguage: detected } : {}),
                          });
                        }
                      }}
                      title={tabFile.name}
                      className={`group flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-md text-[11px] font-mono cursor-pointer flex-shrink-0 max-w-[170px] border transition-colors ${
                        isTabActive
                          ? 'bg-aether-bg border-aether-border/70 text-aether-text font-medium'
                          : 'bg-transparent border-transparent text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.05]'
                      }`}
                    >
                      <span
                        className={`text-[9px] font-semibold px-1 rounded ${
                          isTabActive
                            ? 'bg-aether-primary/20 text-aether-primary'
                            : 'bg-aether-text/[0.08] text-aether-muted'
                        }`}
                      >
                        {getFileBadge(tabFile.name)}
                      </span>
                      <span className="truncate">{base}</span>
                      {openTabIds.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCloseTab(tabFile.id);
                          }}
                          aria-label={`Close tab ${tabFile.name}`}
                          className="p-0.5 rounded opacity-60 hover:opacity-100 hover:bg-aether-text/[0.1]"
                        >
                          <X className="w-2.5 h-2.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setShowExplorer(true);
                    setCreatingFile(true);
                    setFileError(null);
                    setNewFileName('');
                  }}
                  title="New file tab"
                  aria-label="New file tab"
                  className="p-1 rounded text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] flex-shrink-0"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Monaco Editor Surface */}
            {!previewExpanded && (
              <div className="flex-1 min-h-[120px] relative overflow-hidden">
                <Suspense
                  fallback={
                    <div className="w-full h-full flex items-center justify-center text-xs text-aether-muted gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Loading Monaco editor...</span>
                    </div>
                  }
                >
                  <MonacoEditor
                    height="100%"
                    path={activeFile?.id || 'untitled'}
                    language={monacoLang}
                    theme={isLightTheme ? 'vs' : 'vs-dark'}
                    value={currentContent}
                    onChange={handleCodeChange}
                    loading={
                      <div className="w-full h-full flex items-center justify-center text-xs text-aether-muted gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Initializing editor...</span>
                      </div>
                    }
                    onMount={(editor, monaco) => {
                      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
                        void runRef.current();
                      });
                      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
                        void saveRef.current();
                      });
                    }}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 13,
                      lineNumbers: 'on',
                      roundedSelection: true,
                      scrollBeyondLastLine: false,
                      automaticLayout: true,
                      tabSize: 2,
                      wordWrap: 'on',
                      padding: { top: 8, bottom: 8 },
                    }}
                  />
                </Suspense>
              </div>
            )}

            {/* Draggable Console Resize Handle */}
            {!previewExpanded && (
              <div
                onPointerDown={handleConsoleResizeStart}
                role="separator"
                aria-orientation="horizontal"
                aria-label="Resize console height"
                title="Drag to resize console"
                className="h-1.5 w-full bg-aether-border/30 hover:bg-aether-primary/60 cursor-row-resize transition-colors flex-shrink-0"
              />
            )}

            {/* Unified Interactive Console / Preview Panel */}
            <div
              style={!previewExpanded ? { height: `${consoleHeight}px` } : undefined}
              className={`bg-[#09090d] text-zinc-100 flex flex-col min-h-0 ${
                previewExpanded ? 'flex-1' : 'flex-shrink-0'
              }`}
            >
              {/* Console Header */}
              <div className="flex items-center justify-between gap-2 px-2.5 py-1 border-b border-white/10 bg-white/[0.03] flex-shrink-0">
                <div className="flex items-center gap-1" role="tablist" aria-label="Console views">
                  {isWebMode && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={outputTab === 'preview'}
                      onClick={() => setOutputTab('preview')}
                      className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                        outputTab === 'preview'
                          ? 'bg-white/[0.12] text-white'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      <Eye className="w-3 h-3" aria-hidden="true" />
                      <span>Preview</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="tab"
                    aria-selected={outputTab === 'console'}
                    onClick={() => setOutputTab('console')}
                    className={`px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                      outputTab === 'console'
                        ? 'bg-white/[0.12] text-white'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    <Terminal className="w-3 h-3" aria-hidden="true" />
                    <span>Console</span>
                    {errorText && (
                      <span className="w-1.5 h-1.5 rounded-full bg-red-400" aria-label="Has errors" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 min-w-0">
                  {runResult?.engine && (
                    <span className="hidden lg:inline-flex items-center px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[9px] uppercase tracking-wider text-zinc-400">
                      {runResult.engine}
                    </span>
                  )}
                  {runResult && (
                    <span
                      className={`hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-medium truncate ${statusToneClass}`}
                    >
                      {runResult.status}
                    </span>
                  )}
                  {runResult?.time && (
                    <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-mono text-zinc-400">
                      <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                      {runResult.time}
                    </span>
                  )}
                  {runResult?.memory && (
                    <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-mono text-zinc-400">
                      <Cpu className="w-2.5 h-2.5" aria-hidden="true" />
                      {runResult.memory}
                    </span>
                  )}
                  {outputTab === 'console' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setShowBatchInput((prev) => {
                            const next = !prev;
                            if (next) window.setTimeout(() => batchStdinRef.current?.focus(), 40);
                            return next;
                          });
                        }}
                        title="Toggle side-by-side batch input (stdin)"
                        aria-label="Toggle batch input"
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-medium flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                          showBatchInput
                            ? 'bg-aether-primary/20 border-aether-primary/50 text-white'
                            : 'border-white/10 text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]'
                        }`}
                      >
                        <Keyboard className="w-3 h-3" aria-hidden="true" />
                        <span className="hidden sm:inline">Stdin</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRunResult(null);
                          setAwaitingInput(false);
                          setPromptValues([]);
                          setPromptDraft('');
                        }}
                        title="Clear console"
                        aria-label="Clear console"
                        className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08]"
                      >
                        <Trash className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewExpanded((v) => !v)}
                    aria-label={previewExpanded ? 'Restore console height' : 'Expand console panel'}
                    title={previewExpanded ? 'Restore split' : 'Expand panel'}
                    className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                  >
                    {previewExpanded ? (
                      <Minimize2 className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Maximize2 className="w-3 h-3" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {/* Console Body */}
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {outputTab === 'preview' && isWebMode ? (
                  webSrcDoc !== null ? (
                    <iframe
                      srcDoc={webSrcDoc}
                      title="HTML/CSS/JS Sandboxed Preview"
                      sandbox="allow-scripts"
                      className="w-full h-full border-0 bg-white"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-xs text-zinc-400 gap-1">
                      <span>Press <strong>Run</strong> (Ctrl/Cmd+Enter) to preview HTML / CSS / JS.</span>
                      <span className="text-[10px] opacity-75">
                        Runs in a sandboxed iframe without same-origin access.
                      </span>
                    </div>
                  )
                ) : (
                  <>
                    {/* Unified Terminal Output + Interactive Input + Inline Errors */}
                    <div
                      ref={consoleScrollRef}
                      onClick={() => {
                        if (awaitingInput) inlinePromptInputRef.current?.focus();
                      }}
                      className="flex-1 min-w-0 overflow-auto p-3 font-mono text-xs leading-relaxed flex flex-col gap-2"
                    >
                      {isRunning ? (
                        <div className="flex items-center gap-2 text-zinc-300">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-aether-primary" aria-hidden="true" />
                          <span>Compiling &amp; running…</span>
                        </div>
                      ) : awaitingInput ? (
                        <div className="flex flex-col gap-1">
                          {interactivePrompts.slice(0, promptValues.length).map((p, idx) => (
                            <div key={p.id} className="whitespace-pre-wrap break-words">
                              <span className="text-zinc-200">{p.label} </span>
                              <span className="text-emerald-400 font-semibold">{promptValues[idx]}</span>
                            </div>
                          ))}
                          {interactivePrompts[promptValues.length] && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-zinc-200 whitespace-pre">
                                {interactivePrompts[promptValues.length].label}
                              </span>
                              <input
                                ref={inlinePromptInputRef}
                                type="text"
                                value={promptDraft}
                                onChange={(e) => setPromptDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleSubmitInlinePrompt(e.ctrlKey || e.metaKey);
                                  } else if (e.key === 'Escape') {
                                    setAwaitingInput(false);
                                  }
                                }}
                                placeholder="type here & press Enter…"
                                aria-label={interactivePrompts[promptValues.length].label}
                                className="flex-1 min-w-[140px] bg-white/[0.06] border border-emerald-500/40 rounded px-2 py-0.5 text-emerald-300 font-mono text-xs placeholder-zinc-500 focus:outline-none focus:border-emerald-400"
                              />
                              <button
                                type="button"
                                onClick={() => handleSubmitInlinePrompt(true)}
                                className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-sans font-semibold flex-shrink-0"
                              >
                                Run now
                              </button>
                            </div>
                          )}
                          <p className="text-[10px] font-sans text-zinc-500 mt-1">
                            Type your input directly in the console and press <strong>Enter</strong> (or open <strong>Stdin</strong> for multi-line input).
                          </p>
                        </div>
                      ) : runResult ? (
                        <div className="flex flex-col gap-2">
                          {runResult.stdout && (
                            <pre className="whitespace-pre-wrap break-words text-zinc-100 m-0">
                              {buildInteractiveTranscript(
                                runResult.stdout,
                                lastUsedStdin,
                                lastUsedPrompts
                              ).map((seg, idx) =>
                                seg.type === 'echo' ? (
                                  <span key={idx} className="text-emerald-400 font-semibold">
                                    {seg.text}
                                  </span>
                                ) : (
                                  <React.Fragment key={idx}>{seg.text}</React.Fragment>
                                )
                              )}
                            </pre>
                          )}

                          {errorText && (
                            <pre className="whitespace-pre-wrap break-words text-red-400 bg-red-500/10 border border-red-500/20 rounded-md p-2 m-0">
                              {errorText}
                            </pre>
                          )}

                          {!runResult.stdout && !errorText && (
                            <span className="text-zinc-500">(Program produced no output)</span>
                          )}

                          <div className="pt-2 mt-1 border-t border-white/[0.07] flex items-center justify-between gap-2 flex-wrap text-[10px] font-sans text-zinc-500">
                            <span>
                              {runResult.isError ? 'Finished with errors' : 'Program finished'}
                              {runResult.time ? ` in ${runResult.time}` : ''}
                              {lastUsedStdin ? ` · stdin: ${JSON.stringify(lastUsedStdin.replace(/\n/g, ' ↵ '))}` : ''}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {activeFile &&
                                codeNeedsStdin(
                                  detectLanguageFromFilename(activeFile.name) || codeLanguage,
                                  currentContent
                                ) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStdin('');
                                      void handleRun(false, undefined);
                                    }}
                                    className="px-2 py-0.5 rounded bg-white/[0.07] hover:bg-white/[0.14] text-emerald-300 flex items-center gap-1"
                                  >
                                    <Keyboard className="w-2.5 h-2.5" aria-hidden="true" />
                                    <span>New Input</span>
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => void handleRun(true, lastUsedStdin)}
                                className="px-2 py-0.5 rounded bg-white/[0.07] hover:bg-white/[0.14] text-zinc-200 flex items-center gap-1"
                              >
                                <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                                <span>Re-run</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="text-zinc-500 text-xs font-sans">
                          Press <strong className="text-zinc-300">Run</strong> (<kbd className="font-mono text-[10px] px-1 py-0.5 rounded bg-white/[0.07] text-zinc-300">Ctrl/Cmd+Enter</kbd>) — output, errors, and input prompts all appear right here.
                        </div>
                      )}
                    </div>

                    {/* Optional Side-by-Side Batch Stdin Pane (never hides Output) */}
                    {showBatchInput && (
                      <div className="w-44 sm:w-56 flex-shrink-0 border-l border-white/10 bg-black/30 flex flex-col min-h-0">
                        <div className="px-2 py-1 border-b border-white/10 flex items-center justify-between text-[10px] text-zinc-400">
                          <span className="font-semibold uppercase tracking-wider">Batch Input</span>
                          {stdin && (
                            <button
                              type="button"
                              onClick={() => setStdin('')}
                              className="text-zinc-500 hover:text-zinc-200"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <textarea
                          ref={batchStdinRef}
                          value={stdin}
                          onChange={(e) => setStdin(e.target.value)}
                          onKeyDown={(e) => {
                            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                              e.preventDefault();
                              e.stopPropagation();
                              void handleRun(true, stdin);
                            }
                          }}
                          placeholder="Paste inputs&#10;(one per line)&#10;Ctrl+Enter to run"
                          aria-label="Batch standard input"
                          className="flex-1 w-full p-2 bg-transparent font-mono text-xs text-emerald-300 placeholder-zinc-600 resize-none focus:outline-none"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
