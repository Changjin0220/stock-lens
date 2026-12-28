// 리포트를 이미지(PNG)나 PDF로 저장 (공유용)
export async function exportNode(id: string, name: string, kind: 'png' | 'pdf') {
  const node = document.getElementById(id);
  if (!node) return;
  const { toCanvas } = await import('html-to-image');
  document.body.classList.add('export-mode');
  try {
    const canvas = await toCanvas(node, {
      pixelRatio: 2,
      backgroundColor: '#f3f5f8',
      filter: (el) => !(el instanceof HTMLElement && el.classList.contains('no-export')),
    });
    const date = new Date().toISOString().slice(0, 10);
    const file = `${name}-${date}`;
    if (kind === 'png') {
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `${file}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
    const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
    const scale = pw / canvas.width;
    const sliceH = Math.floor(ph / scale);
    for (let y = 0, page = 0; y < canvas.height; y += sliceH, page++) {
      const part = document.createElement('canvas');
      part.width = canvas.width;
      part.height = Math.min(sliceH, canvas.height - y);
      part.getContext('2d')!.drawImage(canvas, 0, y, canvas.width, part.height, 0, 0, canvas.width, part.height);
      if (page) pdf.addPage();
      pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pw, part.height * scale);
    }
    pdf.save(`${file}.pdf`);
  } finally {
    document.body.classList.remove('export-mode');
  }
}
