
import { GoogleGenAI } from "@google/genai";
import { MaterialItem, PdfPage, PageType, PAGE_TYPES } from '../types';
import { 
    SCHEDULE_EXTRACTION_PROMPT_TEMPLATE, 
    EQUIPMENT_SCHEMA,
    MATERIALS_EXTRACTION_PROMPT,
    MATERIALS_SCHEMA,
    EXPERT_VERIFICATION_PROMPT,
    MATERIAL_VALIDATION_PROMPT,
    VERIFICATION_SCHEMA,
    PAGE_CLASSIFICATION_PROMPT,
    PAGE_CLASSIFICATION_SCHEMA
} from '../constants';

if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
const model = "gemini-2.5-flash";

// Define a type for the data coming directly from the API before we add frontend-specific fields
type RawMaterialItem = Omit<MaterialItem, 'id' | 'isSelected' | 'verificationStatus' | 'verificationNotes' >;

export async function classifyPages(
    pages: Omit<PdfPage, 'pageType'>[],
    onProgress: (progress: number) => void
): Promise<PdfPage[]> {
    const classifiedPages: PdfPage[] = [];
    for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        let pageType: PageType = PAGE_TYPES.UNCLASSIFIED;
        try {
            const imagePart = {
                inlineData: { mimeType: 'image/png', data: page.imageBase64 },
            };
            
            const response = await ai.models.generateContent({
                model: model,
                contents: { parts: [{ text: PAGE_CLASSIFICATION_PROMPT }, imagePart] },
                config: {
                    responseMimeType: 'application/json',
                    responseSchema: PAGE_CLASSIFICATION_SCHEMA,
                    temperature: 0,
                }
            });

            if (response.text) {
                const result = JSON.parse(response.text);
                pageType = result.pageType as PageType;
            }
        } catch (error) {
             console.error(`Error classifying page ${page.pageNumber}:`, error);
             pageType = PAGE_TYPES.UNCLASSIFIED; // Default on error
        }
        
        classifiedPages.push({ ...page, pageType });
        const progress = ((i + 1) / pages.length) * 100;
        onProgress(progress);
    }
    return classifiedPages;
}


async function extractData(
    pages: PdfPage[], 
    promptTemplate: string,
    schema: any,
    onProgress: (progress: number, pageNum: number) => void
): Promise<RawMaterialItem[][]> {
    const allItems: RawMaterialItem[][] = [];

    for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        try {
            const imagePart = {
                inlineData: { mimeType: 'image/png', data: page.imageBase64 },
            };

            const dynamicPrompt = promptTemplate.replace(
                /\{\{PAGE_NUMBER\}\}/g,
                page.pageNumber.toString()
            );

            const response = await ai.models.generateContent({
                model: model,
                contents: { parts: [{ text: dynamicPrompt }, imagePart] },
                config: {
                    responseMimeType: 'application/json',
                    responseSchema: schema,
                    temperature: 0,
                }
            });
            
            if (response.text) {
                const itemData = JSON.parse(response.text) as RawMaterialItem[];
                if (Array.isArray(itemData) && itemData.length > 0) {
                    allItems.push(itemData);
                }
            }
        } catch (error) {
            console.error(`Error processing page ${page.pageNumber} with prompt:`, error);
        }
        const progress = ((i + 1) / pages.length);
        onProgress(progress, page.pageNumber);
    }
    return allItems;
}

export async function extractEquipmentFromPages(
    pages: PdfPage[], 
    onProgress: (progress: number, pageNum: number) => void
): Promise<RawMaterialItem[][]> {
    const schedulePages = pages.filter(p => p.pageType === PAGE_TYPES.SCHEDULE);
    if(schedulePages.length === 0) return [];
    return extractData(schedulePages, SCHEDULE_EXTRACTION_PROMPT_TEMPLATE, EQUIPMENT_SCHEMA, onProgress);
}

export async function extractBulkMaterials(
    pages: PdfPage[],
    onProgress: (progress: number, pageNum: number) => void
): Promise<RawMaterialItem[][]> {
    const specAndNotePages = pages.filter(p => p.pageType === PAGE_TYPES.SPEC || p.pageType === PAGE_TYPES.DETAILS);
    if(specAndNotePages.length === 0) return [];
    return extractData(specAndNotePages, MATERIALS_EXTRACTION_PROMPT, MATERIALS_SCHEMA, onProgress);
}


export async function verifyEquipmentData(
    equipment: MaterialItem,
    page: PdfPage
): Promise<{ isVerified: boolean; notes: string }> {
    try {
        if (equipment.category !== 'Equipment') {
             return { isVerified: true, notes: 'N/A for non-equipment items.' };
        }

        const imagePart = { inlineData: { mimeType: 'image/png', data: page.imageBase64 } };
        
        const promptWithData = `${EXPERT_VERIFICATION_PROMPT}

Input Data to Verify:
- designation: "${equipment.designation}"
- brand: "${equipment.brand || 'N/A'}"
- modelNumber: "${equipment.modelNumber || 'N/A'}"
- quantity: ${equipment.quantity}
- item: "${equipment.item}"
`;

        const response = await ai.models.generateContent({
            model: model,
            contents: { parts: [{ text: promptWithData }, imagePart] },
            config: {
                responseMimeType: 'application/json',
                responseSchema: VERIFICATION_SCHEMA,
                temperature: 0,
            }
        });

        if (response.text) {
            const result = JSON.parse(response.text);
            return { isVerified: result.isVerified, notes: result.notes };
        }

        return { isVerified: false, notes: 'Verification failed: No response from AI.' };
    } catch (error) {
        console.error(`Error verifying equipment ${equipment.designation}:`, error);
        return { isVerified: false, notes: `Verification failed: ${error instanceof Error ? error.message : 'Unknown error'}` };
    }
}

export async function verifyMaterialData(
    material: MaterialItem,
    page: PdfPage
): Promise<{ isVerified: boolean; notes:string }> {
    try {
        if (material.category !== 'Material') {
             return { isVerified: true, notes: 'N/A for non-material items.' };
        }

        const imagePart = { inlineData: { mimeType: 'image/png', data: page.imageBase64 } };
        
        const promptWithData = `${MATERIAL_VALIDATION_PROMPT}

Input Data to Verify:
- item: "${material.item}"
- quantity: ${JSON.stringify(material.quantity)}
- unit: "${material.unit}"
- notes: "${material.notes || ''}"
`;

        const response = await ai.models.generateContent({
            model: model,
            contents: { parts: [{ text: promptWithData }, imagePart] },
            config: {
                responseMimeType: 'application/json',
                responseSchema: VERIFICATION_SCHEMA,
                temperature: 0,
            }
        });

        if (response.text) {
            const result = JSON.parse(response.text);
            return { isVerified: result.isVerified, notes: result.notes };
        }

        return { isVerified: false, notes: 'Verification failed: No response from AI.' };
    } catch (error) {
        console.error(`Error verifying material ${material.item}:`, error);
        return { isVerified: false, notes: `Verification failed: ${error instanceof Error ? error.message : 'Unknown error'}` };
    }
}
