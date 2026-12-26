/**
 * Gives a rule its class name. `rule.key` is the name of the rule in the styles, `sheet.options` what the style sheet
 * was made with: `name`, `classNamePrefix`, `theme`, `link`. A function written for JSS's type of the same name fits.
 */
export type GenerateId = (rule: any, sheet?: any) => string;

export interface GenerateClassNameOptions {
  disableGlobal?: boolean;
  productionPrefix?: string;
  seed?: string;
}

export default function createGenerateClassName(options?: GenerateClassNameOptions): GenerateId;
