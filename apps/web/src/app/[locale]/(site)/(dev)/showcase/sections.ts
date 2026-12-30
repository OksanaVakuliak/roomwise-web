export const SHOWCASE_SECTIONS = [
  'colors',
  'typography',
  'spacing',
  'icons',
  'header',
  'stepTape',
  'actions',
  'roomPlan',
  'openingsPlan',
  'roomCanvas',
  'sceneToolbar',
  'sectionCut',
  'specification',
  'estimate',
  'formFields',
  'overlays',
  'dataDisplay',
  'adminUi',
  'systemStates',
] as const;

export type ShowcaseSection = (typeof SHOWCASE_SECTIONS)[number];
