/**
 * lil-gui control panel: bleaching slider (wired to the M3 setBleaching
 * pathway), screensaver toggle, photo button.
 */

import GUI from 'lil-gui';

export interface PanelOptions {
  setBleaching: (t: number) => void;
  setScreensaver: (on: boolean) => void;
  photo: () => void;
}

export interface Panel {
  gui: GUI;
  /** Untick the screensaver box when user input exits drift mode. */
  syncScreensaver: (on: boolean) => void;
}

export function buildPanel(opts: PanelOptions): Panel {
  const gui = new GUI({ title: 'Reefgen' });
  const state = { bleaching: 0, screensaver: false, photo: opts.photo };

  gui.add(state, 'bleaching', 0, 1, 0.01).name('Bleaching').onChange(opts.setBleaching);
  const saverCtrl = gui
    .add(state, 'screensaver')
    .name('Screensaver')
    .onChange(opts.setScreensaver);
  gui.add(state, 'photo').name('Photo (P)');

  return {
    gui,
    syncScreensaver: (on: boolean) => {
      state.screensaver = on;
      saverCtrl.updateDisplay();
    },
  };
}
