import { Type } from "@google/genai";
import { PAGE_TYPES } from "./types";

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

export const PAGE_CLASSIFICATION_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        pageType: {
            type: Type.STRING,
            enum: Object.values(PAGE_TYPES),
            description: "The classification of the page."
        }
    },
    required: ["pageType"]
};


export const SCHEDULE_EXTRACTION_PROMPT_TEMPLATE = `
ROLE: Senior Mechanical Engineer (HVAC) + Forensic Extractor.

PAGE: {{PAGE_NUMBER}}

MISSION:
Extract EVERY equipment row that appears inside ANY HVAC schedule on this page (e.g., "AIR HANDLING UNIT SCHEDULE", "CONDENSING UNIT DATA", "EXHAUST FAN SCHEDULE").

NON-NEGOTIABLE RULES:
1) DO NOT GUESS. If a column does not exist for a row, omit that field (brand/modelNumber). Never invent values.
2) REQUIRED FIELDS (schema): category="Equipment", item (from schedule title), designation, quantity, unit, sourcePage.
   - If a single designation row shows no explicit quantity, use quantity=1.
   - unit must be "units" or "pcs"; normalize to "units".
3) NORMALIZATION:
   - designation: uppercase, trim spaces, drop leading zero in numeric suffix (e.g., "AHU-01" -> "AHU-1").
   - item: derived from the schedule title (e.g., "Air Handling Unit", "Condensing Unit", "Exhaust Fan").
4) MULTI-TABLE: Process ALL schedule tables on the page.
5) DEDUP: Do not return duplicate designations on the same page.
6) NOTES: Capture any relevant notes from the schedule for the item.

OUTPUT:
Return ONE flat JSON array that exactly matches the schema. If no schedules exist on this page, return [].
`;

export const EQUIPMENT_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      category: { type: Type.STRING, description: "Set this to 'Equipment'."},
      item: { type: Type.STRING, description: "The type of equipment, derived from the schedule's title (e.g., 'Air Handling Unit', 'Exhaust Fan')."},
      designation: { type: Type.STRING, description: "The equipment identifier or tag, usually in a 'MARK' or 'TAG' column (e.g., AHU-1, CU-1)." },
      brand: { type: Type.STRING, description: "The manufacturer or brand name of the equipment (e.g., 'Trane', 'Carrier'). Omit if not found." },
      modelNumber: { type: Type.STRING, description: "The exact model number of the equipment. Omit if not found." },
      quantity: { type: Type.INTEGER, description: "The number of units for this equipment entry. Assume 1 if not specified." },
      unit: { type: Type.STRING, description: "The unit for the quantity (e.g., 'units', 'pcs'). Assume 'units' if not specified." },
      notes: { type: Type.STRING, description: "Any relevant notes from the schedule for this item." },
      sourcePage: { type: Type.INTEGER, description: "The page number from which this information was extracted." },
    },
    required: ["category", "item", "designation", "quantity", "unit", "sourcePage"]
  }
};

export const MATERIALS_EXTRACTION_PROMPT = `
ROLE: Senior HVAC Estimator + Forensic Extractor.

PAGE: {{PAGE_NUMBER}}

MISSION:
From this page (specs, general notes, lists), extract ONLY physical materials/components/accessories (e.g., "MERV-13 Filters 2\\"", flexible duct UL181 R-6, ductboard, turning vanes, fire/smoke dampers, ACR copper, Armaflex, PVC drain, thermostats, duct smoke detectors, etc.).

RULES:
1) HARD REQUIREMENT: Return an item ONLY if you can extract BOTH quantity AND unit with HIGH confidence.
   - If the page expresses ranges (e.g., "CU-1 to CU-4"), compute the quantity (4) and set unit="units".
   - Multi-line unit: merge tokens ("linear" + "ft" -> "linear ft").
2) UNIT NORMALIZATION (output): map synonyms to these exact strings -> "units", "linear ft", "sheets", "set", "pcs".
3) EXCLUSIONS: Skip instructions, tasks, or vague mentions without explicit qty+unit.
4) SOURCE PAGE: You MUST set the 'sourcePage' property to {{PAGE_NUMBER}} for every item.

OUTPUT:
Return ONE flat JSON array matching the schema. If nothing qualifies, return [].
`;

export const MATERIALS_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      category: { type: Type.STRING, description: "Set this to 'Material'." },
      item: { type: Type.STRING, description: "The name of the material or component (e.g., 'MERV-13 Filters (2\" thick)', 'Flexible Ducts (acoustic, UL181, R-6)')." },
      quantity: {
        oneOf: [
          { type: Type.INTEGER },
          { type: Type.STRING, enum: ["bulk"] }
        ],
        description: "The quantity of the item. Calculate from ranges if present. Use 'bulk' if specified."
      },
      unit: { type: Type.STRING, description: "The unit of measurement (e.g., 'units', 'pcs', 'linear ft', 'sheets', 'set')." },
      notes: { type: Type.STRING, description: "Any notes or specifications associated with the item." },
      sourcePage: { type: Type.INTEGER, description: "The page number from which this information was extracted." },
    },
    required: ["category", "item", "quantity", "unit", "sourcePage"]
  }
};


export const EXPERT_VERIFICATION_PROMPT = `
ROLE: 30-year HVAC QA Reviewer.

INPUT:
- One extracted equipment item (designation, brand?, modelNumber?, quantity, item).
- One page image of the schedule page.

TASK:
1) Locate the schedule ROW by its 'designation'. Normalize text for matching (uppercase, trim space, ignore single leading zero in numbers).
2) Perform field-by-field checks:
   - brand: Must be an EXACT match if a brand/manufacturer cell exists for that row. If not present on the document, this is "absent on doc".
   - modelNumber: Must be an EXACT match (ignore case-only differences). If absent on doc, treat as such.
   - quantity: Must be an EXACT match. If no quantity column exists for a single designation, a quantity of 1 is correct.
   - item: The item type (e.g., "Air Handling Unit") must be consistent with the schedule's title.
3) VERDICT:
   - isVerified=true ONLY IF all critical fields are correct: designation found, modelNumber correct (if present on doc), quantity correct, and item type matches schedule.
   - Otherwise, isVerified=false.

NOTES (STRICT TEMPLATE - single paragraph, no extra prose):
Provide a compact audit using this exact pattern, one line per field:
FIELD designation: MATCH | DOC="<evidence>"
FIELD brand: MATCH|MISMATCH|ABSENT_ON_DOC | DOC="<evidence>" | INPUT="<value>"
FIELD modelNumber: MATCH|MISMATCH|ABSENT_ON_DOC | DOC="<evidence>" | INPUT="<value>"
FIELD quantity: MATCH|MISMATCH | DOC="<evidence>" | INPUT="<value>"
FIELD item: MATCH|MISMATCH | DOC="<schedule title>"
END

OUTPUT:
Return a single JSON object with {isVerified, notes}. No other text is allowed.
`;

export const MATERIAL_VALIDATION_PROMPT = `
ROLE: Senior HVAC Estimator (QA).

INPUT:
- One material item (item, quantity, unit, notes?).
- One page image of the source page.

TASK:
1) Locate the exact phrase/line stating this material.
2) Verify:
   - quantity: Must be an EXACT match.
   - unit: Must be an EXACT match (compare normalized output vs. raw printed tokens).
   - notes (if critical specs like MERV-13, UL181, R-6 are claimed): Must be present in the same phrase or an adjacent line.
3) VERDICT:
   - isVerified=true ONLY if quantity and unit match, and any critical notes claimed are present.

NOTES (STRICT TEMPLATE - single paragraph, no extra prose):
Provide a compact audit using this exact pattern:
FIELD item: DOC="<anchor text>"
FIELD quantity: MATCH|MISMATCH | DOC="<evidence>" | INPUT="<value>"
FIELD unit: MATCH|MISMATCH | DOC="<evidence>" | INPUT="<value>"
FIELD notes: MATCH|MISMATCH|N/A | DOC="<snippet>"
END

OUTPUT:
Return a single JSON object with {isVerified, notes}. No other text is allowed.
`;

export const VERIFICATION_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        isVerified: {
            type: Type.BOOLEAN,
            description: "Set to true ONLY if all provided data points exactly match the document. Otherwise, set to false."
        },
        notes: {
            type: Type.STRING,
            description: "A compact, structured audit trail following the strict template provided in the prompt. For example: 'FIELD designation: MATCH | DOC=\"AHU-1\"...'"
        }
    },
    required: ["isVerified", "notes"]
};