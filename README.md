# Syllable Counter for Obsidian

A lightweight Obsidian plugin that counts syllables in your text.

## Features

### 1. Count Selection
Select any text in your editor and run the **"Syllable Counter: Count Selection"** command. A notification will display the total syllable count for the highlighted text.

### 2. Count Current Section
Place your cursor anywhere within a section (under a header). Run **"Syllable Counter: Count Current Section"** to see the syllable count for that specific section.

### 3. Line-by-Line Mode
Toggle a visual overlay that mimics a code editor's line numbers, but for syllables.

- **Activate (Per File)**: Click the **#** icon or run **"Toggle Line-by-Line Mode (Current File)"**. This affects only the current editor.
- **Frontmatter**: Add `syllables: true` to your note's properties to force it on, or `syllables: false` to force it off.
- **Default Behavior**: Go to Settings to choose if new files show the counter by default.

### Display
- Shows a clean number (e.g., `12`) at the end of every non-empty line (excluding headers).
- Updates are debounced to ensure typing remains smooth.

## Settings
- **Show Line-by-Line by Default**: Choose whether the line-by-line overlay is active by default for all notes.

## Development

To build the plugin from source:
1. `npm install`
2. `npm run build`
