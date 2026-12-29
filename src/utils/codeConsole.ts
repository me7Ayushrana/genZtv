import type { CodeLanguage } from './codeLanguages';

export interface ConsolePrompt {
  id: string;
  label: string;
}

const stripComments = (lang: CodeLanguage, code: string): string => {
  const stripHash =
    lang === 'python' || lang === 'ruby' || lang === 'bash' || lang === 'perl' || lang === 'r';
  let stripped = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  if (stripHash) stripped = stripped.replace(/#[^\n]*/g, '');
  return stripped;
};

const unescapeLiteral = (raw: string): string =>
  raw
    .replace(/\\n/g, ' ')
    .replace(/\\t/g, '  ')
    .replace(/\\"/g, '"')
    .replace(/\\'/g, "'")
    .replace(/\\\\/g, '\\')
    .trimEnd();

/**
 * Returns true if the source code reads from standard input.
 */
export const codeNeedsStdin = (lang: CodeLanguage, code: string): boolean => {
  const stripped = stripComments(lang, code);
  switch (lang) {
    case 'c':
    case 'cpp':
      return /\b(?:std::)?cin\s*>>|\bgetline\s*\(\s*(?:std::)?cin|\bscanf\s*\(|\bgetchar\s*\(|\bfgets\s*\([^)]*stdin/.test(
        stripped
      );
    case 'python':
      return /\binput\s*\(|\bsys\.stdin\b/.test(stripped);
    case 'java':
      return /\bScanner\s*\(\s*System\.in|\bBufferedReader\b|\bSystem\.in\.read\b/.test(stripped);
    case 'csharp':
      return /\bConsole\.Read(?:Line|Key)?\s*\(/.test(stripped);
    case 'go':
      return /\bfmt\.Scan\w*\s*\(|\bos\.Stdin\b/.test(stripped);
    case 'rust':
      return /\bio::stdin\b|\bstdin\s*\(\s*\)/.test(stripped);
    case 'javascript':
    case 'typescript':
      return /\bprompt\s*\(|\bprocess\.stdin\b|\breadline\b/.test(stripped);
    case 'ruby':
      return /\bgets\b|\bSTDIN\b/.test(stripped);
    case 'php':
      return /\bSTDIN\b|\breadline\s*\(/.test(stripped);
    case 'bash':
      return /^\s*read\b/m.test(stripped);
    case 'perl':
      return /<STDIN>/.test(stripped);
    case 'lua':
      return /\bio\.read\s*\(/.test(stripped);
    case 'swift':
      return /\breadLine\s*\(/.test(stripped);
    case 'scala':
      return /\bStdIn\.read|\breadLine\s*\(/.test(stripped);
    case 'kotlin':
      return /\breadln(?:OrNull)?\s*\(|\breadLine\s*\(|\bScanner\s*\(\s*System\.in/.test(stripped);
    case 'dart':
      return /\bstdin\.readLineSync\s*\(/.test(stripped);
    case 'haskell':
      return /\b(?:getLine|getContents|interact)\b/.test(stripped);
    default:
      return false;
  }
};

const extractOutputLiteralFromLine = (line: string): string | null => {
  // C++: cout << "Enter n : ";
  const cpp = line.match(/\b(?:std::)?cout\s*<<\s*"((?:\\.|[^"\\])*)"/);
  if (cpp) return unescapeLiteral(cpp[1]);
  // C: printf("Enter n: ");
  const c = line.match(/\bprintf\s*\(\s*"((?:\\.|[^"\\])*)"/);
  if (c) return unescapeLiteral(c[1]);
  // Java: System.out.print("Enter n: ");
  const java = line.match(/System\.out\.print(?:ln)?\s*\(\s*"((?:\\.|[^"\\])*)"/);
  if (java) return unescapeLiteral(java[1]);
  // Python: print("Enter n:", end="")
  const pyPrint = line.match(/\bprint\s*\(\s*["']([^"']+)["']/);
  if (pyPrint) return unescapeLiteral(pyPrint[1]);
  // C#: Console.Write("Enter n: ");
  const cs = line.match(/Console\.Write(?:Line)?\s*\(\s*"((?:\\.|[^"\\])*)"/);
  if (cs) return unescapeLiteral(cs[1]);
  // Go: fmt.Print("Enter n: ")
  const go = line.match(/fmt\.Print(?:ln|f)?\s*\(\s*"((?:\\.|[^"\\])*)"/);
  if (go) return unescapeLiteral(go[1]);
  // Rust: print!("Enter n: ");
  const rs = line.match(/print(?:ln)?!\s*\(\s*"((?:\\.|[^"\\])*)"/);
  if (rs) return unescapeLiteral(rs[1]);
  // JS/TS: console.log("Enter n: ")
  const js = line.match(/console\.log\s*\(\s*["']([^"']+)["']/);
  if (js) return unescapeLiteral(js[1]);
  // Ruby / PHP / Bash
  const rb = line.match(/\b(?:puts|print|echo)\s+["']([^"']+)["']/);
  if (rb) return unescapeLiteral(rb[1]);
  return null;
};

/**
 * Extracts readable prompt labels paired with input reads from source code,
 * so the unified console can show inline prompts right inside the terminal.
 */
export const extractInputPrompts = (lang: CodeLanguage, code: string): ConsolePrompt[] => {
  const stripped = stripComments(lang, code);
  const lines = stripped.split(/\r?\n/);
  const prompts: ConsolePrompt[] = [];

  for (let i = 0; i < lines.length && prompts.length < 6; i++) {
    const line = lines[i];

    // Python input("Enter name: ")
    if (lang === 'python') {
      const m = line.match(/\binput\s*\(\s*["']([^"']*)["']\s*\)/);
      if (m) {
        prompts.push({
          id: `p-${i}`,
          label: unescapeLiteral(m[1]) || 'Enter input:',
        });
        continue;
      }
    }

    // JS/TS prompt("Enter name: ")
    if (lang === 'javascript' || lang === 'typescript') {
      const m = line.match(/\bprompt\s*\(\s*["']([^"']*)["']/);
      if (m) {
        prompts.push({
          id: `p-${i}`,
          label: unescapeLiteral(m[1]) || 'Enter input:',
        });
        continue;
      }
    }

    // Bash read -p "Enter name: " var
    if (lang === 'bash') {
      const m = line.match(/^\s*read\b[^#\n]*-p\s*["']([^"']*)["']/);
      if (m) {
        prompts.push({
          id: `p-${i}`,
          label: unescapeLiteral(m[1]) || 'Enter input:',
        });
        continue;
      }
    }

    // Check if this line performs an input read
    const isRead =
      (lang === 'cpp' && /\b(?:std::)?cin\s*>>|\bgetline\s*\(\s*(?:std::)?cin/.test(line)) ||
      ((lang === 'c' || lang === 'cpp') && /\bscanf\s*\(|\bgetchar\s*\(|\bfgets\s*\([^)]*stdin/.test(line)) ||
      (lang === 'python' && /\binput\s*\(|\bsys\.stdin\.read/.test(line)) ||
      (lang === 'java' && /\.\s*next(?:Int|Long|Double|Float|Line|Short|Byte|Boolean)?\s*\(|\breadLine\s*\(/.test(line)) ||
      (lang === 'csharp' && /\bConsole\.Read(?:Line|Key)?\s*\(/.test(line)) ||
      (lang === 'go' && /\bfmt\.Scan\w*\s*\(/.test(line)) ||
      (lang === 'rust' && /\bread_line\s*\(/.test(line)) ||
      (lang === 'ruby' && /\bgets\b/.test(line)) ||
      (lang === 'php' && /\breadline\s*\(|\bfgets\s*\(\s*STDIN/.test(line)) ||
      (lang === 'bash' && /^\s*read\b/.test(line)) ||
      (lang === 'perl' && /<STDIN>/.test(line)) ||
      (lang === 'lua' && /\bio\.read\s*\(/.test(line)) ||
      (lang === 'swift' && /\breadLine\s*\(/.test(line)) ||
      (lang === 'scala' && /\bStdIn\.read|\breadLine\s*\(/.test(line)) ||
      (lang === 'kotlin' && /\breadln(?:OrNull)?\s*\(|\breadLine\s*\(|\.\s*next(?:Int|Long|Double|Line)?\s*\(/.test(line)) ||
      (lang === 'dart' && /\bstdin\.readLineSync\s*\(/.test(line)) ||
      (lang === 'haskell' && /\bgetLine\b/.test(line));

    if (!isRead) continue;

    // Look back up to 2 lines for a printed prompt label
    let foundLabel: string | null = null;
    for (let k = i; k >= Math.max(0, i - 2); k--) {
      if (k === i) {
        // Inline prompt before cin/scanf on same line
        const before = extractOutputLiteralFromLine(lines[k]);
        if (before) {
          foundLabel = before;
          break;
        }
      } else {
        const prev = extractOutputLiteralFromLine(lines[k]);
        if (prev) {
          foundLabel = prev;
          break;
        }
      }
    }

    // Try extracting variable name for a friendly fallback label (e.g. `cin >> n` -> `Enter n`)
    let fallback = `Input ${prompts.length + 1}:`;
    const cppVar = line.match(/cin\s*>>\s*([A-Za-z_]\w*)/);
    const scanfVar = line.match(/scanf\s*\([^,]+,\s*&?([A-Za-z_]\w*)/);
    if (cppVar) fallback = `Enter ${cppVar[1]}:`;
    else if (scanfVar) fallback = `Enter ${scanfVar[1]}:`;

    // Multiple chained `cin >> a >> b;` -> create prompts for each variable if no explicit prompt string
    if (lang === 'cpp' && line.includes('>>')) {
      const vars = Array.from(line.matchAll(/>>\s*([A-Za-z_]\w*)/g)).map((m) => m[1]);
      if (vars.length > 1) {
        vars.forEach((v, idx) => {
          prompts.push({
            id: `p-${i}-${idx}`,
            label: idx === 0 && foundLabel ? foundLabel : `Enter ${v}:`,
          });
        });
        continue;
      }
    }

    prompts.push({
      id: `p-${i}`,
      label: foundLabel || fallback,
    });
  }

  return prompts;
};

export interface TranscriptSegment {
  type: 'stdout' | 'echo';
  text: string;
}

/**
 * Interleaves echoed user stdin cleanly next to prompt strings in stdout
 * so batch execution looks like a real interactive terminal.
 */
export const buildInteractiveTranscript = (
  stdout: string,
  stdin: string,
  prompts: ConsolePrompt[]
): TranscriptSegment[] => {
  if (!stdout) return [];
  const trimmedStdin = stdin.replace(/\r\n/g, '\n');
  const inputs = trimmedStdin
    .split('\n')
    .filter((line, idx, arr) => idx < arr.length - 1 || line.length > 0);

  if (inputs.length === 0 || prompts.length === 0) {
    return [{ type: 'stdout', text: stdout }];
  }

  const segments: TranscriptSegment[] = [];
  let remaining = stdout;
  let usedAny = false;

  for (let i = 0; i < Math.min(prompts.length, inputs.length); i++) {
    const label = prompts[i].label.trim();
    if (!label) break;
    const idx = remaining.indexOf(label);
    if (idx === -1) continue;

    // Advance past the prompt label and any trailing space/colon/newline whitespace on the same line
    let endIdx = idx + label.length;
    while (endIdx < remaining.length && (remaining[endIdx] === ' ' || remaining[endIdx] === '\t')) {
      endIdx += 1;
    }

    const prevChunk = remaining.slice(0, endIdx);
    const needsSpace = prevChunk.length > 0 && !/[\s\t]$/.test(prevChunk);
    segments.push({ type: 'stdout', text: needsSpace ? `${prevChunk} ` : prevChunk });
    const hasTrailingNewline = endIdx < remaining.length && remaining[endIdx] === '\n';
    segments.push({
      type: 'echo',
      text: hasTrailingNewline ? inputs[i] : `${inputs[i]}\n`,
    });
    remaining = remaining.slice(endIdx);
    usedAny = true;
  }

  if (!usedAny) {
    return [{ type: 'stdout', text: stdout }];
  }

  if (remaining.length > 0) {
    segments.push({ type: 'stdout', text: remaining });
  }
  return segments;
};
