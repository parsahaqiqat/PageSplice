// Small deterministic PDFs, with real text and mixed geometry. No renderer or
// optional ML runtime is required to produce test inputs.
export function pdf(pages) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const kids = [];
  for (const [
    index,
    { title, subtitle, width = 612, height = 792 },
  ] of pages.entries()) {
    const pageId = objects.length + 1;
    const streamId = pageId + 1;
    kids.push(`${pageId} 0 R`);
    const escape = (s) => s.replace(/[\\()]/g, "\\$&");
    const stream = `q\n1 1 1 rg 0 0 ${width} ${height} re f\n0.086 0.09 0.106 rg\nBT /F1 9 Tf 50 ${height - 52} Td (PAGE / SPLICE) Tj ET\n0.89 0.89 0.91 RG 50 ${height - 70} m ${width - 50} ${height - 70} l S\nBT /F1 32 Tf 50 ${height - 145} Td (${escape(title)}) Tj ET\nBT /F1 12 Tf 50 ${height - 180} Td (${escape(subtitle)}) Tj ET\n1 0.357 0.137 rg 50 ${height - 370} 220 135 re f\n0.086 0.09 0.106 rg 330 ${height - 370} 170 135 re f\n0.086 0.09 0.106 rg\nBT /F1 12 Tf 50 ${height - 430} Td (A little order. A lot of possibility.) Tj ET\nBT /F1 11 Tf 50 ${height - 458} Td (Select pages in the sidebar. Copy them into another document.) Tj ET\nBT /F1 11 Tf 50 ${height - 482} Td (Your originals stay unchanged when you save a new PDF.) Tj ET\n0.39 0.40 0.42 rg\nBT /F1 9 Tf 50 38 Td (Made for the way you work.) Tj ET\nBT /F1 9 Tf ${width - 65} 38 Td (${index + 1}) Tj ET\nQ`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`,
    );
    objects.push(
      `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    );
  }
  objects[1] = `<< /Type /Pages /Count ${pages.length} /Kids [${kids.join(" ")}] >>`;
  let output = "%PDF-1.7\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(output));
    output += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(output);
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((n) => `${String(n).padStart(10, "0")} 00000 n \n`)
    .join(
      "",
    )}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return output;
}
