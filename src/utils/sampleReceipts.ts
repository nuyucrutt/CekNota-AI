export interface SamplePreset {
  id: string;
  label: string;
  fileName: string;
  defaultContext: string;
  generateDataUrl: () => string;
}

function createStrukResmiImage(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 860;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Paper backdrop
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
  ctx.shadowBlur = 18;
  ctx.fillRect(70, 40, 500, 780);
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px monospace';
  ctx.fillText('INDOGROSIR MANDIRI JAYA', 320, 105);

  ctx.font = '15px monospace';
  ctx.fillStyle = '#334155';
  ctx.fillText('Jl. Fatmawati Raya No. 48, Jakarta Selatan', 320, 134);
  ctx.fillText('NPWP: 01.842.551.9-015.000', 320, 156);

  ctx.strokeStyle = '#94a3b8';
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(100, 180);
  ctx.lineTo(540, 180);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1e293b';
  ctx.font = '15px monospace';
  ctx.fillText('Tgl: 28/11/2026  10:14:22', 105, 210);
  ctx.fillText('Kasir: Rina   No: INV-261128-094', 105, 234);

  ctx.beginPath();
  ctx.moveTo(100, 254);
  ctx.lineTo(540, 254);
  ctx.stroke();

  const items = [
    ['Kertas A4 PaperOne 80gr', '2 x 52.000', '104.000'],
    ['Tinta Epson Hitam 003', '1 x 85.000', '85.000'],
    ['Pulpen Snowman V5 (Pack)', '1 x 24.000', '24.000'],
    ['Rokok Sampoerna Mild 16', '1 x 34.000', '34.000'],
  ];

  let y = 290;
  for (const [name, qtyPrice, total] of items) {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(name, 105, y);
    ctx.font = '15px monospace';
    ctx.fillStyle = '#334155';
    ctx.fillText(qtyPrice, 120, y + 24);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(total, 535, y + 24);
    ctx.textAlign = 'left';
    y += 66;
  }

  ctx.beginPath();
  ctx.moveTo(100, y + 8);
  ctx.lineTo(540, y + 8);
  ctx.stroke();

  y += 42;
  ctx.font = '16px monospace';
  ctx.fillText('Subtotal', 105, y);
  ctx.textAlign = 'right';
  ctx.fillText('Rp 247.000', 535, y);

  y += 30;
  ctx.textAlign = 'left';
  ctx.fillText('Diskon Member', 105, y);
  ctx.textAlign = 'right';
  ctx.fillText('-Rp 5.000', 535, y);

  y += 38;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL BAYAR', 105, y);
  ctx.textAlign = 'right';
  ctx.fillText('Rp 242.000', 535, y);

  y += 32;
  ctx.font = '15px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#334155';
  ctx.fillText('TUNAI', 105, y);
  ctx.textAlign = 'right';
  ctx.fillText('Rp 250.000', 535, y);

  y += 26;
  ctx.textAlign = 'left';
  ctx.fillText('KEMBALI', 105, y);
  ctx.textAlign = 'right';
  ctx.fillText('Rp 8.000', 535, y);

  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = '14px monospace';
  ctx.fillText('Terima kasih atas kunjungan Anda', 320, 775);

  return canvas.toDataURL('image/jpeg', 0.92);
}

function createNotaManualImage(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Nota kontan pinkish/cream paper
  ctx.fillStyle = '#fffbeb';
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 16;
  ctx.fillRect(45, 35, 670, 470);
  ctx.shadowBlur = 0;

  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 2;
  ctx.strokeRect(65, 55, 630, 430);

  // Header nota
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('TB. SUMBER REJEKI', 85, 92);
  ctx.font = '13px sans-serif';
  ctx.fillText('Alat Listrik, Bangunan & Perlengkapan Toko', 85, 114);
  ctx.fillText('Jl. Pasar Minggu No. 12', 85, 132);

  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('NOTA KONTAN', 515, 86);
  ctx.font = '14px sans-serif';
  ctx.fillText('Tgl: 28 / 11 / 2026', 515, 114);
  ctx.fillText('Kepada: Kantor UMKM', 515, 136);

  // Table header
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(80, 155, 600, 225);
  ctx.beginPath();
  ctx.moveTo(80, 190);
  ctx.lineTo(680, 190);
  ctx.moveTo(145, 155);
  ctx.lineTo(145, 380);
  ctx.moveTo(420, 155);
  ctx.lineTo(420, 380);
  ctx.moveTo(545, 155);
  ctx.lineTo(545, 380);
  ctx.stroke();

  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('BANYAK', 88, 177);
  ctx.fillText('NAMA BARANG', 215, 177);
  ctx.fillText('HARGA', 460, 177);
  ctx.fillText('JUMLAH', 585, 177);

  // Handwritten blue ink entries
  ctx.fillStyle = '#1d4ed8';
  ctx.font = 'italic 19px serif';
  const rows = [
    ['2 bh', 'Lampu LED Philips 12W', '45.000', '90.000'],
    ['1 bh', 'Stop Kontak Broco 4 Lubang', '38.000', '38.000'],
    ['1 rol', 'Isolasi Listrik Hitam', '10.000', '10.000'],
  ];

  let ry = 225;
  for (const [qty, item, price, total] of rows) {
    ctx.fillText(qty, 92, ry);
    ctx.fillText(item, 158, ry);
    ctx.fillText(price, 445, ry);
    ctx.fillText(total, 575, ry);
    ry += 46;
  }

  // Total & Signature
  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('JUMLAH Rp.', 440, 412);
  ctx.fillStyle = '#1d4ed8';
  ctx.font = 'italic bold 21px serif';
  ctx.fillText('138.000,-', 560, 412);

  ctx.fillStyle = '#1e3a8a';
  ctx.font = '13px sans-serif';
  ctx.fillText('Hormat kami,', 115, 418);

  // Hand-drawn signature scribble
  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(110, 455);
  ctx.bezierCurveTo(135, 425, 150, 470, 180, 442);
  ctx.bezierCurveTo(195, 430, 170, 468, 210, 450);
  ctx.stroke();

  // Stamp circle
  ctx.strokeStyle = 'rgba(220, 38, 38, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(245, 442, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(220, 38, 38, 0.65)';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('LUNAS', 228, 446);

  return canvas.toDataURL('image/jpeg', 0.92);
}

function createWarungGalonImage(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 680;
  canvas.height = 520;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Warm wooden warung counter background
  const grad = ctx.createLinearGradient(0, 0, 0, 520);
  grad.addColorStop(0, '#f1f5f9');
  grad.addColorStop(0.6, '#e2e8f0');
  grad.addColorStop(0.61, '#92400e');
  grad.addColorStop(1, '#78350f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Warung signage in background
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(70, 42, 260, 72);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('WARUNG BU SITI', 100, 78);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Sedia Air Galon & Minuman', 100, 100);

  // Draw 19L water gallon bottle
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(302, 130, 76, 36); // cap & neck
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.roundRect(235, 175, 210, 265, 28);
  ctx.fill();

  // Water highlight & label
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(255, 200, 26, 215);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(250, 255, 180, 72);
  ctx.fillStyle = '#0369a1';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AIR MINERAL', 340, 288);
  ctx.font = '14px sans-serif';
  ctx.fillText('GALON 19 LITER', 340, 312);

  // Caption overlay
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(420, 450, 240, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '13px monospace';
  ctx.fillText('Foto Barang Warung (Tanpa Nota)', 540, 478);

  return canvas.toDataURL('image/jpeg', 0.92);
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'struk-resmi',
    label: 'Contoh Struk Kasir',
    fileName: 'struk-indogrosir-sample.jpg',
    defaultContext: 'Pembelian ATK bulanan kantor di toko grosir',
    generateDataUrl: createStrukResmiImage,
  },
  {
    id: 'nota-manual',
    label: 'Contoh Nota Tulis Tangan',
    fileName: 'nota-tb-sumber-rejeki.jpg',
    defaultContext: 'Ganti lampu gudang dan stop kontak kasir',
    generateDataUrl: createNotaManualImage,
  },
  {
    id: 'warung-tanpa-nota',
    label: 'Contoh Foto Warung',
    fileName: 'foto-galon-warung.jpg',
    defaultContext: 'Beli 1 galon air minum isi ulang di warung depan Rp20.000',
    generateDataUrl: createWarungGalonImage,
  },
];
