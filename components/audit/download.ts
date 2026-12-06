/** Hands the viewer a CSV file built in the browser. */
export function downloadCsv(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  /* Safari starts the download a moment after the click. */
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
