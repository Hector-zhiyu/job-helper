// 简历文件读取：PDF（pdf.js，按版面还原行、处理双栏）、Word（mammoth）、图片、纯文本
import type { Line } from '../../shared/resume';
import { readFile } from '../common/lib';

export interface Extracted {
  kind: 'pdf' | 'docx' | 'image' | 'text';
  text: string; lines: Line[];
  pdfBase64?: string;          // 给支持原生 PDF 的模型（Claude）
  images?: string[];           // 扫描件 / 图片简历，给视觉模型
  scanned?: boolean;
  file: { name: string; type: string; dataUrl: string };
}

const w = window as any;

async function pdfLines(buf: ArrayBuffer) {
  const lib = w.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  // 中文 PDF 常用非嵌入字体，需要 CMap 才能还原文字
  const pdf = await lib.getDocument({ data: buf.slice(0), isEvalSupported: false, cMapUrl: 'vendor/cmaps/', cMapPacked: true, standardFontDataUrl: 'vendor/standard_fonts/' }).promise;
  const out: Line[] = [];
  const images: string[] = [];
  let charCount = 0;
  for (let pn = 1; pn <= Math.min(pdf.numPages, 6); pn++) {
    const page = await pdf.getPage(pn);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = (tc.items as any[]).filter((i) => i.str && i.str.trim()).map((i) => ({
      str: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 10,
      bold: /bold|black|heavy|semibold|medium/i.test(tc.styles[i.fontName]?.fontFamily || '') || /bold|black|heavy/i.test(i.fontName)
    }));
    charCount += items.reduce((a, i) => a + i.str.length, 0);
    // 1) 按纵坐标归行
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: typeof items[] = [];
    for (const it of items) {
      const row = rows.find((r) => Math.abs(r[0].y - it.y) < Math.max(2, it.h * 0.45));
      row ? row.push(it) : rows.push([it]);
    }
    rows.forEach((r) => r.sort((a, b) => a.x - b.x));
    // 2) 判断双栏：很多行在页面中部有大间隔
    const gapMin = vp.width * 0.06;
    const splitRow = (r: typeof items) => {
      const segs: typeof items[] = [[r[0]]];
      for (let i = 1; i < r.length; i++) { const prev = r[i - 1]; if (r[i].x - (prev.x + prev.w) > gapMin) segs.push([r[i]]); else segs[segs.length - 1].push(r[i]); }
      return segs;
    };
    // 找出最常见的“第二栏起点”：多行在同一个 x 附近开始新的一段
    const starts: number[] = [];
    for (const r of rows) { const segs = splitRow(r); for (let i = 1; i < segs.length; i++) starts.push(segs[i][0].x); }
    let boundary = 0, best = 0;
    for (const x of starts) { if (x < vp.width * 0.22 || x > vp.width * 0.78) continue; const n = starts.filter((y) => Math.abs(y - x) < 14).length; if (n > best) { best = n; boundary = x; } }
    const twoCol = rows.length > 6 && best >= Math.max(3, rows.length * 0.15);
    const toLine = (seg: typeof items): Line => {
      let t = ''; let lastEnd = -1;
      for (const it of seg) { if (lastEnd >= 0 && it.x - lastEnd > it.h * 0.25 && !/[一-龥]$/.test(t)) t += ' '; t += it.str; lastEnd = it.x + it.w; }
      return { text: t.trim(), bold: seg.every((s) => s.bold), size: Math.max(...seg.map((s) => s.h)), page: pn };
    };
    if (twoCol) {
      const left: Line[] = [], right: Line[] = [], head: Line[] = [];
      const firstSplit = rows.findIndex((r) => splitRow(r).some((s) => s[0].x >= boundary - 14));
      rows.forEach((r, i) => { for (const s of splitRow(r)) (i < firstSplit && s[0].x < boundary - 14 ? head : s[0].x < boundary - 14 ? left : right).push(toLine(s)); });
      out.push(...head); // 顶部通栏（姓名、求职意向）放最前
      // 窄的一栏通常是联系方式/技能侧栏，放后面；宽的一栏是主体
      const lw = left.reduce((a, l) => a + l.text.length, 0), rw = right.reduce((a, l) => a + l.text.length, 0);
      out.push(...(lw >= rw ? [...left, ...right] : [...right, ...left]));
    } else out.push(...rows.map(toLine));
    // 3) 文字太少说明是扫描件：渲染成图片给视觉模型
    if (pn <= 3 && items.length < 15) {
      const v2 = page.getViewport({ scale: 1.6 }); const c = document.createElement('canvas'); c.width = v2.width; c.height = v2.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: v2 }).promise; images.push(c.toDataURL('image/jpeg', 0.85));
    }
  }
  return { lines: out.filter((l) => l.text), images, scanned: charCount < 80 };
}

export async function extractResume(file: File): Promise<Extracted> {
  const dataUrl: string = await readFile(file);
  const meta = { name: file.name, type: file.type || '', dataUrl };
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const buf: ArrayBuffer = await readFile(file, 'buffer');
    const r = await pdfLines(buf);
    return { kind: 'pdf', text: r.lines.map((l) => l.text).join('\n'), lines: r.lines, pdfBase64: dataUrl.split(',')[1], images: r.images.length ? r.images : undefined, scanned: r.scanned, file: meta };
  }
  if (name.endsWith('.docx')) {
    const buf: ArrayBuffer = await readFile(file, 'buffer');
    const res = await w.mammoth.extractRawText({ arrayBuffer: buf });
    const lines = String(res.value || '').split(/\n+/).map((t) => ({ text: t.trim() })).filter((l) => l.text);
    return { kind: 'docx', text: lines.map((l) => l.text).join('\n'), lines, file: meta };
  }
  if (/\.(png|jpe?g|webp)$/.test(name) || file.type.startsWith('image/')) {
    return { kind: 'image', text: '', lines: [], images: [dataUrl], scanned: true, file: meta };
  }
  if (name.endsWith('.doc')) throw new Error('旧版 .doc 文件读不了，请另存为 .docx 或 PDF');
  const text: string = await readFile(file, 'text');
  const lines = text.split(/\n+/).map((t) => ({ text: t.trim() })).filter((l) => l.text);
  return { kind: 'text', text, lines, file: meta };
}
