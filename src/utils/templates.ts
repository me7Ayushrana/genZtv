import type { Tile, TileType } from '../types';

export type WorkspaceTemplateId = 'lecture-notes' | 'coding' | 'exam-revision';

export interface TemplateTileSpec {
  type: TileType;
  title: string;
  contentUrl?: string;
  noteContent?: string;
}

export interface WorkspaceTemplate {
  id: WorkspaceTemplateId;
  name: string;
  shortDesc: string;
  layoutMode: 'preset';
  presetType: '1x2' | '1+3' | '2x2';
  tiles: TemplateTileSpec[];
}

const DEFAULT_VIDEO_URL = 'https://www.youtube.com/watch?v=6bPN0JyGfA4';

export const WORKSPACE_TEMPLATES: WorkspaceTemplate[] = [
  {
    id: 'lecture-notes',
    name: 'Lecture + Notes',
    shortDesc: 'Video player side-by-side with structured lecture notes.',
    layoutMode: 'preset',
    presetType: '1x2',
    tiles: [
      {
        type: 'video',
        title: 'Lecture Video',
        contentUrl: DEFAULT_VIDEO_URL,
      },
      {
        type: 'note',
        title: 'Lecture Notes',
        noteContent:
          '<div><h2>Lecture Notes</h2><p><strong>Topic:</strong> </p><p><strong>Date:</strong> </p><h3>Key Concepts</h3><ul><li>Add main ideas as you watch.</li></ul><h3>Questions to Review</h3><ul><li>List anything unclear to revisit later.</li></ul><h3>Summary</h3><p>Write a 2–3 sentence recap after finishing.</p></div>',
      },
    ],
  },
  {
    id: 'coding',
    name: 'Coding',
    shortDesc: 'Docs browser paired with scratchpad, files, and walkthrough video.',
    layoutMode: 'preset',
    presetType: '1+3',
    tiles: [
      {
        type: 'website',
        title: 'Docs & Reference',
        contentUrl: 'https://developer.mozilla.org',
      },
      {
        type: 'note',
        title: 'Code Scratchpad',
        noteContent:
          '<div><h2>Coding Session</h2><h3>Goal</h3><p>Define what you are building or debugging.</p><h3>Key Snippets &amp; Commands</h3><ul><li>Paste useful snippets or terminal steps here.</li></ul><h3>Tasks</h3><ul><li>☐ Complete core feature</li><li>☐ Test edge cases</li><li>☐ Commit changes</li></ul></div>',
      },
      {
        type: 'file',
        title: 'Project Files',
      },
      {
        type: 'video',
        title: 'Walkthrough Video',
        contentUrl: DEFAULT_VIDEO_URL,
      },
    ],
  },
  {
    id: 'exam-revision',
    name: 'Exam Revision',
    shortDesc: 'Balanced 2×2 grid for syllabus PDF, formulas, past papers, and recap.',
    layoutMode: 'preset',
    presetType: '2x2',
    tiles: [
      {
        type: 'pdf',
        title: 'Syllabus & Textbook',
        contentUrl: '',
      },
      {
        type: 'note',
        title: 'Revision Notes',
        noteContent:
          '<div><h2>Exam Revision</h2><h3>High-Yield Topics</h3><ul><li>List chapters ordered by priority.</li></ul><h3>Formulas &amp; Definitions</h3><ul><li>Keep key recall items concise.</li></ul><h3>Weak Areas</h3><ul><li>Track topics to practice again.</li></ul></div>',
      },
      {
        type: 'file',
        title: 'Past Papers & Sheets',
      },
      {
        type: 'video',
        title: 'Quick Recap Video',
        contentUrl: DEFAULT_VIDEO_URL,
      },
    ],
  },
];

export const buildTilesFromTemplate = (
  template: WorkspaceTemplate,
  seed: number = Date.now()
): Tile[] => {
  return template.tiles.map((spec, index) => ({
    id: `tile-${template.id}-${seed}-${index}`,
    type: spec.type,
    title: spec.title,
    contentUrl: spec.contentUrl || '',
    x: 0,
    y: 0,
    w: 50,
    h: 50,
    settings: {
      volume: 50,
      speed: 1,
      loop: false,
      borderStyle: 'solid',
      controlBarPos: 'bottom',
      ...(spec.noteContent ? { noteContent: spec.noteContent } : {}),
    },
  }));
};
