// Atlas chữ tiếng Việt vẽ bằng canvas: biển hiệu, biển số, mặt đồng hồ.
import * as THREE from 'three';

const SIZE = 2048;
export const R = {}; // tên -> [u, v, rộng, cao]
const slot = (name, x, y, w, h) => { R[name] = [x / SIZE, 1 - (y + h) / SIZE, w / SIZE, h / SIZE]; };

const SIGN = [
  ['chaoluon', 'CHÁO LƯƠN', 'Đặc sản xứ Nghệ', '#b3261e', '#ffe9a8'], ['banhmuot', 'BÁNH MƯỚT', 'Lòng gà – xáo', '#1f6b45', '#fff6d8'],
  ['pho', 'PHỞ BÒ', '42 Lê Mao – Vinh', '#f2e6c4', '#a3201a'], ['caphe', 'CÀ PHÊ MUỐI', 'Pha phin – mang về', '#4a2f22', '#f6dfb4'],
  ['banhmi', 'BÁNH MÌ', 'Pa tê – chả nóng', '#f0b324', '#7a1c10'], ['nuocmia', 'NƯỚC MÍA', 'Mát lạnh – 10k', '#2f8a3c', '#ffffff'],
  ['suaxe', 'SỬA XE MÁY', 'Vá lốp – thay dầu', '#1d4f91', '#ffffff'], ['nhathuoc', 'NHÀ THUỐC', 'Hồng Lam', '#ffffff', '#0d7a45'],
  ['haisan', 'HẢI SẢN NƯỚNG', 'Tươi sống – Cửa Lò', '#0f5f8c', '#ffffff'], ['muc', 'MỰC NHÁY', 'Ghẹ – tôm – ốc', '#c2410c', '#fff3d0'],
  ['khachsan', 'KHÁCH SẠN BIỂN XANH', 'Phòng view biển', '#0b3d63', '#ffd76a'], ['nhanghi2', 'NHÀ NGHỈ SÓNG VỖ', 'Còn phòng', '#8a1f2b', '#ffffff'],
  ['resort', 'KHÁCH SẠN PHI LAO', 'Lễ tân 24/24', '#e9e2cf', '#1d5b4a'], ['cho', 'CHỢ HẢI SẢN CỬA LÒ', 'Kính chào quý khách', '#a02a1f', '#ffe27a'],
  ['benthuy', 'CẦU BẾN THỦY', 'Sông Lam – Nghệ An', '#1d4f91', '#ffffff'], ['taxi', 'NGHỆ AN TAXI', '0238 • xe điện', '#f4f6f4', '#0c7f78'],
];

export function makeAtlas() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const g = cv.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const font = (px, w = 800) => (g.font = `${w} ${px}px "Be Vietnam Pro", sans-serif`);
  const text = (s, x, y, px, max, w) => { font(px, w); g.fillText(s, x, y, max); };

  SIGN.forEach(([id, t, sub, bg, fg], i) => {
    const x = (i % 2) * 1024, y = Math.floor(i / 2) * 160;
    g.fillStyle = bg; g.fillRect(x, y, 1024, 160);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(x + 14, y + 12, 996, 136);
    g.fillStyle = fg; text(t, x + 512, y + 66, 82, 940); text(sub, x + 512, y + 128, 34, 900, 600);
    slot(id, x, y, 1024, 160);
  });
  // chữ CỬA LÒ lớn
  g.fillStyle = '#f7f4ea'; g.fillRect(0, 1280, 1024, 260);
  g.fillStyle = '#d0342c'; text('CỬA LÒ', 512, 1420, 215, 960, 900);
  slot('cualo', 0, 1280, 1024, 260);
  // biển dọc
  [['comphong', ['CƠM', 'PHỞ'], '#c4261d'], ['nhanghi', ['NHÀ', 'NGHỈ'], '#1d5b9a'], ['sim', ['SIM', 'THẺ'], '#22824a']].forEach(([id, ls, bg], i) => {
    const x = 1056 + i * 160;
    g.fillStyle = bg; g.fillRect(x, 1280, 150, 340);
    g.fillStyle = '#fff'; ls.forEach((l, k) => text(l, x + 75, 1370 + k * 150, 62, 138));
    slot(id, x, 1280, 150, 340);
  });
  // mặt đồng hồ chỉ 5 giờ
  const cx = 1700, cy = 1440;
  g.fillStyle = '#fbf8ee'; g.fillRect(cx - 150, cy - 150, 300, 300);
  g.strokeStyle = '#222'; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, 138, 0, 7); g.stroke();
  g.fillStyle = '#222';
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; text(String(i), cx + Math.sin(a) * 108, cy - Math.cos(a) * 108, 30, 60); }
  const hand = (a, len, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len); g.stroke(); };
  hand((5 / 12) * Math.PI * 2, 66, 13); hand(0, 104, 7);
  slot('clock', cx - 150, cy - 150, 300, 300);
  // biển số xe máy: 16 cái, cột dọc cách đều để dịch bằng uv
  for (let i = 0; i < 16; i++) {
    const x = 1536 + (i >> 3) * 0, y = 1620 + i * 0;
    void x; void y;
  }
  const plate = (id, x, y, w, h, lines, bg = '#f6f6f2') => {
    g.fillStyle = bg; g.fillRect(x, y, w, h);
    g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(x + 4, y + 4, w - 8, h - 8);
    g.fillStyle = '#111';
    lines.forEach((l, k) => text(l, x + w / 2, y + (h / (lines.length + 0.15)) * (k + 0.6), h / lines.length * 0.74, w - 14));
    slot(id, x, y, w, h);
  };
  // xe máy: 8 biển xếp dọc, ô tô: 8 biển xếp dọc
  for (let i = 0; i < 8; i++) plate('mp' + i, 1888, 1032 + i * 126, 156, 120, [`37-${'XBCEGHKL'[i]}1`, `${234 + i * 87}.${String(56 + i * 11).padStart(2, '0')}`]);
  for (let i = 0; i < 8; i++) plate('cp' + i, 0, 1550 + i * 60, 260, 56, [`37A-${123 + i * 91}.${String(45 + i * 7).padStart(2, '0')}`]);
  plate('taxiplate', 280, 1550, 260, 76, ['37E-068.37'], '#f7c81e');

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
export const PLATE_STEP_BIKE = 126 / SIZE, PLATE_STEP_CAR = 60 / SIZE;
