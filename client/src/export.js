const fields = [
  "id",
  "title",
  "description",
  "project",
  "priority",
  "status",
  "dueDate",
  "createdAt",
];
export function cell(value) {
  let text = String(value ?? "");
  if (/^[\s\u0000-\u001f]*[=+@-]/u.test(text) || /^[\t\r\n]/.test(text))
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function csv(rows) {
  return [
    fields.join(","),
    ...rows.map((row) => fields.map((key) => cell(row[key])).join(",")),
  ].join("\r\n");
}
export function download(rows) {
  const url = URL.createObjectURL(
    new Blob(["\ufeff", csv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "BugPilot-issues.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
