import { createCatalogueGame } from '@incrementa/mechanics';
import type { CatalogueContent, GameContent } from '@incrementa/mechanics';

export const content = {
  id: 'atelier', rulesVersion: '1',
  resources: [
    { id: 'coins', initialAmount: '10' },
    { id: 'ore', initialAmount: '0' },
    { id: 'bar', initialAmount: '0' },
  ],
  producers: [{
    id: 'extractor', initialOwned: '0',
    purchase: { costs: [{ resourceId: 'coins', amount: '10' }], scaling: { type: 'geometric', factor: '1' } },
    production: {
      type: 'continuous',
      outputs: [{ target: { type: 'resource', id: 'ore' }, amountPerSecondPerUnit: '0.5' }],
    },
  }],
} satisfies GameContent;

export const catalogue = {
  recipes: [{
    id: 'smelt', durationMs: 8000,
    costs: [{ resourceId: 'ore', amount: '6' }],
    outputs: [{ resourceId: 'bar', amount: '1' }],
  }],
} satisfies CatalogueContent;

export const makeAtelier = () => createCatalogueGame(content, catalogue);
