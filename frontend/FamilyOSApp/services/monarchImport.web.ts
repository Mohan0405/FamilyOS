/** Opens a native browser file picker, returns CSV text or null if cancelled. */
export async function pickCSVFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type   = 'file';
    input.accept = '.csv,text/csv,text/comma-separated-values';

    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) { resolve(null); return; }
      const reader = new FileReader();
      reader.onload  = (ev) => resolve((ev.target?.result as string) ?? null);
      reader.onerror = () => resolve(null);
      reader.readAsText(file);
    };

    // Needed for some browsers: no click without being in DOM
    input.style.display = 'none';
    document.body.appendChild(input);
    input.click();
    // clean up after a tick so the dialog can open
    setTimeout(() => document.body.removeChild(input), 500);
  });
}
