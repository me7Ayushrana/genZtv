export type CodeLanguage =
  | 'web'
  | 'python'
  | 'javascript'
  | 'typescript'
  | 'c'
  | 'cpp'
  | 'java'
  | 'csharp'
  | 'go'
  | 'rust'
  | 'php'
  | 'ruby'
  | 'bash'
  | 'sql'
  | 'r'
  | 'lua'
  | 'perl'
  | 'swift'
  | 'scala'
  | 'haskell'
  | 'kotlin'
  | 'dart'
  | 'julia'
  | 'zig'
  | 'ocaml';

export type CodeLanguageGroup = 'Web' | 'Popular' | 'Scripting & Data' | 'More Languages';

export interface CodeLanguageSpec {
  id: CodeLanguage;
  label: string;
  group: CodeLanguageGroup;
  monacoLanguage: string;
  defaultFilename: string;
  extension: string;
  starterCode: string;
}

export const CODE_LANGUAGE_GROUPS: CodeLanguageGroup[] = [
  'Web',
  'Popular',
  'Scripting & Data',
  'More Languages',
];

export const CODE_LANGUAGES: CodeLanguageSpec[] = [
  // Web
  {
    id: 'web',
    label: 'HTML / CSS / JS',
    group: 'Web',
    monacoLanguage: 'html',
    defaultFilename: 'index.html',
    extension: '.html',
    starterCode: `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0d0d12;
      color: #f4f4f5;
      font-family: system-ui, sans-serif;
    }
    button {
      padding: 10px 18px;
      border-radius: 8px;
      border: 1px solid #e50914;
      background: #e50914;
      color: white;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div style="text-align:center">
    <h2>Hello, genZtv</h2>
    <button onclick="this.textContent = 'Clicked!'">Click me</button>
  </div>
</body>
</html>
`,
  },

  // Popular
  {
    id: 'python',
    label: 'Python 3',
    group: 'Popular',
    monacoLanguage: 'python',
    defaultFilename: 'main.py',
    extension: '.py',
    starterCode: `# Python 3
print("Hello from genZtv!")
`,
  },
  {
    id: 'javascript',
    label: 'JavaScript (Node.js)',
    group: 'Popular',
    monacoLanguage: 'javascript',
    defaultFilename: 'main.js',
    extension: '.js',
    starterCode: `// JavaScript (runs on server or in local sandbox)
console.log("Hello from genZtv!");
`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    group: 'Popular',
    monacoLanguage: 'typescript',
    defaultFilename: 'main.ts',
    extension: '.ts',
    starterCode: `function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

console.log(greet("genZtv"));
`,
  },
  {
    id: 'c',
    label: 'C (GCC)',
    group: 'Popular',
    monacoLanguage: 'c',
    defaultFilename: 'main.c',
    extension: '.c',
    starterCode: `#include <stdio.h>

int main(void) {
    printf("Hello from genZtv!\\n");
    return 0;
}
`,
  },
  {
    id: 'cpp',
    label: 'C++ (GCC)',
    group: 'Popular',
    monacoLanguage: 'cpp',
    defaultFilename: 'main.cpp',
    extension: '.cpp',
    starterCode: `#include <iostream>
using namespace std;

int main() {
    cout << "Hello from genZtv!" << endl;
    return 0;
}
`,
  },
  {
    id: 'java',
    label: 'Java (OpenJDK)',
    group: 'Popular',
    monacoLanguage: 'java',
    defaultFilename: 'Main.java',
    extension: '.java',
    starterCode: `class Main {
    public static void main(String[] args) {
        System.out.println("Hello from genZtv!");
    }
}
`,
  },
  {
    id: 'csharp',
    label: 'C# (.NET / Mono)',
    group: 'Popular',
    monacoLanguage: 'csharp',
    defaultFilename: 'Program.cs',
    extension: '.cs',
    starterCode: `using System;

class Program {
    static void Main() {
        Console.WriteLine("Hello from genZtv!");
    }
}
`,
  },
  {
    id: 'go',
    label: 'Go',
    group: 'Popular',
    monacoLanguage: 'go',
    defaultFilename: 'main.go',
    extension: '.go',
    starterCode: `package main

import "fmt"

func main() {
    fmt.Println("Hello from genZtv!")
}
`,
  },
  {
    id: 'rust',
    label: 'Rust',
    group: 'Popular',
    monacoLanguage: 'rust',
    defaultFilename: 'main.rs',
    extension: '.rs',
    starterCode: `fn main() {
    println!("Hello from genZtv!");
}
`,
  },

  // Scripting & Data
  {
    id: 'php',
    label: 'PHP',
    group: 'Scripting & Data',
    monacoLanguage: 'php',
    defaultFilename: 'main.php',
    extension: '.php',
    starterCode: `<?php
echo "Hello from genZtv!\\n";
`,
  },
  {
    id: 'ruby',
    label: 'Ruby',
    group: 'Scripting & Data',
    monacoLanguage: 'ruby',
    defaultFilename: 'main.rb',
    extension: '.rb',
    starterCode: `puts "Hello from genZtv!"
`,
  },
  {
    id: 'bash',
    label: 'Bash',
    group: 'Scripting & Data',
    monacoLanguage: 'shell',
    defaultFilename: 'script.sh',
    extension: '.sh',
    starterCode: `#!/usr/bin/env bash
echo "Hello from genZtv!"
`,
  },
  {
    id: 'sql',
    label: 'SQL (SQLite)',
    group: 'Scripting & Data',
    monacoLanguage: 'sql',
    defaultFilename: 'query.sql',
    extension: '.sql',
    starterCode: `CREATE TABLE notes (id INTEGER PRIMARY KEY, title TEXT);
INSERT INTO notes (title) VALUES ('Hello from genZtv!'), ('Study session');
SELECT * FROM notes;
`,
  },
  {
    id: 'r',
    label: 'R',
    group: 'Scripting & Data',
    monacoLanguage: 'r',
    defaultFilename: 'main.r',
    extension: '.r',
    starterCode: `cat("Hello from genZtv!\\n")
`,
  },
  {
    id: 'lua',
    label: 'Lua',
    group: 'Scripting & Data',
    monacoLanguage: 'lua',
    defaultFilename: 'main.lua',
    extension: '.lua',
    starterCode: `print("Hello from genZtv!")
`,
  },
  {
    id: 'perl',
    label: 'Perl',
    group: 'Scripting & Data',
    monacoLanguage: 'perl',
    defaultFilename: 'main.pl',
    extension: '.pl',
    starterCode: `print "Hello from genZtv!\\n";
`,
  },

  // More Languages
  {
    id: 'swift',
    label: 'Swift',
    group: 'More Languages',
    monacoLanguage: 'swift',
    defaultFilename: 'main.swift',
    extension: '.swift',
    starterCode: `print("Hello from genZtv!")
`,
  },
  {
    id: 'scala',
    label: 'Scala',
    group: 'More Languages',
    monacoLanguage: 'scala',
    defaultFilename: 'main.scala',
    extension: '.scala',
    starterCode: `@main def hello(): Unit =
  println("Hello from genZtv!")
`,
  },
  {
    id: 'haskell',
    label: 'Haskell',
    group: 'More Languages',
    monacoLanguage: 'plaintext',
    defaultFilename: 'main.hs',
    extension: '.hs',
    starterCode: `main :: IO ()
main = putStrLn "Hello from genZtv!"
`,
  },
  {
    id: 'kotlin',
    label: 'Kotlin',
    group: 'Popular',
    monacoLanguage: 'kotlin',
    defaultFilename: 'Main.kt',
    extension: '.kt',
    starterCode: `fun main() {
    println("Hello from genZtv!")
}
`,
  },
  {
    id: 'dart',
    label: 'Dart',
    group: 'More Languages',
    monacoLanguage: 'dart',
    defaultFilename: 'main.dart',
    extension: '.dart',
    starterCode: `void main() {
  print("Hello from genZtv!");
}
`,
  },
  {
    id: 'julia',
    label: 'Julia',
    group: 'More Languages',
    monacoLanguage: 'julia',
    defaultFilename: 'main.jl',
    extension: '.jl',
    starterCode: `println("Hello from genZtv!")
`,
  },
  {
    id: 'zig',
    label: 'Zig',
    group: 'More Languages',
    monacoLanguage: 'plaintext',
    defaultFilename: 'main.zig',
    extension: '.zig',
    starterCode: `const std = @import("std");

pub fn main() void {
    std.debug.print("Hello from genZtv!\\n", .{});
}
`,
  },
  {
    id: 'ocaml',
    label: 'OCaml',
    group: 'More Languages',
    monacoLanguage: 'plaintext',
    defaultFilename: 'main.ml',
    extension: '.ml',
    starterCode: `let () = print_endline "Hello from genZtv!"
`,
  },
];

export const getLanguageSpec = (lang: CodeLanguage): CodeLanguageSpec =>
  CODE_LANGUAGES.find((l) => l.id === lang) || CODE_LANGUAGES[1];

export const detectLanguageFromFilename = (filename: string): CodeLanguage | null => {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'web';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.ts') || lower.endsWith('.mts') || lower.endsWith('.cts')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.cjs')) return 'javascript';
  if (lower.endsWith('.cpp') || lower.endsWith('.cc') || lower.endsWith('.cxx') || lower.endsWith('.hpp')) return 'cpp';
  if (lower.endsWith('.c') || lower.endsWith('.h')) return 'c';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.cs')) return 'csharp';
  if (lower.endsWith('.go')) return 'go';
  if (lower.endsWith('.rs')) return 'rust';
  if (lower.endsWith('.php')) return 'php';
  if (lower.endsWith('.rb')) return 'ruby';
  if (lower.endsWith('.sh') || lower.endsWith('.bash')) return 'bash';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.r')) return 'r';
  if (lower.endsWith('.lua')) return 'lua';
  if (lower.endsWith('.pl')) return 'perl';
  if (lower.endsWith('.swift')) return 'swift';
  if (lower.endsWith('.scala')) return 'scala';
  if (lower.endsWith('.hs')) return 'haskell';
  if (lower.endsWith('.kt') || lower.endsWith('.kts')) return 'kotlin';
  if (lower.endsWith('.dart')) return 'dart';
  if (lower.endsWith('.jl')) return 'julia';
  if (lower.endsWith('.zig')) return 'zig';
  if (lower.endsWith('.ml') || lower.endsWith('.mli')) return 'ocaml';
  return null;
};

export const getMonacoLanguageForFile = (filename: string, fallback: CodeLanguage): string => {
  const base = filename.split('/').pop() || filename;
  const lower = base.toLowerCase();

  // Exact special filenames
  if (lower === 'dockerfile' || lower.startsWith('dockerfile.')) return 'dockerfile';
  if (lower === 'makefile' || lower === 'gnumakefile') return 'plaintext';
  if (lower === '.gitignore' || lower === '.env' || lower.startsWith('.env.')) return 'ini';

  // Common extra/unlisted languages for rich editing & repo support
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.scss')) return 'scss';
  if (lower.endsWith('.less')) return 'less';
  if (lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.jsx')) return 'javascript';
  if (lower.endsWith('.vue') || lower.endsWith('.svelte')) return 'html';
  if (lower.endsWith('.json') || lower.endsWith('.jsonc')) return 'json';
  if (lower.endsWith('.md') || lower.endsWith('.mdx')) return 'markdown';
  if (lower.endsWith('.xml') || lower.endsWith('.svg') || lower.endsWith('.plist')) return 'xml';
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
  if (lower.endsWith('.toml') || lower.endsWith('.ini') || lower.endsWith('.cfg') || lower.endsWith('.conf')) return 'ini';
  if (lower.endsWith('.kt') || lower.endsWith('.kts')) return 'kotlin';
  if (lower.endsWith('.dart')) return 'dart';
  if (lower.endsWith('.ex') || lower.endsWith('.exs')) return 'elixir';
  if (lower.endsWith('.graphql') || lower.endsWith('.gql')) return 'graphql';
  if (lower.endsWith('.bat') || lower.endsWith('.cmd')) return 'bat';
  if (lower.endsWith('.ps1')) return 'powershell';
  if (lower.endsWith('.sol')) return 'sol';
  if (lower.endsWith('.zsh') || lower.endsWith('.fish')) return 'shell';
  if (lower.endsWith('.txt') || lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.log')) return 'plaintext';

  const detected = detectLanguageFromFilename(lower);
  if (detected) return getLanguageSpec(detected).monacoLanguage;
  return getLanguageSpec(fallback).monacoLanguage;
};

export const getFileBadge = (filename: string): string => {
  const base = filename.split('/').pop() || filename;
  const lower = base.toLowerCase();
  if (lower === 'dockerfile' || lower.startsWith('dockerfile.')) return 'DKR';
  if (lower === 'makefile') return 'MK';
  if (lower.startsWith('.env')) return 'ENV';
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return 'TXT';
  const ext = base.slice(dot + 1).toUpperCase();
  const map: Record<string, string> = {
    HTML: 'HTM',
    HTM: 'HTM',
    JAVASCRIPT: 'JS',
    TYPESCRIPT: 'TS',
    PYTHON: 'PY',
    YAML: 'YML',
    JSON: 'JSN',
    MARKDOWN: 'MD',
    SHELL: 'SH',
    BASH: 'SH',
    RUST: 'RS',
    RUBY: 'RB',
    PERL: 'PL',
    HASKELL: 'HS',
    ELIXIR: 'EX',
    JULIA: 'JL',
    OCAML: 'ML',
    CSHARP: 'C#',
    CS: 'C#',
  };
  return map[ext] || ext.slice(0, 4);
};

export const sanitizeRelativeCodePath = (raw: string): string | null => {
  const normalized = raw.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized) return null;
  if (/[:*?"<>|\0]/.test(normalized)) return null;
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.some((p) => p === '.' || p === '..')) return null;
  return parts.join('/');
};
