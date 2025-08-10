import { GoogleGenerativeAI } from "@google/generative-ai";
import { Item, PdfPage, PageType, PAGE_TYPES } from '../types';
import { 
    PROMPT_VERSION,
    SCHEDULE_EXTRACTION_PROMPT_TEMPLATE, 
    MATERIALS_EXTRACTION_PROMPT,
    VERIFICATION_PROMPT,
    PAGE_CLASSIFICATION_PROMPT,
} from '../constants';

const apiKey = import.meta.env.VITE_API_KEY;
if (!apiKey) {
    throw new Error("VITE_API_KEY environment variable not set");
}

const genAI = new GoogleGenerativeAI(apiKey);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-pro" });

const MAX_RETRIES = 2;
const TIMEOUT_MS = 60000;

async function generateWithRetry(
    prompt: string,
    parts: any[] = [],
    isJson: boolean = true
) {
    for (let i = 0; i <= MAX_RETRIES; i++) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

            const result = await model.generateContent({
                contents: [{ role: "user", parts: [{ text: prompt }, ...parts] }],
                generationConfig: {
                    responseMimeType: isJson ? "application/json" : "text/plain",
                    temperature: 0,
                },
            }, { signal: controller.signal });
            
            clearTimeout(timeoutId);
            const response = result.response;
            return JSON.parse(response.text());

        } catch (error) {
            console.error(`Attempt ${i + 1} failed. Retrying in ${2 ** i}s...`, error);
            if (i < MAX_RETRIES) {
                await new Promise(resolve => setTimeout(resolve, (2 ** i) * 1000));
            } else {
                throw new Error(`AI generation failed after ${MAX_RETRIES + 1} attempts: ${error}`);
            }
        }
    }
    throw new Error("AI generation failed after all retries.");
}

export async function classifyPages5(
    pages: Omit<PdfPage, 'pageType'>[],
    onProgress: (progress: number) => void
): Promise<Array<{pageIndex:number; class:'Specs'|'Legend'|'Plan'|'Schedule'|'Details'|'Other'; sheetNo?:string }>> {
    const classifications = [];
    for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        try {
            const imagePart = { inlineData: { mimeType: 'image/png', data: page.imageBase64 } };
            const result = await generateWithRetry(PAGE_CLASSIFICATION_PROMPT, [imagePart]);
            classifications.push({
                pageIndex: i,
                class: result.pageType || 'Other',
                sheetNo: page.text.match(/\b(M-\d{3})\b/)?.[0]
            });
        } catch (error) {
             console.error(`Error classifying page ${page.pageNumber}:`, error);
             classifications.push({ pageIndex: i, class: 'Other' });
        }
        onProgress(((i + 1) / pages.length) * 100);
    }
    return classifications as any; // Cast needed for specific string literals
}

export async function extractSchedules(
    schedulePages: PdfPage[],
    run_id: string
): Promise<Item[]> {
    let allItems: Item[] = [];
    for (const page of schedulePages) {
        try {
            const imagePart = { inlineData: { mimeType: 'image/png', data: page.imageBase64 } };
            const result = await generateWithRetry(SCHEDULE_EXTRACTION_PROMPT_TEMPLATE, [imagePart]);
            // Add metadata and transform to Item[]
            const items = result.equipment.map((item: any) => ({
                ...item,
                id: `${run_id}-${page.pageNumber}-${item.tag}`,
                sourcePage: page.pageNumber,
                run_id,
                prompt_version: PROMPT_VERSION,
            }));
            allItems = allItems.concat(items);
        } catch (error) {
            console.error(`Error extracting schedules from page ${page.pageNumber}:`, error);
        }
    }
    return allItems;
}

export async function extractMaterials(
    planLegendDetailPages: PdfPage[],
    run_id: string
): Promise<Item[]> {
    let allItems: Item[] = [];
    for (const page of planLegendDetailPages) {
        try {
            const imagePart = { inlineData: { mimeType: 'image/png', data: page.imageBase64 } };
            const result = await generateWithRetry(MATERIALS_EXTRACTION_PROMPT, [imagePart]);
            const items = result.materials.map((item: any) => ({
                ...item,
                id: `${run_id}-${page.pageNumber}-${item.category}-${item.description.slice(0,10)}`,
                sourcePage: page.pageNumber,
                run_id,
                prompt_version: PROMPT_VERSION,
            }));
            allItems = allItems.concat(items);
        } catch (error) {
            console.error(`Error extracting materials from page ${page.pageNumber}:`, error);
        }
    }
    return allItems;
}

export async function verifyItemWithEvidence(
    item: Item,
    crops: Blob[],
    run_id: string
): Promise<{ isVerified: boolean; confidence: number; notes: string }> {
    try {
        const imageParts = await Promise.all(
            crops.map(async (blob) => {
                const reader = new FileReader();
                const dataUrl = await new Promise<string>((resolve, reject) => {
                    reader.onloadend = () => resolve(reader.result as string);
                    reader.onerror = reject;
                    reader.readAsDataURL(blob);
                });
                const base64 = dataUrl.split(',')[1];
                return { inlineData: { mimeType: blob.type, data: base64 } };
            })
        );

        const promptWithData = `
            ${VERIFICATION_PROMPT}
            
            Input Data to Verify:
            ${JSON.stringify(item, null, 2)}
        `;

        const result = await generateWithRetry(promptWithData, imageParts);
        return {
            isVerified: result.isVerified,
            confidence: result.confidence,
            notes: JSON.stringify(result.notes),
        };

    } catch (error) {
        console.error(`Error verifying item ${item.id}:`, error);
        return {
            isVerified: false,
            confidence: 0,
            notes: `Verification failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        };
    }
}

// --- Legacy compatibility wrappers (to be updated in App.tsx) ---

export async function extractEquipmentFromPages(
    pages: PdfPage[], 
    onProgress: (progress: number, pageNum: number) => void
): Promise<Item[][]> {
    const run_id = 'legacy-run'; // Should be passed from App.tsx
    const schedulePages = pages.filter(p => p.pageType === PAGE_TYPES.SCHEDULE);
    if(schedulePages.length === 0) return [];
    
    const items = await extractSchedules(schedulePages, run_id);
    // Mock progress
    onProgress(1, pages[pages.length-1]?.pageNumber || 0);
    return [items]; // Wrap in extra array for legacy compatibility
}

export async function extractBulkMaterials(
    pages: PdfPage[],
    onProgress: (progress: number, pageNum: number) => void
): Promise<Item[][]> {
    const run_id = 'legacy-run'; // Should be passed from App.tsx
    const relevantPages = pages.filter(p => 
        p.pageType === PAGE_TYPES.SPEC || 
        p.pageType === PAGE_TYPES.DETAILS ||
        p.pageType === PAGE_TYPES.LEGEND ||
        p.pageType === PAGE_TYPES.PLAN
    );
    if(relevantPages.length === 0) return [];

    const items = await extractMaterials(relevantPages, run_id);
    // Mock progress
    onProgress(1, pages[pages.length-1]?.pageNumber || 0);
    return [items]; // Wrap in extra array for legacy compatibility
}

export async function verifyEquipmentData(
    item: Item,
    page: PdfPage
): Promise<{ isVerified: boolean; notes: string }> {
    // This is a deprecated function. The new flow should use verifyItemWithEvidence.
    // For now, we can't verify without crops, so we return a default.
    console.warn("verifyEquipmentData is deprecated. Use verifyItemWithEvidence.");
    return { isVerified: false, notes: 'DEPRECATED: Cannot verify without evidence crops.' };
}

export async function verifyMaterialData(
    item: Item,
    page: PdfPage
): Promise<{ isVerified: boolean; notes:string }> {
    console.warn("verifyMaterialData is deprecated. Use verifyItemWithEvidence.");
    return { isVerified: false, notes: 'DEPRECATED: Cannot verify without evidence crops.' };
}
