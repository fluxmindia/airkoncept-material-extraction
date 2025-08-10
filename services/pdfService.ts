
import { PdfPage } from '../types';

// pdfjsLib is loaded from CDN in index.html
declare const pdfjsLib: any;

let pdfDocument: any = null;

async function getPdfDocument(file: File) {
    if (!pdfDocument) {
        const arrayBuffer = await file.arrayBuffer();
        pdfDocument = await pdfjsLib.getDocument(arrayBuffer).promise;
    }
    return pdfDocument;
}

export async function processPdf(
    file: File, 
    onProgress: (progress: number) => void
): Promise<Omit<PdfPage, 'pageType'>[]> {
  const pdf = await getPdfDocument(file);
  const numPages = pdf.numPages;
  const pages: Omit<PdfPage, 'pageType'>[] = [];

  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    // Render at 150 DPI for list view
    const viewport = page.getViewport({ scale: 150 / 72 });

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.height = viewport.height;
    canvas.width = viewport.width;

    const textContent = await page.getTextContent();
    const pageText = textContent.items.map((item: any) => item.str).join(' ');

    if (context) {
        await page.render({
            canvasContext: context,
            viewport: viewport,
        }).promise;

        const imageDataUrl = canvas.toDataURL('image/png');
        const base64 = imageDataUrl.split(',')[1];

        pages.push({
            pageNumber: i,
            imageBase64: base64,
            text: pageText
        });
    }

    onProgress(((i / numPages) * 100));
  }

  return pages;
}

export async function getPageDims(pageIndex: number): Promise<{width: number, height: number}> {
    if (!pdfDocument) throw new Error("PDF not loaded");
    const page = await pdfDocument.getPage(pageIndex);
    const viewport = page.getViewport({ scale: 1.0 });
    return { width: viewport.width, height: viewport.height };
}

export function mapPdfToImg(bboxPdf: [number, number, number, number], imgWidth: number, imgHeight: number, pdfWidth: number, pdfHeight: number): [number, number, number, number] {
    const [x1, y1, x2, y2] = bboxPdf;
    const scaleX = imgWidth / pdfWidth;
    const scaleY = imgHeight / pdfHeight;
    return [x1 * scaleX, y1 * scaleY, (x2 - x1) * scaleX, (y2 - y1) * scaleY];
}

export async function cropImage(pageIndex: number, bbox: [number, number, number, number]): Promise<Blob> {
    if (!pdfDocument) throw new Error("PDF not loaded");
    const page = await pdfDocument.getPage(pageIndex);
    // Render at 300 DPI for high-quality crops
    const viewport = page.getViewport({ scale: 300 / 72 });

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error("Canvas context not available");

    canvas.height = viewport.height;
    canvas.width = viewport.width;

    await page.render({ canvasContext: context, viewport: viewport }).promise;

    const [x, y, w, h] = bbox;
    const imageData = context.getImageData(x, y, w, h);
    
    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = w;
    cropCanvas.height = h;
    const cropCtx = cropCanvas.getContext('2d');
    if (!cropCtx) throw new Error("Crop canvas context not available");

    cropCtx.putImageData(imageData, 0, 0);

    return new Promise((resolve) => {
        cropCanvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else throw new Error("Failed to create blob from canvas");
        }, 'image/png');
    });
}
