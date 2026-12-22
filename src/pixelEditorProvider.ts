import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { hostStrings } from './hostStrings';
import type { LicenseService } from './license';
import { openProPage, promptUpgrade } from './pro';
import type { EditorAction, HostMessage, ImageFormat, LanguageInfo, UILanguage } from './protocol';
import { isLanguagePreference, parseWebviewMessage } from './protocol';

export const VIEW_TYPE = 'pixelArt.editor';

function formatForUri(uri: vscode.Uri): ImageFormat {
  const extension = uri.path.toLowerCase().split('.').pop();
  if (extension === 'passe') {
    return 'passe';
  }
  return 'png';
}

function bytesToDataUrl(bytes: Uint8Array): string {
  return `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;
}

function dataUrlToBytes(dataUrl: string, format: ImageFormat): Uint8Array {
  const marker = ';base64,';
  const index = dataUrl.indexOf(marker);
  const prefix = format === 'passe' ? 'data:application/json' : 'data:image/png';
  if (index < 0 || !dataUrl.startsWith(prefix)) {
    throw new Error(hostStrings().invalidImage);
  }
  const buffer = Buffer.from(dataUrl.slice(index + marker.length), 'base64');
  if (buffer.length === 0) {
    throw new Error(hostStrings().emptyImage);
  }
  return new Uint8Array(buffer);
}

function defaultSaveUri(uri: vscode.Uri, format: ImageFormat): vscode.Uri {
  const path = uri.path.replace(/\.[^/.]+$/, '');
  return uri.with({ path: `${path}.${format}` });
}

function fileNameFor(uri: vscode.Uri): string {
  const segments = uri.path.split('/');
  return segments[segments.length - 1] ?? uri.path;
}

interface SerializeResponse {
  dataUrl: string;
  historyIndex: number;
}

interface SerializedImage {
  bytes: Uint8Array;
  historyIndex: number;
}

interface PendingSerialize {
  resolve: (response: SerializeResponse) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class PixelDocument implements vscode.CustomDocument {
  private bytes: Uint8Array;
  private panel: vscode.WebviewPanel | undefined;
  private pending = new Map<number, PendingSerialize>();
  private nextSerializeId = 1;

  constructor(
    readonly uri: vscode.Uri,
    bytes: Uint8Array
  ) {
    this.bytes = bytes;
  }

  get content(): Uint8Array {
    return this.bytes;
  }

  attach(panel: vscode.WebviewPanel): void {
    this.panel = panel;
  }

  detach(panel: vscode.WebviewPanel): void {
    if (this.panel === panel) {
      this.panel = undefined;
    }
    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.reject(new Error(hostStrings().editorClosedBeforeSave));
      this.pending.delete(id);
    }
  }

  post(message: HostMessage): void {
    void this.panel?.webview.postMessage(message);
  }

  sendInit(info: LanguageInfo, pro: boolean): void {
    this.sendDocument('init', info, pro);
  }

  sendReload(info: LanguageInfo, pro: boolean): void {
    this.sendDocument('load', info, pro);
  }

  private sendDocument(type: 'init' | 'load', info: LanguageInfo, pro: boolean): void {
    const format = formatForUri(this.uri);
    const base = {
      type,
      fileName: fileNameFor(this.uri),
      format,
      pro,
      ...info
    };
    if (format === 'passe') {
      this.post({ ...base, project: Buffer.from(this.bytes).toString('utf8') });
      return;
    }
    this.post({ ...base, dataUrl: bytesToDataUrl(this.bytes) });
  }

  setBytes(bytes: Uint8Array): void {
    this.bytes = bytes;
  }

  async serialize(formatOverride?: ImageFormat, updateBytes = true, pro = false): Promise<SerializedImage> {
    if (!this.panel) {
      return { bytes: this.bytes, historyIndex: -1 };
    }
    const format = formatOverride ?? formatForUri(this.uri);
    if (format === 'passe' && !pro) {
      throw new Error(hostStrings().proRequiredForProject);
    }
    const id = this.nextSerializeId;
    this.nextSerializeId += 1;
    const response = await new Promise<SerializeResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(hostStrings().editorTimeout));
      }, 60000);
      this.pending.set(id, { resolve, reject, timer });
      void this.panel?.webview.postMessage({ type: 'serialize', id, format } satisfies HostMessage);
    });
    const bytes = dataUrlToBytes(response.dataUrl, format);
    if (updateBytes) {
      this.bytes = bytes;
    }
    return { bytes, historyIndex: response.historyIndex };
  }

  resolveSerialize(id: number, dataUrl: string, historyIndex: number): void {
    const pending = this.pending.get(id);
    if (!pending) {
      return;
    }
    this.pending.delete(id);
    clearTimeout(pending.timer);
    pending.resolve({ dataUrl, historyIndex });
  }

  dispose(): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error(hostStrings().documentClosed));
    }
    this.pending.clear();
    this.panel = undefined;
  }
}

export class PixelEditorProvider implements vscode.CustomEditorProvider<PixelDocument> {
  private readonly changeEmitter = new vscode.EventEmitter<
    vscode.CustomDocumentContentChangeEvent<PixelDocument> | vscode.CustomDocumentEditEvent<PixelDocument>
  >();

  readonly onDidChangeCustomDocument = this.changeEmitter.event;

  private template: string | undefined;
  private activePanel: vscode.WebviewPanel | undefined;
  private activeDocument: PixelDocument | undefined;
  private saveAsDialogOpen = false;
  private readonly panels = new Set<vscode.WebviewPanel>();

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly license: LicenseService
  ) {}

  register(): vscode.Disposable {
    return vscode.window.registerCustomEditorProvider(VIEW_TYPE, this, {
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: false
    });
  }

  private isPro(): boolean {
    return this.license.current.active;
  }

  broadcastLicense(): void {
    const status = this.license.current;
    const message: HostMessage = {
      type: 'license',
      active: status.active,
      email: status.email
    };
    for (const panel of this.panels) {
      void panel.webview.postMessage(message);
    }
  }

  triggerAction(action: EditorAction): void {
    void this.activePanel?.webview.postMessage({ type: 'action', action } satisfies HostMessage);
  }

  async saveAs(): Promise<void> {
    if (this.saveAsDialogOpen) {
      return;
    }
    this.saveAsDialogOpen = true;
    try {
      await this.saveAsInternal();
    } finally {
      this.saveAsDialogOpen = false;
    }
  }

  private async saveAsInternal(): Promise<void> {
    const document = this.activeDocument;
    if (!document) {
      return;
    }
    const strings = hostStrings();
    const currentFormat = formatForUri(document.uri);
    const items: Array<vscode.QuickPickItem & { format: ImageFormat }> = [
      {
        label: strings.pngFormatLabel,
        format: 'png'
      },
      {
        label: strings.projectFormatLabel,
        description: this.isPro() ? undefined : strings.proOnly,
        format: 'passe'
      }
    ];
    const choice = await vscode.window.showQuickPick(items, {
      title: strings.saveAsTitle,
      placeHolder: strings.saveAsPlaceholder
    });
    if (!choice) {
      return;
    }
    if (choice.format === 'passe' && !this.isPro()) {
      await promptUpgrade(strings.proRequiredForProject);
      return;
    }
    if (choice.format === currentFormat) {
      await vscode.commands.executeCommand('workbench.action.files.saveAs');
      return;
    }
    const filters =
      choice.format === 'passe'
        ? { [strings.projectFilter]: ['passe'] }
        : { [strings.pngFilter]: ['png'] };
    const destination = await vscode.window.showSaveDialog({
      title: strings.saveAsTitle,
      defaultUri: defaultSaveUri(document.uri, choice.format),
      filters
    });
    if (!destination) {
      return;
    }
    try {
      const result = await document.serialize(choice.format, false, this.isPro());
      await vscode.workspace.fs.writeFile(destination, result.bytes);
      await vscode.commands.executeCommand('vscode.openWith', destination, VIEW_TYPE);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      void vscode.window.showErrorMessage(`${strings.saveFailed}: ${message}`);
    }
  }

  private getLanguageInfo(): LanguageInfo {
    const raw = vscode.workspace.getConfiguration('pixelArt').get<string>('language', 'auto');
    const preference = isLanguagePreference(raw) ? raw : 'auto';
    const systemLanguage: UILanguage = vscode.env.language.toLowerCase().startsWith('es') ? 'es' : 'en';
    return {
      language: preference === 'auto' ? systemLanguage : preference,
      preference,
      systemLanguage
    };
  }

  async openCustomDocument(
    uri: vscode.Uri,
    openContext: vscode.CustomDocumentOpenContext
  ): Promise<PixelDocument> {
    let bytes: Uint8Array;
    if (openContext.backupId) {
      try {
        bytes = await vscode.workspace.fs.readFile(vscode.Uri.parse(openContext.backupId));
      } catch (error) {
        console.warn(hostStrings().backupReadFailed, error);
        bytes = await vscode.workspace.fs.readFile(uri);
      }
    } else {
      bytes = await vscode.workspace.fs.readFile(uri);
    }
    return new PixelDocument(uri, bytes);
  }

  async resolveCustomEditor(
    document: PixelDocument,
    panel: vscode.WebviewPanel
  ): Promise<void> {
    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'media')]
    };

    const subscription = panel.webview.onDidReceiveMessage(async (raw: unknown) => {
      const message = parseWebviewMessage(raw);
      if (!message) {
        return;
      }
      switch (message.type) {
        case 'ready':
          document.sendInit(this.getLanguageInfo(), this.isPro());
          break;
        case 'dirty':
          if (message.dirty) {
            this.changeEmitter.fire({ document });
          }
          break;
        case 'serialized':
          document.resolveSerialize(message.id, message.dataUrl, message.historyIndex);
          break;
        case 'setLanguage':
          try {
            await vscode.workspace
              .getConfiguration('pixelArt')
              .update('language', message.preference, vscode.ConfigurationTarget.Global);
          } catch (error) {
            console.warn(hostStrings().languageUpdateFailed, error);
            void vscode.window.showWarningMessage(hostStrings().languageUpdateFailed);
          }
          break;
        case 'focusState':
          await vscode.commands.executeCommand('setContext', 'pixelArt.focused', message.focused);
          await vscode.commands.executeCommand('setContext', 'pixelArt.editingText', message.editing);
          break;
        case 'save':
          await vscode.commands.executeCommand('workbench.action.files.save');
          break;
        case 'saveAs':
          await this.saveAs();
          break;
        case 'openPro':
          await openProPage();
          break;
        case 'activateLicense': {
          const result = await this.license.activate(message.key);
          document.post({
            type: 'licenseResult',
            success: result.success,
            message: result.message
          });
          break;
        }
      }
    });

    const languageSubscription = vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('pixelArt.language')) {
        document.post({ type: 'language', ...this.getLanguageInfo() });
      }
    });

    document.attach(panel);
    this.panels.add(panel);
    this.activePanel = panel;
    this.activeDocument = document;
    panel.onDidChangeViewState((event) => {
      if (event.webviewPanel.active) {
        this.activePanel = panel;
        this.activeDocument = document;
      }
    });
    panel.webview.html = await this.buildHtml(panel.webview);

    panel.onDidDispose(() => {
      subscription.dispose();
      languageSubscription.dispose();
      document.detach(panel);
      this.panels.delete(panel);
      if (this.activePanel === panel) {
        this.activePanel = undefined;
      }
      if (this.activeDocument === document) {
        this.activeDocument = undefined;
      }
    });
  }

  async saveCustomDocument(document: PixelDocument): Promise<void> {
    await this.write(document, document.uri);
  }

  async saveCustomDocumentAs(document: PixelDocument, destination: vscode.Uri): Promise<void> {
    await this.write(document, destination);
  }

  private async write(document: PixelDocument, destination: vscode.Uri): Promise<void> {
    try {
      const format = formatForUri(destination);
      const result = await document.serialize(format, true, this.isPro());
      await vscode.workspace.fs.writeFile(destination, result.bytes);
      document.setBytes(result.bytes);
      document.post({ type: 'saved', historyIndex: result.historyIndex });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      document.post({ type: 'saveError', message });
      void vscode.window.showErrorMessage(`${hostStrings().saveFailed}: ${message}`);
      throw error;
    }
  }

  async revertCustomDocument(document: PixelDocument): Promise<void> {
    const bytes = await vscode.workspace.fs.readFile(document.uri);
    document.setBytes(bytes);
    document.sendReload(this.getLanguageInfo(), this.isPro());
  }

  async backupCustomDocument(
    document: PixelDocument,
    context: vscode.CustomDocumentBackupContext
  ): Promise<vscode.CustomDocumentBackup> {
    const destination = context.destination;
    try {
      const result = await document.serialize(undefined, true, this.isPro());
      await vscode.workspace.fs.writeFile(destination, result.bytes);
      document.setBytes(result.bytes);
    } catch (error) {
      console.warn(hostStrings().backupCreateFailed, error);
    }
    return {
      id: destination.toString(),
      delete: async () => {
        try {
          await vscode.workspace.fs.delete(destination, { useTrash: false });
        } catch (error) {
          console.warn(hostStrings().backupDeleteFailed, error);
        }
      }
    };
  }

  private async buildHtml(webview: vscode.Webview): Promise<string> {
    if (this.template === undefined) {
      const templateUri = vscode.Uri.joinPath(this.context.extensionUri, 'media', 'editor.html');
      this.template = Buffer.from(await vscode.workspace.fs.readFile(templateUri)).toString('utf8');
    }

    const nonce = randomBytes(16).toString('base64');
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'main.js'));
    const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'style.css'));
    const csp = [
      "default-src 'none'",
      `img-src ${webview.cspSource} data: blob:`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `script-src 'nonce-${nonce}'`,
      `font-src ${webview.cspSource}`
    ].join('; ');

    return this.template
      .replaceAll('__CSP__', csp)
      .replaceAll('__SCRIPT_URI__', scriptUri.toString())
      .replaceAll('__STYLE_URI__', styleUri.toString())
      .replaceAll('__NONCE__', nonce)
      .replaceAll('__LANGUAGE__', this.getLanguageInfo().language);
  }

  dispose(): void {
    this.changeEmitter.dispose();
  }
}
