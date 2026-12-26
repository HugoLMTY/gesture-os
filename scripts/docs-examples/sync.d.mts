export declare const GUIDES: string
export declare function block(example: { id: string; code: string; mastok?: string }): string
export declare function sync(
  markdown: string,
  read?: (id: string) => { id: string; code: string; mastok?: string },
): { text: string; ids: string[] }
