import {
    App,
    Editor,
    MarkdownFileInfo,
    MarkdownView,
    Notice,
    Plugin,
    PluginSettingTab,
    Setting,
} from 'obsidian';
import {
    Extension,
    RangeSetBuilder,
    StateEffect,
    StateField,
    Transaction,
} from '@codemirror/state';
import {
    Decoration,
    DecorationSet,
    EditorView,
    WidgetType,
} from '@codemirror/view';



function countSyllables(word: string): number {
    word = word.toLowerCase().replace(/[^a-z]/g, '');
    if (word.length === 0) return 0;

    if (word.length <= 3) return 1;

    word = word.replace(/(?:^|[^aeiou])y/g, (match) => match.replace('y', 'i'));

    const vowelGroups = word.match(/[aeiou]+/g);
    let count = vowelGroups ? vowelGroups.length : 0;

    if (word.endsWith('e')) {
        const isSyllabicLe = /(?:b|d|f|g|k|p|s|t|z)le$/.test(word);

        if (word.endsWith('le') && isSyllabicLe) {
            // keep count
        } else {
            count--;
        }
    }

    if (word.endsWith('ed')) {
        const isSyllabicEd = /(?:t|d)ed$/.test(word) || /(?:b|d|f|g|k|p|s|t|z)led$/.test(word);

        if (!isSyllabicEd) {
            count--;
        }
    }

    if (word.endsWith('es')) {
        if (!/(?:s|z|ch|sh|x)es$/.test(word)) {
            count--;
        }
    }

    return Math.max(1, count);
}

function countLineSyllables(lineText: string): number {
    const cleanText = lineText.replace(/<[^>]+>/g, ' ');
    const words = cleanText.split(/\s+/).filter((w) => w.length > 0);
    return words.reduce((acc, word) => acc + countSyllables(word), 0);
}



class SyllableCountWidget extends WidgetType {
    constructor(private count: number) {
        super();
    }

    toDOM(view: EditorView): HTMLElement {
        const span = document.createElement('span');
        span.className = 'syllable-count-widget';
        span.textContent = `${this.count}`;
        return span;
    }
}

const toggleSyllableEffect = StateEffect.define<boolean>();

const showSyllablesState = StateField.define<boolean>({
    create: () => false,
    update(value, tr) {
        for (let e of tr.effects) {
            if (e.is(toggleSyllableEffect)) return e.value;
        }
        return value;
    }
});

function createSyllableExtension(plugin: SyllableCounterPlugin): Extension {
    return [
        showSyllablesState,
        StateField.define<DecorationSet>({
            create(state): DecorationSet {
                return Decoration.none;
            },
            update(oldState, transaction: Transaction): DecorationSet {
                // Check local state
                const isEnabled = transaction.state.field(showSyllablesState);

                if (!isEnabled) {
                    return Decoration.none;
                }

                const builder = new RangeSetBuilder<Decoration>();
                const doc = transaction.newDoc;

                for (let i = 1; i <= doc.lines; i++) {
                    const line = doc.line(i);

                    if (line.text.trim().startsWith('#')) continue;

                    const count = countLineSyllables(line.text);

                    if (line.length > 0) {
                        builder.add(
                            line.to,
                            line.to,
                            Decoration.widget({
                                widget: new SyllableCountWidget(count),
                                side: 1,
                            })
                        );
                    }
                }

                return builder.finish();
            },
            provide: (field) => EditorView.decorations.from(field),
        })
    ];
}



interface SyllableCounterSettings {
    enableLineByLine: boolean;
}

const DEFAULT_SETTINGS: SyllableCounterSettings = {
    enableLineByLine: false,
};

class SyllableCounterSettingTab extends PluginSettingTab {
    plugin: SyllableCounterPlugin;

    constructor(app: App, plugin: SyllableCounterPlugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        const { containerEl } = this;
        containerEl.empty();
        containerEl.createEl('h2', { text: 'Syllable Counter Settings' });

        new Setting(containerEl)
            .setName('Show Line-by-Line by Default')
            .setDesc('Enable the syllable count overlay for all new notes unless overridden by frontmatter.')
            .addToggle((toggle) =>
                toggle
                    .setValue(this.plugin.settings.enableLineByLine)
                    .onChange(async (value) => {
                        this.plugin.settings.enableLineByLine = value;
                        await this.plugin.saveSettings();
                        this.plugin.app.workspace.iterateAllLeaves(leaf => {
                            if (leaf.view instanceof MarkdownView) {
                                this.plugin.updateLineByLine(leaf.view);
                            }
                        })
                    })
            );
    }
}



export default class SyllableCounterPlugin extends Plugin {
    settings!: SyllableCounterSettings;



    async onload() {
        await this.loadSettings();

        this.addSettingTab(new SyllableCounterSettingTab(this.app, this));
        this.registerEditorExtension(createSyllableExtension(this));

        this.registerEvent(this.app.workspace.on('file-open', (file) => {
            this.app.workspace.iterateAllLeaves(leaf => {
                if (leaf.view instanceof MarkdownView && leaf.view.file === file) {
                    this.updateLineByLine(leaf.view);
                }
            });
        }));

        this.registerEvent(this.app.metadataCache.on('changed', (file) => {
            this.app.workspace.iterateAllLeaves(leaf => {
                if (leaf.view instanceof MarkdownView && leaf.view.file === file) {
                    this.updateLineByLine(leaf.view);
                }
            });
        }));

        // Commands
        this.addCommand({
            id: 'count-selection-syllables',
            name: 'Count Selection',
            editorCallback: (editor: Editor, view: MarkdownView | MarkdownFileInfo) => {
                const selection = editor.getSelection();
                if (!selection) {
                    new Notice('No text selected.');
                    return;
                }
                const count = countLineSyllables(selection);
                new Notice(`Selection Syllables: ${count}`);
            },
        });


        this.addCommand({
            id: 'count-current-section-syllables',
            name: 'Count Current Section',
            editorCallback: (editor: Editor, view: MarkdownView | MarkdownFileInfo) => {
                const cursor = editor.getCursor();
                const lineCount = editor.lineCount();
                let startLine = 0;
                let endLine = lineCount - 1;


                for (let i = cursor.line; i >= 0; i--) {
                    const lineText = editor.getLine(i);
                    if (lineText.startsWith('#')) {
                        startLine = i;
                        break;
                    }
                }

                for (let i = cursor.line + 1; i < lineCount; i++) {
                    const lineText = editor.getLine(i);
                    if (lineText.startsWith('#')) {
                        endLine = i - 1;
                        break;
                    }
                }

                // Extract text for the section range
                const sectionText = editor.getRange(
                    { line: startLine, ch: 0 },
                    { line: endLine, ch: editor.getLine(endLine).length }
                );

                const count = countLineSyllables(sectionText);
                const headingText = editor.getLine(startLine).replace(/^#+\s*/, '') || "Top of File";
                new Notice(`Section "${headingText}" Syllables: ${count}`);
            },
        });


        this.addCommand({
            id: 'toggle-line-by-line',
            name: 'Toggle Line-by-Line Mode (Frontmatter)',
            editorCallback: (editor: Editor, view: MarkdownView | MarkdownFileInfo) => {
                if (view instanceof MarkdownView && view.file) {
                    this.app.fileManager.processFrontMatter(view.file, (frontmatter) => {
                        let currentState = this.settings.enableLineByLine;
                        if (frontmatter.syllables !== undefined) {
                            currentState = frontmatter.syllables;
                        }
                        frontmatter.syllables = !currentState;
                        new Notice(`Line-by-Line Syllables: ${!currentState ? 'ON' : 'OFF'}`);
                    });
                }
            }
        });

        this.addRibbonIcon('hash', 'Toggle Syllable Counter', () => {
            const view = this.app.workspace.getActiveViewOfType(MarkdownView);
            if (view && view.file) {
                this.app.fileManager.processFrontMatter(view.file, (frontmatter) => {
                    let currentState = this.settings.enableLineByLine;
                    if (frontmatter.syllables !== undefined) {
                        currentState = frontmatter.syllables;
                    }
                    frontmatter.syllables = !currentState;
                    new Notice(`Line-by-Line Syllables: ${!currentState ? 'ON' : 'OFF'}`);
                });
            }
        });
    }

    updateLineByLine(view: MarkdownView) {
        if (!view.file) return;

        const frontmatter = this.app.metadataCache.getFileCache(view.file)?.frontmatter;
        let shouldShow = this.settings.enableLineByLine;

        if (frontmatter && frontmatter.syllables !== undefined) {
            shouldShow = frontmatter.syllables;
        }

        // @ts-expect-error
        const cm = view.editor.cm as EditorView;
        if (cm) {
            cm.dispatch({
                effects: toggleSyllableEffect.of(shouldShow)
            });
        }
    }

    onunload() { }

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    }

    async saveSettings() {
        await this.saveData(this.settings);
    }
}
