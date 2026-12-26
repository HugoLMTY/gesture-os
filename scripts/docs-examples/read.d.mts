export declare const EXAMPLES: string
export declare const MARKER: string
export declare function strip(source: string, kind: 'ts' | 'vue'): string | null
export declare function listExamples(): { id: string; ts: boolean; mastok: boolean }[]
export declare function readExample(id: string): { id: string; code: string; mastok?: string }
