import * as vscode from 'vscode';
import { homedir } from 'node:os';
import { FREE_MAX_SIZE } from './edition';
import { hostStrings } from './hostStrings';
import { LicenseService } from './license';
import { PixelEditorProvider, VIEW_TYPE } from './pixelEditorProvider';
import { createBlankPng } from './png';
import { promptUpgrade } from './pro';

function validateDimension(value: string): string | undefined {
  const size = Number(value);
  if (!Number.isInteger(size) || size < 1) {
    return hostStrings().invalidDimension;
  }
  return undefined;
}

async function newSprite(isPro: boolean): Promise<void> {
  const strings = hostStrings();
  const widthText = await vscode.window.showInputBox({
    title: strings.newSpriteTitle,
    prompt: strings.widthPrompt,
    value: '32',
    validateInput: validateDimension
  });
  if (widthText === undefined) {
    return;
  }

  const heightText = await vscode.window.showInputBox({
    title: strings.newSpriteTitle,
    prompt: strings.heightPrompt,
    value: widthText,
    validateInput: validateDimension
  });
  if (heightText === undefined) {
    return;
  }

  const requestedWidth = Number(widthText);
  const requestedHeight = Number(heightText);
  if (!isPro && (requestedWidth > FREE_MAX_SIZE || requestedHeight > FREE_MAX_SIZE)) {
    await promptUpgrade(strings.freeDimensionLimit);
    return;
  }

  const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
  const defaultUri = vscode.Uri.joinPath(workspaceFolder?.uri ?? vscode.Uri.file(homedir()), 'sprite.png');

  const destination = await vscode.window.showSaveDialog({
    title: strings.saveTitle,
    defaultUri,
    filters: { [strings.pngFilter]: ['png'] }
  });
  if (!destination) {
    return;
  }

  try {
    const width = Number(widthText);
    const height = Number(heightText);
    const bytes = createBlankPng(width, height);
    await vscode.workspace.fs.writeFile(destination, bytes);
    await vscode.commands.executeCommand('vscode.openWith', destination, VIEW_TYPE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    void vscode.window.showErrorMessage(`${strings.saveFailed}: ${message}`);
  }
}

async function openWithPixelEditor(resource?: vscode.Uri): Promise<void> {
  let uri = resource;
  if (!uri || uri.scheme === 'output') {
    const strings = hostStrings();
    const selection = await vscode.window.showOpenDialog({
      title: strings.openImageTitle,
      canSelectMany: false,
      filters: {
        [strings.pngFilter]: ['png'],
        [strings.projectFilter]: ['passe']
      }
    });
    uri = selection?.[0];
  }
  if (!uri) {
    return;
  }
  await vscode.commands.executeCommand('vscode.openWith', uri, VIEW_TYPE);
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const license = new LicenseService(context);
  await license.initialize();
  const provider = new PixelEditorProvider(context, license);
  context.subscriptions.push(
    license,
    provider.register(),
    provider,
    license.onDidChange(() => provider.broadcastLicense()),
    vscode.commands.registerCommand('pixelArt.undo', () => provider.triggerAction('undo')),
    vscode.commands.registerCommand('pixelArt.redo', () => provider.triggerAction('redo')),
    vscode.commands.registerCommand('pixelArt.copy', () => provider.triggerAction('copy')),
    vscode.commands.registerCommand('pixelArt.cut', () => provider.triggerAction('cut')),
    vscode.commands.registerCommand('pixelArt.paste', () => provider.triggerAction('paste')),
    vscode.commands.registerCommand('pixelArt.selectAll', () => provider.triggerAction('selectAll')),
    vscode.commands.registerCommand('pixelArt.deselect', () => provider.triggerAction('deselect')),
    vscode.commands.registerCommand('pixelArt.saveAs', () => provider.saveAs()),
    vscode.commands.registerCommand('pixelArt.newSprite', () => newSprite(license.current.active)),
    vscode.commands.registerCommand('pixelArt.openWith', openWithPixelEditor),
    vscode.commands.registerCommand('pixelArt.enterLicense', async () => {
      const strings = hostStrings();
      const key = await vscode.window.showInputBox({
        title: strings.licenseTitle,
        prompt: strings.licensePrompt,
        ignoreFocusOut: true
      });
      if (key === undefined) {
        return;
      }
      const result = await license.activate(key);
      if (result.success) {
        void vscode.window.showInformationMessage(strings.licenseActivated);
      } else {
        void vscode.window.showErrorMessage(result.message ?? strings.licenseInvalid);
      }
    }),
    vscode.commands.registerCommand('pixelArt.removeLicense', async () => {
      const strings = hostStrings();
      const choice = await vscode.window.showWarningMessage(
        strings.licenseRemoveConfirm,
        { modal: true },
        strings.removeLicense
      );
      if (choice !== strings.removeLicense) {
        return;
      }
      await license.deactivate();
      void vscode.window.showInformationMessage(strings.licenseDeactivated);
    })
  );
}

export function deactivate(): void {}
