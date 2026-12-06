/** Hands a prepared CSV text to the browser as a file. Browser only. */
export function downloadCsv(filename: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  /* Safari on iPad starts the download after the click returns. */
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
