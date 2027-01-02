import { readFileSync } from 'node:fs';
// Ordered source fragments preserve the current runtime scope while isolating domains.
// Limit each authored fragment to 19 KB; the delivered bundle remains a single cached request.
export const frontendParts = [
  "frontend-01-core-1.part",
  "frontend-02-auth-1.part",
  "frontend-03-logo-1.part",
  "frontend-04-data-1.part",
  "frontend-05-navigation-1.part",
  "frontend-06-referrals-1.part",
  "frontend-07-brand-1.part",
  "frontend-07-brand-2.part",
  "frontend-08-gallery.part",
  "frontend-08-public-portal-1.part",
  "frontend-08-public-portal-2.part",
  "frontend-09-import-1.part",
  "frontend-09-import-2.part",
  "frontend-10-community-1.part",
  "frontend-11-operations-1.part",
  "frontend-11-operations-2.part",
  "frontend-12-membership-1.part",
  "frontend-12-membership-2.part",
  "frontend-13-workspace-components-1.part",
  "frontend-13-workspace-components-2.part",
  "frontend-14-workspace-render-1.part",
  "frontend-14-workspace-render-2.part",
  "frontend-14-workspace-render-3.part",
  "frontend-15-workspace-events-1.part",
  "frontend-16-checkout-1.part",
  "frontend-17-forms-1.part",
  "frontend-17-forms-2.part",
  "frontend-18-styles-1.part",
  "frontend-18-styles-2.part",
  "frontend-18-styles-3.part",
  "frontend-19-assistant-1.part",
  "frontend-20-focus-1.part",
  "frontend-21-desktop-1.part",
  "frontend-22-admin-1.part",
  "frontend-22-admin-2.part"
];
export function assembleFrontend(){
 const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
 return frontendParts.map(read).join('')+read('app.mjs');
}
