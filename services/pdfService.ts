
import { PdfPage } from '../types';

// pdfjsLib is loaded from CDN in index.html
declare const pdfjsLib: any;

export async function processPdf(
    file: File, 
    onProgress: (progress: number) => void
): Promise<Omit<PdfPage, 'pageType'>[]> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
  const numPages = pdf.numPages;
  const pages: Omit<PdfPage, 'pageType'>[] = [];

  for (let i = 1; i <= numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1.5 }); // Use a moderate scale for balance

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