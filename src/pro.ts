import * as vscode from 'vscode';
import { PRO_URL } from './edition';
import { hostStrings } from './hostStrings';

export async function openProPage(): Promise<void> {
  if (!PRO_URL) {
    void vscode.window.showInformationMessage(hostStrings().proNotAvailable);
    return;
  }
  await vscode.env.openExternal(vscode.Uri.parse(PRO_URL));
}

export async function promptUpgrade(message: string): Promise<void> {
  const strings = hostStrings();
  const choice = await vscode.window.showWarningMessage(message, strings.enterLicense, strings.buyPro);
  if (choice === strings.enterLicense) {
    await vscode.commands.executeCommand('pixelArt.enterLicense');
    return;
  }
  if (choice === strings.buyPro) {
    await openProPage();
  }
}
