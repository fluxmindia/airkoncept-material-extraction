import { PAGE_TYPES } from "./types";

export const PROMPT_VERSION = 'v2';

export const PAGE_CLASSIFICATION_PROMPT = `
ROLE: Senior Document Analyst for an engineering firm.

MISSION:
Analyze the provided image of a single page from a set of construction drawings. Classify the page into ONE of the following categories based on its primary content and layout.

CATEGORIES:
- ${PAGE_TYPES.SCHEDULE}: The page primarily contains tables of equipment data (e.g., "Air Handling Unit Schedule", "Condensing Unit Data").
- ${PAGE_TYPES.LEGEND}: The page primarily contains lists of symbols, abbreviations, or a key for the drawings (e.g., "HVAC Symbol Legend").
- ${PAGE_TYPES.PLAN}: The page primarily contains floor plans or layout drawings showing the placement of equipment and ductwork. Look for architectural outlines with HVAC symbols on top.
- ${PAGE_TYPES.SPEC}: The page primarily contains long-form text describing general notes, specifications, or requirements.
- ${PAGE_TYPES.DETAILS}: The page contains detailed diagrams or section views of specific installations or components (e.g., "Vertical Air Handling Unit Detail", "Condensate Trap Detail").
- ${PAGE_TYPES.OTHER}: The page is a cover sheet, index, or does not fit any of the other categories.

RULES:
1. Respond with ONLY the single most appropriate category name.
2. Base your decision on the dominant visual elements on the page.
3. If the page contains a mix, choose the category that represents the most significant portion of the content.

OUTPUT:
Return a single JSON object with the "pageType" field set to your classification.
`;



export const SCHEDULE_EXTRACTION_PROMPT_TEMPLATE = `
SYSTEM: You are an HVAC plan auditor. Extract ONLY from the provided image.
TASK: Extract EQUIPMENT SCHEDULE rows (AHU, CU, RTU, EF, etc.).
RULES:
- Output ONE valid JSON object only, no prose.
- Do NOT invent values. If a field is absent, set null and add an entry to "assumptions".
- If TON appears as BTU, convert using 12000 BTU = 1 TON and mention in "assumptions".
- Return a bounding box for the row and for each cell used.

SCHEMA:
{
  "equipment":[
    {
      "type":"AHU|CU|RTU|EF|...",
      "tag":"AHU-1",
      "ton":20.0,
      "brand":"Carrier",
      "qty":1,
      "notes":[],
      "evidence":{
        "page":"M-3xx",
        "row":[x,y,w,h],
        "cells":{"tag":[...],"ton":[...],"brand":[...],"qty":[...] }
      }
    }
  ],
  "assumptions":[]
}
`;

export const MATERIALS_EXTRACTION_PROMPT = `
SYSTEM: You read HVAC plans (Legend, Plans, Notes/Details). Extract BULK materials.
CATEGORIES (fixed):
- duct_flex, duct_sheet, ductboard,
- diffuser, return, exhaust,
- damper, VAV,
- copper_lines, condensate_PVC,
- filter_2in_MERV13, pad_4in.
RULES:
- Use Legend/Abbrev maps and detected labels; respect "Typ. of N".
- Every item MUST include "origin" (page + bbox or text snippet).
- Estimate ONLY when allowed by rule (1 filter 2" MERV-13 per AHU; 1 pad 4" per CU) and add "assumptions".
- For duct_flex include flags if not compliant with UL-181, R-6, or if length > 14 ft (regulatory_risk).
- Output ONE JSON only.

SCHEMA (excerpt):
{
  "materials":[
    {
      "category":"duct_flex",
      "description":"Flexible Air Duct, UL-181, R-6",
      "quantity":12,
      "unit":"ln ft",
      "origin":[{"page":"M-200","bbox":[x,y,w,h]}],
      "flags":[],
      "assumptions":[]
    }
  ],
  "assumptions":[]
}
`;

export const VERIFICATION_PROMPT = `
SYSTEM: HVAC forensic verifier. Decide per field: MATCH | MISMATCH | NOT_FOUND.
INPUT:
- candidate_item (normalized JSON)
- cropped evidence images and/or text snippets
POLICY:
- If there is no explicit evidence, return NOT_FOUND for that field.
- isVerified must be true only if all critical fields MATCH.
OUTPUT:
{ "isVerified": true|false, "confidence": 0..1,
  "notes":[{"field":"ton","status":"MATCH","doc_value":"20 TON","extracted_value":"20"}] }
`;
